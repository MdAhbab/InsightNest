#!/usr/bin/env python3
"""
Cross-platform local launcher for InsightNest (Windows, macOS, Linux).

Capabilities:
  - Creates backend/.env and frontend/.env from .env.example when missing
  - Validates Java (17..21), Apache Maven, and Node.js (18+) + npm
  - Reuses cached portable tools in extras/.tools/ first, or downloads portable
    Temurin JDK 17, Maven 3.9.9, and Node.js 20 LTS into gitignored .tools/
  - Verifies MySQL reachability, or provisions a local mysql:8.0 container
    automatically when --docker-db is passed
  - Starts Spring Boot backend and Vite dev server with full process-tree
    cleanup (Windows taskkill /T /F and POSIX process-group SIGTERM) on Ctrl+C

Usage:
  python run.py
  python run.py --docker-db
  python run.py --skip-install --no-open
  python run.py --backend-port 8080 --frontend-port 5173
"""

from __future__ import annotations

import argparse
import os
import platform
import re
import shutil
import signal
import socket
import subprocess
import sys
import tarfile
import tempfile
import threading
import time
import urllib.request
import webbrowser
import zipfile
from collections import deque
from pathlib import Path
from typing import Deque, Dict, Iterable, List, Optional, Tuple


ROOT = Path(__file__).resolve().parent
BACKEND_DIR = ROOT / "backend"
FRONTEND_DIR = ROOT / "frontend"
EXTRAS_DIR = ROOT / "extras"
EXTRAS_TOOLS_DIR = EXTRAS_DIR / ".tools"
LOCAL_TOOLS_DIR = ROOT / ".tools"
DOWNLOADS_DIR = LOCAL_TOOLS_DIR / "downloads"
SEED_FILE = EXTRAS_DIR / "seed" / "insightnest_seed.sql"

DOCKER_MYSQL_CONTAINER = "insightnest-local-mysql"
DOCKER_MYSQL_VOLUME = "insightnest_local_mysql_data"
DOCKER_MYSQL_IMAGE = "mysql:8.0"

JAVA_MAJOR_MIN = 17
JAVA_MAJOR_MAX = int(os.environ.get("INSIGHTNEST_JAVA_MAX", "21"))
NODE_MAJOR_MIN = 18
MAVEN_VERSION = os.environ.get("INSIGHTNEST_MAVEN_VERSION", "3.9.9")
NODE_VERSION = os.environ.get("INSIGHTNEST_NODE_VERSION", "20.18.1")


class LaunchError(RuntimeError):
    """Raised when preflight setup or process startup fails."""


def log(message: str) -> None:
    print(f"[run.py] {message}", flush=True)


def system_name() -> str:
    name = platform.system().lower()
    if name.startswith("windows"):
        return "windows"
    if name.startswith("darwin"):
        return "mac"
    if name.startswith("linux"):
        return "linux"
    raise LaunchError(f"Unsupported operating system: {platform.system()}")


def node_platform() -> str:
    os_name = system_name()
    if os_name == "windows":
        return "win"
    if os_name == "mac":
        return "darwin"
    return "linux"


def cpu_arch(*, for_node: bool = False) -> str:
    machine = platform.machine().lower()
    if machine in {"x86_64", "amd64"}:
        return "x64"
    if machine in {"aarch64", "arm64"}:
        return "arm64" if for_node else "aarch64"
    raise LaunchError(f"Unsupported CPU architecture: {platform.machine()}")


def archive_suffix(*, for_node: bool = False) -> str:
    if system_name() == "windows":
        return "zip"
    return "tar.xz" if for_node else "tar.gz"


def executable_names(name: str) -> Tuple[str, ...]:
    if system_name() != "windows":
        return (name,)
    return (f"{name}.exe", f"{name}.cmd", f"{name}.bat", name)


def prepend_path(env: Dict[str, str], *paths: Path) -> Dict[str, str]:
    updated = dict(env)
    existing = updated.get("PATH", "")
    prefix = os.pathsep.join(str(p) for p in paths if p.exists())
    if prefix:
        updated["PATH"] = f"{prefix}{os.pathsep}{existing}" if existing else prefix
    return updated


def which(command: str, env: Dict[str, str]) -> Optional[str]:
    return shutil.which(command, path=env.get("PATH"))


def run_cmd(
    command: Iterable[str],
    *,
    cwd: Path,
    env: Dict[str, str],
    check: bool = True,
    timeout: Optional[int] = None,
) -> subprocess.CompletedProcess[str]:
    cmd_list = list(command)
    rendered = " ".join(cmd_list)
    log(f"Running: {rendered}")
    result = subprocess.run(
        cmd_list,
        cwd=str(cwd),
        env=env,
        text=True,
        encoding="utf-8",
        errors="replace",
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        timeout=timeout,
    )
    if result.stdout:
        print(result.stdout, end="" if result.stdout.endswith("\n") else "\n")
    if check and result.returncode != 0:
        raise LaunchError(f"Command failed (exit {result.returncode}): {rendered}")
    return result


