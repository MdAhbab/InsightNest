#!/usr/bin/env python3
"""
Single-command GCP Compute Engine VM Docker deployment & operations manager for InsightNest.

Manages the production Docker Compose stack (`docker-compose.vm.yml`):
  - MySQL 8.0 (UTF8MB4, persistent `insightnest_mysql_data`, tuned for e2-small / e2-medium)
  - Spring Boot 3.3 Backend + 256d Vector Index (`backend/Dockerfile`, persistent `insightnest_storage`)
  - Optional Caddy 2 automatic Let's Encrypt HTTPS proxy (`--domain api.yourdomain.com`, `tls` profile)

Examples:
  python3 run_onVM.py                                     # Defaults to --up
  python3 run_onVM.py --install-docker --up               # Fresh Ubuntu/Debian GCP VM bootstrap + deploy
  python3 run_onVM.py --domain api.yourdomain.com --cors-origin https://insightnest-app.vercel.app
  python3 run_onVM.py --rebuild                           # Rebuild backend image and restart stack
  python3 run_onVM.py --status                            # Show container health and API readiness
  python3 run_onVM.py --logs                              # Stream container logs
  python3 run_onVM.py --restart                           # Restart running stack
  python3 run_onVM.py --down                              # Stop stack (volumes preserved)
"""

from __future__ import annotations

import argparse
import json
import os
import platform
import secrets
import shutil
import string
import subprocess
import sys
import time
import urllib.request
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Tuple


ROOT = Path(__file__).resolve().parent
COMPOSE_FILE = ROOT / "docker-compose.vm.yml"
ENV_VM_FILE = ROOT / ".env.vm"
BACKEND_ENV_FILE = ROOT / "backend" / ".env"

GCP_METADATA_IP_URL = (
    "http://metadata.google.internal/computeMetadata/v1/instance/"
    "network-interfaces/0/access-configs/0/external-ip"
)
FALLBACK_IP_URL = "https://api.ipify.org"


class VmDeployError(RuntimeError):
    """Raised when VM provisioning or Docker Compose orchestration fails."""


def log(message: str) -> None:
    print(f"[run_onVM] {message}", flush=True)


def generate_secret(length: int, *, url_safe_symbols: bool = False) -> str:
    alphabet = string.ascii_letters + string.digits + ("-_" if url_safe_symbols else "")
    return "".join(secrets.choice(alphabet) for _ in range(length))


def parse_env_file(path: Path) -> Dict[str, str]:
    values: Dict[str, str] = {}
    if not path.exists():
        return values
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key:
            values[key] = value
    return values


def merge_cors_origins(existing: str, extra_origins: Sequence[str]) -> str:
    merged: List[str] = []
    seed_items = [item.strip() for item in existing.split(",") if item.strip()]
    if not seed_items:
        seed_items = ["http://localhost:5173", "https://*.vercel.app"]
    for item in seed_items:
        if item not in merged:
            merged.append(item)
    for raw in extra_origins:
        for part in raw.split(","):
            cleaned = part.strip().rstrip("/")
            if cleaned and cleaned not in merged:
                merged.append(cleaned)
    return ",".join(merged)


def sanitize_domain(raw: str) -> str:
    cleaned = raw.strip().lower()
    for prefix in ("https://", "http://"):
        if cleaned.startswith(prefix):
            cleaned = cleaned[len(prefix) :]
            break
    cleaned = cleaned.rstrip("/")
    if "/" in cleaned:
        cleaned = cleaned.split("/", 1)[0]
    return cleaned


def ensure_env_vm(cors_origins: Sequence[str], domain: Optional[str]) -> Dict[str, str]:
    existing = parse_env_file(ENV_VM_FILE)
    backend_local = parse_env_file(BACKEND_ENV_FILE)
    first_create = not ENV_VM_FILE.exists()

    def pick_existing_or_env(key: str, default: str = "") -> str:
        if existing.get(key):
            return existing[key]
        if os.environ.get(key):
            return os.environ[key]
        if backend_local.get(key):
            return backend_local[key]
        return default

    mysql_root_password = existing.get("MYSQL_ROOT_PASSWORD") or generate_secret(32, url_safe_symbols=False)
    jwt_secret = existing.get("JWT_SECRET") or generate_secret(48, url_safe_symbols=True)
    if len(jwt_secret) < 32:
        jwt_secret = generate_secret(48, url_safe_symbols=True)

    bootstrap_secret = existing.get("BOOTSTRAP_SECRET") or generate_secret(24, url_safe_symbols=False)
    mysql_database = existing.get("MYSQL_DATABASE") or "insightnest"
    backend_port = existing.get("BACKEND_PORT") or "8080"

    gemini_key = pick_existing_or_env("GEMINI_API_KEY", "")
    gemini_fallback_key = pick_existing_or_env("GEMINI_FALLBACK_API_KEY", "")
    gemini_model = pick_existing_or_env("GEMINI_MODEL", "gemini-2.5-flash")
    groq_key = pick_existing_or_env("GROQ_API_KEY", "")
    groq_fallback_key = pick_existing_or_env("GROQ_FALLBACK_API_KEY", "")
    groq_model = pick_existing_or_env("GROQ_MODEL", "llama-3.3-70b-versatile")
    openai_key = pick_existing_or_env("OPENAI_API_KEY", "")
    openai_model = pick_existing_or_env("OPENAI_MODEL", "gpt-4o-mini")

    has_any_llm_key = bool(gemini_key or groq_key or openai_key)
    default_llm_enabled = "true" if has_any_llm_key else "false"
    agent_llm_enabled = existing.get("AGENT_LLM_ENABLED") or default_llm_enabled
    agent_llm_providers = pick_existing_or_env("AGENT_LLM_PROVIDERS", "gemini,groq,openai,ollama")
    agent_timeout_seconds = pick_existing_or_env("AGENT_TIMEOUT_SECONDS", "60")
    agent_embeddings_live = existing.get("AGENT_EMBEDDINGS_LIVE_API") or "false"
    showcase_auth = existing.get("SHOWCASE_AUTH_ENABLED") or "true"

    resolved_domain = (
        sanitize_domain(domain)
        if domain is not None
        else sanitize_domain(existing.get("VM_DOMAIN", ""))
    )
    extra_cors = list(cors_origins)
    if resolved_domain:
        extra_cors.append(f"https://{resolved_domain}")
    resolved_cors = merge_cors_origins(existing.get("CORS_ALLOWED_ORIGINS", ""), extra_cors)

    db_url = existing.get(
        "DB_URL",
        f"jdbc:mysql://mysql:3306/{mysql_database}"
        "?createDatabaseIfNotExist=true&useSSL=false&allowPublicKeyRetrieval=true"
        "&serverTimezone=UTC&characterEncoding=utf8",
    )

    config: Dict[str, str] = {
        "MYSQL_DATABASE": mysql_database,
        "MYSQL_ROOT_PASSWORD": mysql_root_password,
        "DB_URL": db_url,
        "DB_USERNAME": existing.get("DB_USERNAME", "root"),
        "JWT_SECRET": jwt_secret,
        "BOOTSTRAP_SECRET": bootstrap_secret,
        "BACKEND_PORT": backend_port,
        "CORS_ALLOWED_ORIGINS": resolved_cors,
        "SHOWCASE_AUTH_ENABLED": showcase_auth,
        "VM_DOMAIN": resolved_domain,
        "AGENT_LLM_ENABLED": agent_llm_enabled,
        "AGENT_LLM_PROVIDERS": agent_llm_providers,
        "AGENT_TIMEOUT_SECONDS": agent_timeout_seconds,
        "AGENT_EMBEDDINGS_LIVE_API": agent_embeddings_live,
        "GEMINI_API_KEY": gemini_key,
        "GEMINI_FALLBACK_API_KEY": gemini_fallback_key,
        "GEMINI_MODEL": gemini_model,
        "GROQ_API_KEY": groq_key,
        "GROQ_FALLBACK_API_KEY": groq_fallback_key,
        "GROQ_MODEL": groq_model,
        "OPENAI_API_KEY": openai_key,
        "OPENAI_MODEL": openai_model,
    }

    lines = [
        "# Auto-managed GCP VM environment file (.env.vm) — gitignored, do NOT commit secrets.",
        f"MYSQL_DATABASE={config['MYSQL_DATABASE']}",
        f"MYSQL_ROOT_PASSWORD={config['MYSQL_ROOT_PASSWORD']}",
        f"DB_URL={config['DB_URL']}",
        f"DB_USERNAME={config['DB_USERNAME']}",
        f"JWT_SECRET={config['JWT_SECRET']}",
        f"BOOTSTRAP_SECRET={config['BOOTSTRAP_SECRET']}",
        f"BACKEND_PORT={config['BACKEND_PORT']}",
        f"CORS_ALLOWED_ORIGINS={config['CORS_ALLOWED_ORIGINS']}",
        f"SHOWCASE_AUTH_ENABLED={config['SHOWCASE_AUTH_ENABLED']}",
        f"VM_DOMAIN={config['VM_DOMAIN']}",
        "",
        "# Optional AI Provider Keys (can also be configured live via #/admin/ai AI Cascade Studio)",
        f"AGENT_LLM_ENABLED={config['AGENT_LLM_ENABLED']}",
        f"AGENT_LLM_PROVIDERS={config['AGENT_LLM_PROVIDERS']}",
        f"AGENT_TIMEOUT_SECONDS={config['AGENT_TIMEOUT_SECONDS']}",
        f"AGENT_EMBEDDINGS_LIVE_API={config['AGENT_EMBEDDINGS_LIVE_API']}",
        f"GEMINI_API_KEY={config['GEMINI_API_KEY']}",
        f"GEMINI_FALLBACK_API_KEY={config['GEMINI_FALLBACK_API_KEY']}",
        f"GEMINI_MODEL={config['GEMINI_MODEL']}",
        f"GROQ_API_KEY={config['GROQ_API_KEY']}",
        f"GROQ_FALLBACK_API_KEY={config['GROQ_FALLBACK_API_KEY']}",
        f"GROQ_MODEL={config['GROQ_MODEL']}",
        f"OPENAI_API_KEY={config['OPENAI_API_KEY']}",
        f"OPENAI_MODEL={config['OPENAI_MODEL']}",
        "",
    ]
    ENV_VM_FILE.write_text("\n".join(lines), encoding="utf-8")
    if os.name != "nt":
        try:
            os.chmod(ENV_VM_FILE, 0o600)
        except OSError:
            pass

    if first_create:
        log("Generated .env.vm with strong random JWT_SECRET and MYSQL_ROOT_PASSWORD.")
    elif cors_origins or domain is not None:
        log("Updated .env.vm with requested domain / CORS settings (existing secrets preserved).")
    return config