def command_output(command: Iterable[str], env: Dict[str, str], timeout: int = 15) -> Tuple[int, str]:
    try:
        result = subprocess.run(
            list(command),
            env=env,
            text=True,
            encoding="utf-8",
            errors="replace",
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            timeout=timeout,
        )
        return result.returncode, result.stdout or ""
    except (OSError, subprocess.SubprocessError):
        return 1, ""


def copy_env_if_missing(target_env: Path) -> None:
    example_env = target_env.with_name(target_env.name + ".example")
    if target_env.exists():
        return
    if not example_env.exists():
        log(f"Warning: {example_env.relative_to(ROOT)} not found; skipping {target_env.relative_to(ROOT)}.")
        return
    shutil.copyfile(example_env, target_env)
    log(f"Created {target_env.relative_to(ROOT)} from {example_env.relative_to(ROOT)}")


def load_env_file(path: Path) -> Dict[str, str]:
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


def parse_major_version(text: str, pattern: str) -> Optional[int]:
    match = re.search(pattern, text)
    if not match:
        return None
    version = match.group(1)
    if version.startswith("1."):
        parts = version.split(".")
        return int(parts[1]) if len(parts) > 1 and parts[1].isdigit() else None
    first = version.split(".", 1)[0].lstrip("v")
    return int(first) if first.isdigit() else None


def download_file(url: str, destination: Path, cached_alt: Optional[Path] = None) -> Path:
    if cached_alt and cached_alt.exists() and cached_alt.stat().st_size > 0:
        log(f"Reusing cached archive: {cached_alt.relative_to(ROOT)}")
        return cached_alt
    if destination.exists() and destination.stat().st_size > 0:
        log(f"Reusing cached archive: {destination.relative_to(ROOT)}")
        return destination

    destination.parent.mkdir(parents=True, exist_ok=True)
    tmp_dest = destination.with_suffix(destination.suffix + ".part")
    log(f"Downloading {url}")
    request = urllib.request.Request(url, headers={"User-Agent": "insightnest-launcher/2.0"})
    with urllib.request.urlopen(request, timeout=180) as response:
        total = response.headers.get("Content-Length")
        total_bytes = int(total) if total and total.isdigit() else None
        read_bytes = 0
        with tmp_dest.open("wb") as handle:
            while True:
                chunk = response.read(1024 * 1024)
                if not chunk:
                    break
                handle.write(chunk)
                read_bytes += len(chunk)
                if total_bytes:
                    percent = int((read_bytes / total_bytes) * 100)
                    print(f"\r[run.py] Downloaded {percent:3d}%", end="", flush=True)
    if total_bytes:
        print()
    tmp_dest.replace(destination)
    return destination


def extract_archive(archive: Path, destination: Path) -> None:
    if destination.exists():
        return
    with tempfile.TemporaryDirectory(prefix="insightnest-tool-") as temp_name:
        temp_dir = Path(temp_name)
        log(f"Extracting {archive.name} -> {destination.relative_to(ROOT)}")
        if archive.suffix == ".zip":
            with zipfile.ZipFile(archive) as zipped:
                zipped.extractall(temp_dir)
        else:
            with tarfile.open(archive, mode="r:*") as tar:
                if hasattr(tarfile, "data_filter"):
                    tar.extractall(temp_dir, filter="data")
                else:
                    tar.extractall(temp_dir)

        candidates = [p for p in temp_dir.iterdir() if p.is_dir()]
        destination.parent.mkdir(parents=True, exist_ok=True)
        if len(candidates) == 1:
            shutil.move(str(candidates[0]), str(destination))
        else:
            destination.mkdir(parents=True, exist_ok=True)
            for item in temp_dir.iterdir():
                shutil.move(str(item), str(destination / item.name))


def find_tool_root(root: Path, binary_name: str) -> Optional[Path]:
    if not root.exists():
        return None
    binaries = executable_names(binary_name)
    search_roots: List[Path] = [root, root / "Contents" / "Home"]
    for child in sorted(root.glob("*")):
        if child.is_dir():
            search_roots.append(child)
            search_roots.append(child / "Contents" / "Home")

    for candidate in search_roots:
        for binary in binaries:
            if (candidate / "bin" / binary).exists() or (candidate / binary).exists():
                return candidate
    return None


def java_major_at(java_executable: str, env: Dict[str, str]) -> Optional[int]:
    code, output = command_output([java_executable, "-version"], env)
    if code != 0 and not output:
        return None
    return parse_major_version(output, r'version "([^"]+)"')


def infer_java_home(java_executable: str) -> Optional[Path]:
    try:
        resolved = Path(java_executable).resolve()
        if resolved.parent.name.lower() == "bin":
            return resolved.parent.parent
    except OSError:
        pass
    return None