def install_docker_ubuntu_debian() -> None:
    if platform.system().lower() != "linux":
        raise VmDeployError("--install-docker is only supported on Ubuntu/Debian Linux GCP VMs.")
    if not shutil.which("apt-get"):
        raise VmDeployError("--install-docker requires an apt-based distribution (Ubuntu / Debian).")

    if shutil.which("docker"):
        probe = subprocess.run(
            ["docker", "compose", "version"],
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
        )
        if probe.returncode == 0:
            log("Docker Engine and Docker Compose plugin are already installed.")
            return

    sudo_prefix: List[str] = []
    if hasattr(os, "geteuid") and os.geteuid() != 0:
        if not shutil.which("sudo"):
            raise VmDeployError("Root privileges or sudo are required for --install-docker.")
        sudo_prefix = ["sudo"]

    log("Installing Docker Engine + Compose v2 plugin on Ubuntu/Debian...")
    install_script = """
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y ca-certificates curl gnupg lsb-release
install -m 0755 -d /etc/apt/keyrings
distro=$(. /etc/os-release && echo "$ID")
codename=$(. /etc/os-release && echo "$VERSION_CODENAME")
curl -fsSL "https://download.docker.com/linux/${distro}/gpg" | gpg --dearmor --yes -o /etc/apt/keyrings/docker.gpg
chmod a+r /etc/apt/keyrings/docker.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/${distro} ${codename} stable" > /etc/apt/sources.list.d/docker.list
apt-get update -y
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
systemctl enable --now docker
"""
    result = subprocess.run(sudo_prefix + ["bash", "-c", install_script])
    if result.returncode != 0:
        raise VmDeployError("Failed to install Docker Engine via apt.")

    target_user = os.environ.get("SUDO_USER") or os.environ.get("USER")
    if target_user and target_user != "root":
        subprocess.run(sudo_prefix + ["usermod", "-aG", "docker", target_user], check=False)
        log(f"Added user '{target_user}' to the 'docker' group.")