def ensure_java(env: Dict[str, str]) -> Dict[str, str]:
    # 1. Check system JAVA_HOME or PATH Java first
    java_candidates: List[Tuple[str, Optional[Path]]] = []
    configured_home = env.get("JAVA_HOME", "").strip()
    if configured_home:
        home_root = find_tool_root(Path(configured_home), "java")
        if home_root:
            for binary in executable_names("java"):
                candidate_bin = home_root / "bin" / binary
                if candidate_bin.exists():
                    java_candidates.append((str(candidate_bin), home_root))
                    break

    path_java = which("java", env)
    if path_java:
        java_candidates.append((path_java, infer_java_home(path_java)))

    incompatible_version: Optional[int] = None
    for java_bin, java_home in java_candidates:
        major = java_major_at(java_bin, env)
        if major is not None and JAVA_MAJOR_MIN <= major <= JAVA_MAJOR_MAX:
            if java_home and java_home.exists():
                env["JAVA_HOME"] = str(java_home)
                env = prepend_path(env, java_home / "bin")
            log(f"System Java {major} detected and compatible ({JAVA_MAJOR_MIN}..{JAVA_MAJOR_MAX}).")
            return env
        if major is not None:
            incompatible_version = major

    if incompatible_version is not None:
        log(
            f"System Java {incompatible_version} is outside supported range "
            f"{JAVA_MAJOR_MIN}..{JAVA_MAJOR_MAX}; switching to portable JDK 17."
        )
    else:
        log("System Java not found; checking portable JDK 17 cache.")

    # 2. Check extras/.tools/jdk-17 FIRST, then .tools/jdk-17
    for cache_dir in (EXTRAS_TOOLS_DIR / "jdk-17", LOCAL_TOOLS_DIR / "jdk-17"):
        cached_root = find_tool_root(cache_dir, "java")
        if cached_root:
            env["JAVA_HOME"] = str(cached_root)
            env = prepend_path(env, cached_root / "bin")
            log(f"Reusing cached portable JDK 17 at {cached_root.relative_to(ROOT)}")
            return env

    # 3. Download portable Temurin JDK 17 into gitignored .tools/
    os_name = system_name()
    arch = cpu_arch()
    suffix = archive_suffix(for_node=False)
    filename = f"temurin-jdk-{JAVA_MAJOR_MIN}-{os_name}-{arch}.{suffix}"
    url = (
        f"https://api.adoptium.net/v3/binary/latest/{JAVA_MAJOR_MIN}/ga/"
        f"{os_name}/{arch}/jdk/hotspot/normal/eclipse"
    )
    archive = download_file(
        url,
        DOWNLOADS_DIR / filename,
        cached_alt=EXTRAS_TOOLS_DIR / "downloads" / filename,
    )
    destination = LOCAL_TOOLS_DIR / "jdk-17"
    extract_archive(archive, destination)

    local_root = find_tool_root(destination, "java")
    if not local_root:
        raise LaunchError("Downloaded Temurin JDK 17, but java binary was not found after extraction.")
    env["JAVA_HOME"] = str(local_root)
    env = prepend_path(env, local_root / "bin")
    log(f"Configured portable JDK 17 at {local_root.relative_to(ROOT)}")
    return env


def ensure_maven(env: Dict[str, str]) -> Dict[str, str]:
    # 1. Check system Maven first (running against already-validated JAVA_HOME)
    mvn_cmd = which("mvn", env)
    if mvn_cmd:
        code, output = command_output([mvn_cmd, "-version"], env)
        if code == 0 and "Apache Maven" in output:
            log("System Apache Maven detected.")
            return env

    # 2. Check extras/.tools/ FIRST, then .tools/
    for tools_base in (EXTRAS_TOOLS_DIR, LOCAL_TOOLS_DIR):
        candidates = [tools_base / f"apache-maven-{MAVEN_VERSION}"]
        if tools_base.exists():
            candidates.extend(sorted(tools_base.glob("apache-maven-*"), reverse=True))
        for candidate_dir in candidates:
            cached_root = find_tool_root(candidate_dir, "mvn")
            if cached_root:
                env = prepend_path(env, cached_root / "bin")
                log(f"Reusing cached portable Maven at {cached_root.relative_to(ROOT)}")
                return env

    # 3. Download portable Maven 3.9.9 into gitignored .tools/
    suffix = archive_suffix(for_node=False)
    filename = f"apache-maven-{MAVEN_VERSION}-bin.{suffix}"
    url = f"https://archive.apache.org/dist/maven/maven-3/{MAVEN_VERSION}/binaries/{filename}"
    archive = download_file(
        url,
        DOWNLOADS_DIR / filename,
        cached_alt=EXTRAS_TOOLS_DIR / "downloads" / filename,
    )
    destination = LOCAL_TOOLS_DIR / f"apache-maven-{MAVEN_VERSION}"
    extract_archive(archive, destination)

    local_root = find_tool_root(destination, "mvn")
    if not local_root:
        raise LaunchError("Downloaded Apache Maven, but mvn binary was not found after extraction.")
    env = prepend_path(env, local_root / "bin")
    log(f"Configured portable Maven at {local_root.relative_to(ROOT)}")
    return env


def ensure_node(env: Dict[str, str]) -> Dict[str, str]:
    # 1. Check system Node 18+ and npm first
    node_cmd = which("node", env)
    npm_cmd = which("npm", env)
    if node_cmd and npm_cmd:
        code, output = command_output([node_cmd, "--version"], env)
        major = parse_major_version(output, r"(v?\d+(?:\.\d+)*)") if code == 0 else None
        if major is not None and major >= NODE_MAJOR_MIN:
            log(f"System Node.js v{major} and npm detected.")
            return env
        if major is not None:
            log(f"System Node.js v{major} is older than v{NODE_MAJOR_MIN}; switching to portable Node.js.")

    # 2. Check extras/.tools/ FIRST, then .tools/
    for tools_base in (EXTRAS_TOOLS_DIR, LOCAL_TOOLS_DIR):
        candidates = [tools_base / f"node-v{NODE_VERSION}"]
        if tools_base.exists():
            candidates.extend(sorted(tools_base.glob("node-v*"), reverse=True))
        for candidate_dir in candidates:
            cached_root = find_tool_root(candidate_dir, "node")
            if cached_root:
                test_env = prepend_path(env, cached_root, cached_root / "bin")
                cached_node = which("node", test_env)
                cached_npm = which("npm", test_env)
                if cached_node and cached_npm:
                    _, out = command_output([cached_node, "--version"], test_env)
                    major = parse_major_version(out, r"(v?\d+(?:\.\d+)*)")
                    if major is not None and major >= NODE_MAJOR_MIN:
                        log(f"Reusing cached portable Node.js at {cached_root.relative_to(ROOT)}")
                        return test_env

    # 3. Download portable Node.js 20 LTS into gitignored .tools/
    plat = node_platform()
    arch = cpu_arch(for_node=True)
    suffix = archive_suffix(for_node=True)
    base_name = f"node-v{NODE_VERSION}-{plat}-{arch}"
    filename = f"{base_name}.{suffix}"
    url = f"https://nodejs.org/dist/v{NODE_VERSION}/{filename}"
    archive = download_file(
        url,
        DOWNLOADS_DIR / filename,
        cached_alt=EXTRAS_TOOLS_DIR / "downloads" / filename,
    )
    destination = LOCAL_TOOLS_DIR / f"node-v{NODE_VERSION}"
    extract_archive(archive, destination)

    local_root = find_tool_root(destination, "node")
    if not local_root:
        raise LaunchError("Downloaded Node.js, but node binary was not found after extraction.")
    env = prepend_path(env, local_root, local_root / "bin")
    log(f"Configured portable Node.js at {local_root.relative_to(ROOT)}")
    return env


def parse_jdbc_mysql_url(url: str) -> Optional[Tuple[str, int, str]]:
    match = re.match(r"jdbc:mysql://([^/:?]+)(?::(\d+))?/([^?]+)", url)
    if not match:
        return None
    host = match.group(1)
    port = int(match.group(2) or "3306")
    database = match.group(3)
    return host, port, database


def wait_for_socket(host: str, port: int, timeout: float) -> bool:
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with socket.create_connection((host, port), timeout=2):
                return True
        except OSError:
            time.sleep(1)
    return False


def port_available(port: int) -> bool:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            sock.bind(("127.0.0.1", port))
            return True
    except OSError:
        return False


def choose_port(preferred: int) -> int:
    if port_available(preferred):
        return preferred
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        port = int(sock.getsockname()[1])
    log(f"Port {preferred} is in use; switching to {port}.")
    return port


def parse_docker_published_port(output: str) -> Optional[int]:
    for raw_line in output.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        match = re.search(r":(\d+)\s*$", line)
        if match:
            return int(match.group(1))
    return None


def build_jdbc_mysql_url(existing_url: str, host: str, port: int, database: str) -> str:
    query = "createDatabaseIfNotExist=true&useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC"
    if "?" in existing_url:
        existing_query = existing_url.split("?", 1)[1].strip()
        if existing_query:
            query = existing_query
            if "createDatabaseIfNotExist=" not in query:
                query = f"{query}&createDatabaseIfNotExist=true"
    return f"jdbc:mysql://{host}:{port}/{database}?{query}"