def resolve_docker_prefix() -> List[str]:
    if not shutil.which("docker"):
        raise VmDeployError(
            "Docker CLI not found. On a fresh Ubuntu/Debian GCP VM, run: "
            "`python3 run_onVM.py --install-docker --up`"
        )

    direct = subprocess.run(
        ["docker", "info"],
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
    )
    if direct.returncode == 0:
        return ["docker"]

    if os.name != "nt" and shutil.which("sudo"):
        via_sudo = subprocess.run(
            ["sudo", "-n", "docker", "info"],
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
        )
        if via_sudo.returncode == 0:
            log("Using 'sudo docker' (current shell has not reloaded docker group membership yet).")
            return ["sudo", "docker"]

        # Interactive sudo fallback on Linux VMs
        via_sudo_prompt = subprocess.run(["sudo", "docker", "info"], stdout=subprocess.DEVNULL)
        if via_sudo_prompt.returncode == 0:
            return ["sudo", "docker"]

    raise VmDeployError(
        "Docker daemon is not reachable or permission was denied. "
        "Ensure Docker is running (`sudo systemctl start docker`) or re-run with sudo."
    )


def compose_base_cmd(
    docker_prefix: Sequence[str],
    *,
    tls_enabled: bool,
    use_env_file: bool = True,
) -> List[str]:
    cmd = list(docker_prefix) + ["compose"]
    if use_env_file and ENV_VM_FILE.exists():
        cmd.extend(["--env-file", str(ENV_VM_FILE)])
    cmd.extend(["-f", str(COMPOSE_FILE)])
    if tls_enabled:
        cmd.extend(["--profile", "tls"])
    return cmd


def run_streaming(
    cmd: Sequence[str],
    *,
    check: bool = True,
    env: Optional[Dict[str, str]] = None,
) -> int:
    log(f"Executing: {' '.join(cmd)}")
    proc = subprocess.run(list(cmd), cwd=str(ROOT), env=env)
    if check and proc.returncode != 0:
        raise VmDeployError(f"Command exited with status {proc.returncode}: {' '.join(cmd)}")
    return proc.returncode


def inspect_container_health(docker_prefix: Sequence[str], container_name: str) -> Tuple[bool, str]:
    cmd = list(docker_prefix) + [
        "inspect",
        "-f",
        "{{.State.Status}}|{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}",
        container_name,
    ]
    res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if res.returncode != 0:
        return False, "missing"
    raw = (res.stdout or "").strip()
    parts = raw.split("|", 1)
    state = parts[0] if parts else "unknown"
    health = parts[1] if len(parts) > 1 else "none"
    if state == "running" and health in ("healthy", "none"):
        return True, f"{state}/{health}"
    return False, f"{state}/{health}"


def fetch_vector_status(port: str, timeout: float = 4.0) -> Optional[dict]:
    url = f"http://127.0.0.1:{port}/api/v1/ml/vector-status"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "insightnest-vm-probe/1.0"})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            if resp.status == 200:
                return json.loads(resp.read().decode("utf-8", "replace"))
    except Exception:
        return None
    return None


def wait_for_stack_healthy(
    docker_prefix: Sequence[str],
    backend_port: str,
    *,
    tls_enabled: bool,
    timeout_seconds: int = 180,
) -> Optional[dict]:
    log(f"Waiting up to {timeout_seconds}s for MySQL 8.0 and InsightNest Backend healthchecks...")
    deadline = time.time() + timeout_seconds
    last_report = ""

    while time.time() < deadline:
        mysql_ok, mysql_state = inspect_container_health(docker_prefix, "insightnest-mysql")
        backend_ok, backend_state = inspect_container_health(docker_prefix, "insightnest-backend")
        caddy_ok, caddy_state = (True, "disabled")
        if tls_enabled:
            caddy_ok, caddy_state = inspect_container_health(docker_prefix, "insightnest-caddy")

        summary = f"mysql={mysql_state}, backend={backend_state}" + (
            f", caddy={caddy_state}" if tls_enabled else ""
        )
        if summary != last_report:
            log(f"Health status: {summary}")
            last_report = summary

        if backend_state.startswith("exited") or backend_state.startswith("dead"):
            raise VmDeployError(
                "Container 'insightnest-backend' exited unexpectedly. "
                "Inspect logs with: `python3 run_onVM.py --logs`"
            )

        if mysql_ok and backend_ok and caddy_ok:
            telemetry = fetch_vector_status(backend_port)
            if telemetry is not None:
                return telemetry
        time.sleep(3)

    raise VmDeployError(
        f"Stack did not pass healthchecks within {timeout_seconds}s (last state: {last_report}). "
        "Run `python3 run_onVM.py --logs` to inspect startup output."
    )