def ensure_docker_mysql(env: Dict[str, str], host: str, port: int, database: str) -> Dict[str, str]:
    docker_cmd = which("docker", env)
    if not docker_cmd:
        raise LaunchError(
            "--docker-db was requested, but 'docker' was not found on PATH. "
            "Install/start Docker Desktop (or Engine), or start local MySQL 8 manually."
        )

    code, info_out = command_output([docker_cmd, "info"], env, timeout=15)
    if code != 0:
        raise LaunchError(
            "Docker CLI is installed, but the Docker daemon is not running. "
            f"Start Docker Desktop / dockerd and retry. ({info_out.strip()[:200]})"
        )

    inspect_code, inspect_out = command_output(
        [docker_cmd, "inspect", "-f", "{{.State.Running}}", DOCKER_MYSQL_CONTAINER],
        env,
    )
    db_password = env.get("DB_PASSWORD", "")

    if inspect_code == 0:
        is_running = inspect_out.strip().lower() == "true"
        if not is_running:
            log(f"Starting existing Docker container '{DOCKER_MYSQL_CONTAINER}'...")
            run_cmd([docker_cmd, "start", DOCKER_MYSQL_CONTAINER], cwd=ROOT, env=env)
        else:
            log(f"Docker MySQL container '{DOCKER_MYSQL_CONTAINER}' is already running.")

        port_code, port_out = command_output(
            [docker_cmd, "port", DOCKER_MYSQL_CONTAINER, "3306/tcp"],
            env,
            timeout=10,
        )
        published_port = parse_docker_published_port(port_out) if port_code == 0 else None
        if published_port is not None:
            if published_port != port:
                log(
                    f"Existing Docker container '{DOCKER_MYSQL_CONTAINER}' is published on host port {published_port} "
                    f"(DB_URL configured port {port}); updating DB_URL and probe port."
                )
            port = published_port
            env["DB_URL"] = build_jdbc_mysql_url(env.get("DB_URL", ""), "127.0.0.1", port, database)
        else:
            log(
                f"Warning: could not inspect published host port for '{DOCKER_MYSQL_CONTAINER}' "
                f"via `docker port`; keeping port {port}."
            )
    else:
        target_port = port if port_available(port) else choose_port(port)
        if target_port != port:
            port = target_port
        env["DB_URL"] = build_jdbc_mysql_url(env.get("DB_URL", ""), "127.0.0.1", port, database)

        log(f"Creating local MySQL 8.0 Docker container '{DOCKER_MYSQL_CONTAINER}' on port {port}...")
        docker_args = [
            docker_cmd,
            "run",
            "-d",
            "--name",
            DOCKER_MYSQL_CONTAINER,
            "-p",
            f"127.0.0.1:{port}:3306",
            "-v",
            f"{DOCKER_MYSQL_VOLUME}:/var/lib/mysql",
            "-e",
            f"MYSQL_DATABASE={database}",
        ]
        if db_password:
            docker_args.extend(["-e", f"MYSQL_ROOT_PASSWORD={db_password}"])
        else:
            docker_args.extend(["-e", "MYSQL_ALLOW_EMPTY_PASSWORD=yes"])

        docker_args.extend(
            [
                DOCKER_MYSQL_IMAGE,
                "--character-set-server=utf8mb4",
                "--collation-server=utf8mb4_unicode_ci",
            ]
        )
        run_cmd(docker_args, cwd=ROOT, env=env, timeout=180)

    log(f"Waiting for MySQL container '{DOCKER_MYSQL_CONTAINER}' to accept queries...")
    deadline = time.time() + 60
    ping_ready = False
    while time.time() < deadline:
        ping_cmd = [docker_cmd, "exec", DOCKER_MYSQL_CONTAINER, "mysqladmin", "ping", "-h", "127.0.0.1", "--silent"]
        if db_password:
            ping_cmd.append(f"-p{db_password}")
        p_code, _ = command_output(ping_cmd, env, timeout=5)
        if p_code == 0 and wait_for_socket("127.0.0.1", port, timeout=2):
            ping_ready = True
            break
        time.sleep(1.5)

    if not ping_ready:
        raise LaunchError(
            f"Container '{DOCKER_MYSQL_CONTAINER}' did not become healthy in time. "
            f"Inspect logs with: docker logs {DOCKER_MYSQL_CONTAINER}"
        )

    create_sql = f"CREATE DATABASE IF NOT EXISTS `{database}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
    exec_cmd = [docker_cmd, "exec", DOCKER_MYSQL_CONTAINER, "mysql", "-u", "root"]
    if db_password:
        exec_cmd.append(f"-p{db_password}")
    exec_cmd.extend(["-e", create_sql])
    command_output(exec_cmd, env, timeout=10)
    log(f"Docker MySQL 8.0 ready on 127.0.0.1:{port} (database '{database}').")
    return env


def find_mysql_cli(env: Dict[str, str]) -> Optional[str]:
    found = which("mysql", env)
    if found:
        return found
    if system_name() == "windows":
        for pattern in ("Program Files/MySQL/*/bin/mysql.exe", "Program Files (x86)/MySQL/*/bin/mysql.exe"):
            matches = sorted(Path("C:/").glob(pattern))
            if matches:
                return str(matches[-1])
    return None


def mysql_cli(
    env: Dict[str, str],
    cli: str,
    host: str,
    port: int,
    sql: str,
    database: Optional[str] = None,
    stdin_path: Optional[Path] = None,
) -> subprocess.CompletedProcess[bytes]:
    cli_env = dict(env)
    cli_env["MYSQL_PWD"] = env.get("DB_PASSWORD", "")
    command = [
        cli,
        "-h",
        host,
        "-P",
        str(port),
        "-u",
        env.get("DB_USERNAME", "root"),
        "--protocol=TCP",
        "--default-character-set=utf8mb4",
        "-N",
        "-B",
    ]
    if database:
        command.append(database)
    if sql:
        command.extend(["-e", sql])
    handle = stdin_path.open("rb") if stdin_path else None
    try:
        return subprocess.run(
            command,
            env=cli_env,
            stdin=handle,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            timeout=300,
        )
    finally:
        if handle:
            handle.close()


def verify_mysql_login_and_db(env: Dict[str, str], host: str, port: int, database: str) -> Dict[str, str]:
    # Ensure createDatabaseIfNotExist=true is set on DB_URL so JDBC can also create the schema if mysql CLI is absent
    db_url = env.get(
        "DB_URL",
        "jdbc:mysql://localhost:3306/insightnest?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC",
    )
    if "createDatabaseIfNotExist=" not in db_url:
        sep = "&" if "?" in db_url else "?"
        env["DB_URL"] = f"{db_url}{sep}createDatabaseIfNotExist=true"

    cli = find_mysql_cli(env)
    if not cli:
        log("mysql CLI not found on PATH; Spring Boot JDBC will create/verify schema directly.")
        return env

    result = mysql_cli(env, cli, host, port, "SELECT 1")
    output = result.stdout.decode("utf-8", "replace")
    if result.returncode != 0:
        if "Access denied" in output:
            raise LaunchError(
                f"MySQL rejected user '{env.get('DB_USERNAME', 'root')}' using DB_PASSWORD from backend/.env. "
                "Update DB_USERNAME / DB_PASSWORD in backend/.env (or run 'python run.py --docker-db')."
            )
        log(f"Warning: mysql CLI check returned non-zero ({output.strip()[:240]}); proceeding with JDBC.")
        return env

    created = mysql_cli(
        env,
        cli,
        host,
        port,
        f"CREATE DATABASE IF NOT EXISTS `{database}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci",
    )
    if created.returncode == 0:
        log(f"MySQL reachable and database '{database}' verified.")
    return env


def ensure_mysql_ready(env: Dict[str, str], *, docker_db: bool, skip_check: bool) -> Dict[str, str]:
    if skip_check and not docker_db:
        log("Skipping MySQL reachability check (--skip-db-check).")
        return env

    db_url = env.get(
        "DB_URL",
        "jdbc:mysql://localhost:3306/insightnest?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC",
    )
    parsed = parse_jdbc_mysql_url(db_url)
    if not parsed:
        log(f"Custom non-MySQL DB_URL configured ({db_url}); skipping MySQL socket check.")
        return env

    host, port, database = parsed
    if docker_db:
        return ensure_docker_mysql(env, host, port, database)

    log(f"Checking MySQL at {host}:{port} (database '{database}')...")
    if not wait_for_socket(host, port, timeout=5):
        raise LaunchError(
            f"MySQL is not reachable at {host}:{port}.\n"
            "  Option 1 (Docker): Run `python run.py --docker-db` to spin up a local mysql:8.0 container automatically.\n"
            f"  Option 2 (Local):  Start your local MySQL 8 service, ensure database '{database}' is accessible, "
            "and verify DB_URL / DB_PASSWORD in backend/.env."
        )
    return verify_mysql_login_and_db(env, host, port, database)


def maybe_import_legacy_seed(env: Dict[str, str], *, reseed: bool) -> None:
    if not reseed:
        return
    if not SEED_FILE.exists():
        log(
            f"Warning: --reseed was passed, but {SEED_FILE.relative_to(ROOT)} was not found; "
            "skipping legacy SQL seed import (Spring Boot seeds the 16-region Academic Atlas automatically on startup)."
        )
        return
    parsed = parse_jdbc_mysql_url(env.get("DB_URL", "jdbc:mysql://localhost:3306/insightnest"))
    cli = find_mysql_cli(env)
    if not parsed or not cli:
        log(
            "Warning: --reseed was passed, but mysql CLI or a valid MySQL DB_URL was not found; "
            "skipping legacy SQL seed import."
        )
        return
    host, port, database = parsed
    log(f"Importing {SEED_FILE.relative_to(ROOT)} (--reseed)...")
    result = mysql_cli(env, cli, host, port, "", database=database, stdin_path=SEED_FILE)
    if result.returncode != 0:
        log(f"Warning: seed SQL import failed: {result.stdout.decode('utf-8', 'replace').strip()[:400]}")
    else:
        log("Seed SQL snapshot imported.")