def detect_external_ip() -> Tuple[str, str]:
    # 1. Google Compute Engine internal metadata server
    try:
        req = urllib.request.Request(
            GCP_METADATA_IP_URL,
            headers={"Metadata-Flavor": "Google", "User-Agent": "insightnest-vm/1.0"},
        )
        with urllib.request.urlopen(req, timeout=2) as resp:
            ip = resp.read().decode("utf-8", "replace").strip()
            if ip:
                return ip, "GCP Metadata Server"
    except Exception:
        pass

    # 2. Public IP reflection fallback (AWS/Azure/DigitalOcean/non-GCP Linux)
    try:
        req = urllib.request.Request(FALLBACK_IP_URL, headers={"User-Agent": "insightnest-vm/1.0"})
        with urllib.request.urlopen(req, timeout=3) as resp:
            ip = resp.read().decode("utf-8", "replace").strip()
            if ip:
                return ip, "Public IP Probe"
    except Exception:
        pass

    return "<YOUR_VM_EXTERNAL_IP>", "placeholder"


def print_deployment_summary(config: Dict[str, str], telemetry: Optional[dict]) -> None:
    ext_ip, ip_source = detect_external_ip()
    domain = config.get("VM_DOMAIN", "").strip()
    port = config.get("BACKEND_PORT", "8080").strip() or "8080"

    if domain:
        public_api_url = f"https://{domain}/api/v1"
        firewall_ports = "tcp:80,tcp:443"
        firewall_rule_name = "allow-insightnest-https"
    else:
        public_api_url = f"http://{ext_ip}:{port}/api/v1"
        firewall_ports = f"tcp:{port}"
        firewall_rule_name = "allow-insightnest-api"

    vector_summary = "reachable (200 OK)"
    if isinstance(telemetry, dict):
        total = telemetry.get("totalIndexed") or telemetry.get("totalVectors") or telemetry.get("dimension")
        dim = telemetry.get("dimension", 256)
        if total is not None:
            vector_summary = f"healthy ({dim}d index warm, telemetry OK)"

    print("\n" + "=" * 76)
    print("  INSIGHTNEST GCP VM DEPLOYMENT READY")
    print("=" * 76)
    print(f"  External IP         : {ext_ip} ({ip_source})")
    print(f"  Vector & ML Engine  : {vector_summary}")
    print(f"  Allowed CORS        : {config.get('CORS_ALLOWED_ORIGINS', '')}")
    if domain:
        print(f"  TLS / Caddy Domain  : https://{domain} (Let's Encrypt auto-HTTPS enabled)")
    else:
        print(f"  Direct HTTP API     : http://{ext_ip}:{port}/api/v1")
    print("-" * 76)
    print("  1. GCP Firewall Command (run in Cloud Shell or local gcloud CLI):")
    print(
        f"     gcloud compute firewall-rules create {firewall_rule_name} \\\n"
        f"       --allow={firewall_ports} --target-tags=insightnest-server \\\n"
        f"       --description=\"Allow InsightNest API traffic\""
    )
    print("     (Ensure your VM has network tag `insightnest-server`, or omit `--target-tags`.)")
    print("-" * 76)
    print("  2. Vercel Environment Variable (Project Settings -> Environment Variables):")
    print(f"     VITE_API_URL={public_api_url}")
    if not domain:
        print(
            "\n  NOTE FOR VERCEL HTTPS: Browsers block mixed-content HTTP calls from an\n"
            "  `https://*.vercel.app` page to a plain `http://` IP. Point a DNS A record\n"
            f"  (e.g. `api.yourdomain.com` -> {ext_ip}) and re-run:\n"
            "     python3 run_onVM.py --domain api.yourdomain.com --cors-origin https://insightnest-app.vercel.app"
        )
    print("=" * 76 + "\n", flush=True)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Deploy and manage InsightNest Docker stack on a GCP Compute Engine VM."
    )
    actions = parser.add_mutually_exclusive_group()
    actions.add_argument("--up", action="store_true", help="Build (if needed) and start the stack in background (default).")
    actions.add_argument("--down", action="store_true", help="Stop and remove containers (persistent volumes are kept).")
    actions.add_argument("--restart", action="store_true", help="Restart running stack services.")
    actions.add_argument("--logs", action="store_true", help="Stream live logs from Docker Compose services.")
    actions.add_argument("--status", action="store_true", help="Show container status and API health telemetry.")

    parser.add_argument("--rebuild", action="store_true", help="Force a fresh Docker build of the backend image.")
    parser.add_argument(
        "--cors-origin",
        action="append",
        default=[],
        metavar="ORIGIN",
        help="Add allowed frontend origin(s), e.g. https://insightnest-app.vercel.app (repeatable).",
    )
    parser.add_argument(
        "--domain",
        type=str,
        default=None,
        metavar="DOMAIN",
        help="Enable Caddy automatic Let's Encrypt HTTPS for DOMAIN (e.g. api.yourdomain.com).",
    )
    parser.add_argument(
        "--install-docker",
        action="store_true",
        help="Bootstrap Docker Engine + Docker Compose v2 plugin on a fresh Ubuntu/Debian VM.",
    )
    parser.add_argument(
        "--tail",
        type=int,
        default=120,
        help="Number of recent log lines to show with --logs (default: 120).",
    )
    return parser.parse_args()