def maybe_install_dependencies(env: Dict[str, str], *, skip_install: bool, skip_maven_warmup: bool) -> None:
    if skip_install:
        log("Skipping dependency installation (--skip-install).")
        return

    npm_cmd = which("npm", env)
    if not npm_cmd:
        raise LaunchError("npm executable not found after Node.js setup.")

    if not (FRONTEND_DIR / "node_modules").exists():
        run_cmd(
            [npm_cmd, "install", "--prefer-offline", "--no-audit", "--no-fund"],
            cwd=FRONTEND_DIR,
            env=env,
        )
    else:
        log("frontend/node_modules already present; skipping npm install.")

    if skip_maven_warmup:
        log("Skipping Maven dependency warmup (--skip-maven-warmup).")
        return

    mvn_cmd = which("mvn", env)
    if not mvn_cmd:
        raise LaunchError("mvn executable not found after Maven setup.")
    run_cmd([mvn_cmd, "-q", "-DskipTests", "dependency:go-offline"], cwd=BACKEND_DIR, env=env)


def wait_for_http(url: str, timeout: float) -> bool:
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=3) as response:
                if response.status < 500:
                    return True
        except Exception:
            time.sleep(1)
    return False


RECENT_OUTPUT: Dict[str, Deque[str]] = {}

FAILURE_HINTS: Tuple[Tuple[str, str], ...] = (
    ("Access denied for user", "MySQL rejected DB_USERNAME/DB_PASSWORD in backend/.env."),
    (
        "Unable to determine Dialect",
        "Spring Boot could not connect to MySQL. Check DB_URL/DB_PASSWORD in backend/.env or run with --docker-db.",
    ),
    ("Unknown database", "Target database does not exist. Create it or pass --docker-db."),
    ("was already in use", "Target port is busy. Pass --backend-port or stop the conflicting process."),
    ("UnsupportedClassVersionError", "Incompatible Java version. Delete .tools/jdk-17 and rerun."),
    ("COMPILATION ERROR", "Backend compilation failed. Inspect [backend] compiler output above."),
)


def stream_process(process: subprocess.Popen[str], label: str) -> None:
    assert process.stdout is not None
    recent = RECENT_OUTPUT.setdefault(label, deque(maxlen=400))
    for line in process.stdout:
        recent.append(line)
        print(f"[{label}] {line}", end="")


def failure_hint(label: str) -> str:
    text = "".join(RECENT_OUTPUT.get(label, ()))
    for needle, hint in FAILURE_HINTS:
        if needle in text:
            return f" Hint: {hint}"
    return ""


def start_process(
    command: Iterable[str],
    *,
    cwd: Path,
    env: Dict[str, str],
    label: str,
) -> subprocess.Popen[str]:
    cmd_list = list(command)
    log(f"Starting {label}: {' '.join(cmd_list)}")
    popen_kwargs: dict = {
        "cwd": str(cwd),
        "env": env,
        "text": True,
        "encoding": "utf-8",
        "errors": "replace",
        "stdout": subprocess.PIPE,
        "stderr": subprocess.STDOUT,
        "bufsize": 1,
    }
    if system_name() != "windows":
        popen_kwargs["start_new_session"] = True
    else:
        popen_kwargs["creationflags"] = getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0)

    process: subprocess.Popen[str] = subprocess.Popen(cmd_list, **popen_kwargs)
    thread = threading.Thread(target=stream_process, args=(process, label), daemon=True)
    thread.start()
    return process