def main() -> int:
    if sys.version_info < (3, 8):
        raise VmDeployError("Python 3.8+ is required.")
    if not COMPOSE_FILE.exists():
        raise VmDeployError(f"Missing {COMPOSE_FILE.name} in {ROOT}.")

    args = parse_args()

    if args.install_docker:
        install_docker_ubuntu_debian()

    readonly_or_down = bool(args.down or args.logs or args.status)
    compose_env: Optional[Dict[str, str]] = None

    if readonly_or_down:
        if ENV_VM_FILE.exists():
            config = parse_env_file(ENV_VM_FILE)
        else:
            log("Note: .env.vm does not exist; skipping .env.vm creation for read-only/down command.")
            config = {}
            compose_env = dict(os.environ)
            compose_env.setdefault("MYSQL_ROOT_PASSWORD", "placeholder-not-used")
            compose_env.setdefault("JWT_SECRET", "placeholder-not-used-minimum-32-chars")
    else:
        config = ensure_env_vm(args.cors_origin, args.domain)

    tls_enabled = bool(sanitize_domain(config.get("VM_DOMAIN", "")))
    backend_port = config.get("BACKEND_PORT", "8080") or "8080"

    docker_prefix = resolve_docker_prefix()
    use_env_file = ENV_VM_FILE.exists()
    base_cmd = compose_base_cmd(docker_prefix, tls_enabled=tls_enabled, use_env_file=use_env_file)

    if args.down:
        # Include tls profile on --down so Caddy is also stopped cleanly if it was running
        down_cmd = compose_base_cmd(docker_prefix, tls_enabled=True, use_env_file=use_env_file) + [
            "down",
            "--remove-orphans",
        ]
        run_streaming(down_cmd, env=compose_env)
        log("InsightNest containers stopped (MySQL & storage volumes preserved).")
        return 0

    if args.logs:
        logs_cmd = base_cmd + ["logs", "-f", "--tail", str(args.tail)]
        try:
            run_streaming(logs_cmd, check=False, env=compose_env)
        except KeyboardInterrupt:
            pass
        return 0

    if args.status:
        run_streaming(base_cmd + ["ps"], check=False, env=compose_env)
        telemetry = fetch_vector_status(backend_port)
        if telemetry is not None:
            log(f"Backend vector-status endpoint HTTP 200 OK: {json.dumps(telemetry)[:260]}")
        else:
            log(f"Backend HTTP probe at 127.0.0.1:{backend_port}/api/v1/ml/vector-status is not responding.")
        print_deployment_summary(config, telemetry)
        return 0

    if args.restart and not args.rebuild:
        if args.domain is not None or bool(args.cors_origin):
            log("Applying updated --domain / --cors-origin settings via `up -d`...")
            run_streaming(base_cmd + ["up", "-d", "--remove-orphans"])
        else:
            run_streaming(base_cmd + ["restart"])
        telemetry = wait_for_stack_healthy(docker_prefix, backend_port, tls_enabled=tls_enabled)
        print_deployment_summary(config, telemetry)
        return 0

    # Default action: --up (with optional --rebuild)
    if args.rebuild:
        run_streaming(base_cmd + ["build", "--pull", "backend"])
        run_streaming(base_cmd + ["up", "-d", "--force-recreate", "--remove-orphans"])
    else:
        run_streaming(base_cmd + ["up", "-d", "--build", "--remove-orphans"])

    telemetry = wait_for_stack_healthy(docker_prefix, backend_port, tls_enabled=tls_enabled)
    print_deployment_summary(config, telemetry)
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except VmDeployError as exc:
        log(f"ERROR: {exc}")
        raise SystemExit(1)