def terminate_processes(processes: Iterable[subprocess.Popen[str]]) -> None:
    proc_list = list(processes)
    is_win = system_name() == "windows"

    for process in proc_list:
        if process.poll() is not None:
            continue
        if is_win:
            subprocess.run(
                ["taskkill", "/T", "/F", "/PID", str(process.pid)],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        else:
            try:
                os.killpg(os.getpgid(process.pid), signal.SIGTERM)
            except OSError:
                process.terminate()

    deadline = time.time() + 8.0
    for process in proc_list:
        while process.poll() is None and time.time() < deadline:
            time.sleep(0.2)
        if process.poll() is None:
            if not is_win:
                try:
                    os.killpg(os.getpgid(process.pid), signal.SIGKILL)
                    continue
                except OSError:
                    pass
            process.kill()


def _raise_keyboard_interrupt(signum: int, frame: object) -> None:
    raise KeyboardInterrupt


def serve(
    args: argparse.Namespace,
    env: Dict[str, str],
    mvn_cmd: str,
    npm_cmd: str,
    backend_port: int,
    frontend_port: int,
    processes: List[subprocess.Popen[str]],
) -> None:
    signal.signal(signal.SIGINT, _raise_keyboard_interrupt)
    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, _raise_keyboard_interrupt)

    backend = start_process([mvn_cmd, "spring-boot:run"], cwd=BACKEND_DIR, env=env, label="backend")
    processes.append(backend)

    health_url = f"http://127.0.0.1:{backend_port}/api/v1/ml/vector-status"
    log(f"Waiting for Spring Boot API & 256d vector index on port {backend_port}...")
    deadline = time.time() + 120
    backend_ready = False
    while time.time() < deadline:
        if backend.poll() is not None:
            raise LaunchError(f"Backend exited early with code {backend.returncode}.{failure_hint('backend')}")
        if wait_for_http(health_url, timeout=2):
            backend_ready = True
            break
        time.sleep(1)

    if not backend_ready:
        raise LaunchError(f"Backend did not open port {backend_port} within 120s.{failure_hint('backend')}")

    if args.reseed:
        maybe_import_legacy_seed(env, reseed=True)

    frontend = start_process(
        [npm_cmd, "run", "dev", "--", "--host", "127.0.0.1", "--port", str(frontend_port)],
        cwd=FRONTEND_DIR,
        env=env,
        label="frontend",
    )
    processes.append(frontend)

    frontend_probe_url = f"http://127.0.0.1:{frontend_port}"
    frontend_url = f"http://localhost:{frontend_port}"
    log(f"Waiting for Vite dev server at {frontend_probe_url}...")
    if not wait_for_http(frontend_probe_url, timeout=60):
        if frontend.poll() is not None:
            raise LaunchError(f"Frontend exited early with code {frontend.returncode}.{failure_hint('frontend')}")
        raise LaunchError("Frontend dev server did not respond within 60s.")

    log(f"InsightNest is live -> Frontend: {frontend_url} | API: http://localhost:{backend_port}/api/v1")
    if not args.no_open:
        webbrowser.open(frontend_url)
    log("Press Ctrl+C to stop both servers cleanly.")

    while True:
        for process, label in ((backend, "backend"), (frontend, "frontend")):
            code = process.poll()
            if code is not None:
                raise LaunchError(f"{label} exited with code {code}.{failure_hint(label)}")
        time.sleep(1)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Cross-platform local InsightNest launcher (Spring Boot + MySQL 8 + Vite)."
    )
    parser.add_argument("--skip-install", action="store_true", help="Skip npm install and Maven warmup.")
    parser.add_argument("--skip-maven-warmup", action="store_true", help="Skip Maven dependency:go-offline.")
    parser.add_argument("--no-open", action="store_true", help="Do not open the browser automatically.")
    parser.add_argument(
        "--docker-db",
        action="store_true",
        help="Automatically start/create a local mysql:8.0 Docker container for InsightNest.",
    )
    parser.add_argument("--skip-db-check", action="store_true", help="Skip preflight MySQL socket verification.")
    parser.add_argument("--reseed", action="store_true", help="Import extras/seed/insightnest_seed.sql if present.")
    parser.add_argument("--backend-port", type=int, default=8080, help="Preferred backend port (default: 8080).")
    parser.add_argument("--frontend-port", type=int, default=5173, help="Preferred frontend port (default: 5173).")
    return parser.parse_args()


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass
    if sys.version_info < (3, 9):
        raise LaunchError("Python 3.9 or newer is required to run InsightNest.")

    args = parse_args()

    # Note: frontend/.env.example is created alongside backend/.env.example; copy both if missing
    copy_env_if_missing(BACKEND_DIR / ".env")
    copy_env_if_missing(FRONTEND_DIR / ".env")

    env = dict(os.environ)
    env.update(load_env_file(BACKEND_DIR / ".env"))
    env.update(load_env_file(FRONTEND_DIR / ".env"))
    if "-Dfile.encoding" not in env.get("MAVEN_OPTS", ""):
        env["MAVEN_OPTS"] = (env.get("MAVEN_OPTS", "") + " -Dfile.encoding=UTF-8").strip()

    env = ensure_java(env)
    env = ensure_maven(env)
    env = ensure_node(env)

    backend_port = choose_port(args.backend_port)
    frontend_port = choose_port(args.frontend_port)
    env["SERVER_PORT"] = str(backend_port)
    env["VITE_API_URL"] = f"http://localhost:{backend_port}/api/v1"

    origins = [o.strip() for o in env.get("CORS_ALLOWED_ORIGINS", "").split(",") if o.strip()]
    for host in ("localhost", "127.0.0.1"):
        origin = f"http://{host}:{frontend_port}"
        if origin not in origins:
            origins.append(origin)
    env["CORS_ALLOWED_ORIGINS"] = ",".join(origins)

    env = ensure_mysql_ready(env, docker_db=args.docker_db, skip_check=args.skip_db_check)
    maybe_install_dependencies(
        env,
        skip_install=args.skip_install,
        skip_maven_warmup=args.skip_maven_warmup,
    )

    mvn_cmd = which("mvn", env)
    npm_cmd = which("npm", env)
    if not mvn_cmd or not npm_cmd:
        raise LaunchError("Required build tools (mvn/npm) were not resolved.")

    processes: List[subprocess.Popen[str]] = []
    try:
        serve(args, env, mvn_cmd, npm_cmd, backend_port, frontend_port, processes)
    except KeyboardInterrupt:
        pass
    finally:
        if processes:
            log("Shutting down backend and frontend processes...")
            terminate_processes(processes)
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except LaunchError as exc:
        log(f"ERROR: {exc}")
        raise SystemExit(1)
