# InsightNest

> **Live Deployment:** [https://insightnest-app.vercel.app](https://insightnest-app.vercel.app) — runs immediately in **Automatic Static Atlas Mode** (16-region Academic Atlas, client-side 256d hybrid search, 4 classical ML models, and 10 interactive stakeholder personas) with zero backend setup, and seamlessly upgrades to **Full-Stack Live Mode** when connected to Spring Boot + MySQL.

InsightNest is a global academic research, admissions, and science-philanthropy platform uniting **Learners**, **Faculty PIs**, **University Admissions Representatives**, **Research Funders**, and **Administrators** across 16 international regions: a global academic atlas, MySQL-persisted 256d Vector DB + Reciprocal Rank Fusion (RRF) hybrid search, 4 classical machine learning models, 4 API-call-backed embedded agentic workflows with multi-provider LLM cascade, copyright-safe DOI + private-PDF AI paper review verification, a merit-only Faculty-Private Priority Inbox, direct 0%-fee research grantmaking, community Q&A forums, and scholarly publishing workflows.

## Architecture

| Layer | Stack |
| --- | --- |
| Frontend (Dual-Mode) | React 18 + TypeScript + Vite 6, Tailwind CSS v4, Lucide Icons, Motion, code-split vendor & domain chunks (`vercel.json` ready), automatic Full-Stack Live Mode + Static Atlas Mode |
| Backend | Spring Boot 3.3 (Java 17), Spring Security (JWT + Rotating Refresh Tokens), Spring Data JPA, Apache PDFBox 3 |
| Vector & ML Layer | MySQL `vector_embeddings` (256d Concept-Manifold + Live Embeddings), Hot Unit-Cosine Index, Inverted-Posting BM25/TF-IDF + RRF (`k=60`), L2 Logistic Regression, Cosine `k-NN`, Spherical K-Means++, Multinomial Naive Bayes |
| AI Cascade & Storage | Multi-provider cascade (Gemini -> Groq -> OpenAI -> Ollama -> deterministic synthesis), MySQL 8.0 + persistent `storage/` volume |

Repository layout:

- [backend/](backend/) - Spring Boot API (`com.insightnest.*` modules: `auth`, `user`, `profile`, `university`, `program`, `scholarship`, `research`, `faculty`, `funding`, `publishing`, `resource`, `forum`, `community`, `webinar`, `discovery`, `ml`, `aiworkflow`, `subscription`, `messaging`, `agent`, `notification`, `audit`, `saved`, `admin`) + [backend/Dockerfile](backend/Dockerfile)
- [frontend/](frontend/) - Dual-mode React editorial UI (**Manuscript** light & **Observatory** dark themes, hash-routed workspaces, typed API clients, bundled Static Atlas engine, [frontend/vercel.json](frontend/vercel.json))
- [run.py](run.py) - Cross-platform local launcher (Windows, macOS, Linux) with portable JDK 17 / Maven / Node fallback and optional `--docker-db`
- [run_onVM.py](run_onVM.py), [docker-compose.vm.yml](docker-compose.vm.yml), & [Caddyfile.vm](Caddyfile.vm) - Single-command GCP Compute Engine VM Docker deployment + optional automatic Let's Encrypt HTTPS
- [scripts/qa_verify_full_platform.py](scripts/qa_verify_full_platform.py) - Live end-to-end QA suite executing **35 cross-stack checks** against Spring Boot + MySQL 8.0
- [LICENSE](LICENSE) - MIT

Stakeholder roles: `LEARNER`, `FACULTY`, `UNIVERSITY_REP`, `FUNDER`, `ADMIN`.

### Dual-Mode Frontend

InsightNest's frontend supports two operating modes from a single codebase:

1. **Full-Stack Live Mode** — Connects to the Spring Boot 3.3 + MySQL 8.0 API whenever `VITE_API_URL` is configured (locally via `python run.py`, or in production via `python3 run_onVM.py` on a GCP Compute Engine VM). Persists all data in MySQL 8.0, executes Apache PDFBox private-PDF verification, serves live multi-provider LLM cascades, and runs the 256d MySQL vector store.
2. **Automatic Static Atlas Mode** — Activates automatically on static Vercel deployments such as [https://insightnest-app.vercel.app](https://insightnest-app.vercel.app) whenever `VITE_API_URL` is unset (or locally by setting `VITE_STATIC_MODE=true` in `frontend/.env`). Runs the bundled 16-region Academic Atlas, client-side 256d hybrid search, 4 classical ML models, and all 10 stakeholder personas directly in the browser without requiring a live backend.

---

## Running & Deploying InsightNest

### A. Local Machine (`python run.py` - Windows, macOS, Linux)

Teammates cloning `main` only need **Python 3.9+** (and either a local MySQL 8 server or Docker Desktop for `--docker-db`). `run.py` automatically creates `backend/.env` and `frontend/.env` from `.env.example`, checks system Java (`17..21`), Maven, and Node (`18+`), reuses cached tools in `extras/.tools/` if present, or downloads portable Temurin JDK 17 / Maven 3.9.9 / Node 20 LTS into gitignored `.tools/`:

```bash
# Option 1: Launch with local MySQL 8 running on port 3306
python run.py

# Option 2: Spin up a local mysql:8.0 Docker container automatically
python run.py --docker-db

# Common flags
python run.py --skip-install --no-open --backend-port 8080 --frontend-port 5173
```

Spring Boot automatically initializes schema tables, seeds the 16-region Academic Atlas + 10 showcase personas, and indexes all 256d vectors on startup.

<details>
<summary>Manual backend &amp; frontend commands (without <code>run.py</code>)</summary>

1. Create a MySQL 8 UTF8MB4 database named `insightnest` and copy [backend/.env.example](backend/.env.example) to `backend/.env` and [frontend/.env.example](frontend/.env.example) to `frontend/.env`.
2. Start the backend (JDK 17):
   ```bash
   cd backend
   mvn spring-boot:run
   ```
   API runs at `http://localhost:8080` (`http://localhost:8080/swagger-ui/index.html`). Run backend tests with `mvn test`.
3. Start or build the frontend:
   ```bash
   cd frontend
   npm install --prefer-offline --no-audit --no-fund
   npm run dev        # http://localhost:5173
   npm run typecheck  # tsc --noEmit
   npm run build      # production bundle in dist/
   ```
</details>

---

### B. GCP Compute Engine VM Docker Backend (`python3 run_onVM.py`)

`run_onVM.py` deploys MySQL 8.0 (`insightnest_mysql_data`), the multi-stage Spring Boot JRE container (`insightnest_storage`, `-XX:+UseG1GC -XX:MaxRAMPercentage=70.0` tuned for `e2-small` / `e2-medium` VMs), and optional Caddy 2 Let's Encrypt HTTPS (`Caddyfile.vm`):

```bash
# 1. On a fresh Ubuntu/Debian GCP VM: install Docker Engine + Compose v2 and start the stack
python3 run_onVM.py --install-docker --up

# 2. Recommended when serving a Vercel HTTPS frontend: enable automatic Let's Encrypt TLS via Caddy
#    (Point an A record `api.yourdomain.com` -> VM External IP and open TCP 80 & 443)
python3 run_onVM.py --domain api.yourdomain.com --cors-origin https://insightnest-app.vercel.app

# Day-2 operations
python3 run_onVM.py --status    # Container health + /api/v1/ml/vector-status probe + Vercel/firewall snippet
python3 run_onVM.py --logs      # Stream live container logs
python3 run_onVM.py --rebuild   # Rebuild backend image after git pull and recreate containers
python3 run_onVM.py --restart   # Restart running services
python3 run_onVM.py --down      # Stop containers (MySQL & storage volumes are preserved)
```

On first run, `run_onVM.py` generates gitignored `.env.vm` (`0600` permissions) with cryptographically strong `JWT_SECRET` and `MYSQL_ROOT_PASSWORD` while preserving any `GEMINI_API_KEY` or `GROQ_API_KEY` values, waits for `/api/v1/ml/vector-status` healthchecks, detects the GCP VM external IP via the Compute Engine metadata server, and prints the ready-to-copy `VITE_API_URL` and `gcloud compute firewall-rules create` command.

---

### C. Vercel Frontend Deployment (`frontend/`)

Live deployment: **[https://insightnest-app.vercel.app](https://insightnest-app.vercel.app)**

1. Import the GitHub repository into [Vercel](https://vercel.com/new) and set **Root Directory** to **`frontend`**.
2. Vercel automatically applies [frontend/vercel.json](frontend/vercel.json) (`framework: "vite"`, `buildCommand: "npm run build"`, `outputDirectory: "dist"`, immutable `Cache-Control` headers on `/assets/*`, `X-Content-Type-Options: nosniff` security headers, and SPA rewrite fallback).
3. Choose your runtime mode in Vercel **Project Settings -> Environment Variables**:
   - **Automatic Static Atlas Mode (zero-backend default):** Leave `VITE_API_URL` unset and deploy. Vercel serves the bundled 16-region Academic Atlas, client-side 256d hybrid search, classical ML models, and 10 showcase personas automatically. *(To test Static Atlas Mode locally, set `VITE_STATIC_MODE=true` in `frontend/.env`.)*
   - **Full-Stack Live Mode (connected to GCP VM):** Add:
     ```ini
     VITE_API_URL=https://api.your-vm-domain.com/api/v1
     ```
     *(Because Vercel serves over `https://`, browsers require an `https://` backend URL via `python3 run_onVM.py --domain api.your-vm-domain.com` or Cloudflare Tunnel rather than raw `http://`.)*
4. Deploy on Vercel, then register your production origin on the VM if connecting to a live backend (`https://*.vercel.app` preview deployments are permitted by default):
   ```bash
   python3 run_onVM.py --cors-origin https://insightnest-app.vercel.app
   ```

### D. Live Cross-Stack QA Verification (`scripts/qa_verify_full_platform.py`)

With the Spring Boot + MySQL backend running locally (or on a VM), run the stdlib-only Python QA suite covering **35 live cross-stack checks** (16-region Academic Atlas completeness, 10 showcase personas, Faculty-Private Priority Inbox isolation, copyright-safe DOI + PDFBox judge, 256d vector store + 4 classical ML models, subscriptions, and all 6 embedded agentic workflow endpoints):

```bash
python scripts/qa_verify_full_platform.py --base-url http://localhost:8080/api/v1
```

---

## 10-Persona Passwordless Showcase Auth (2 Per Stakeholder Role)

On `#/login`, InsightNest provides **1-click passwordless JWT sign-in** (`GET /api/v1/auth/personas` & `POST /api/v1/auth/persona-login`) across **10 named academic personas** (2 per stakeholder role) so teammates and evaluators can inspect every workflow and cross-stakeholder privacy boundary cleanly. To switch personas, click **Sign out** first to return to `#/login`:

| Stakeholder Role | Named Personas | Key Showcase State |
| --- | --- | --- |
| **Learners (2)** | **Nusrat Jahan** (`nusrat.jahan@insightnest.com`) · **Arif Hossain** (`arif.hossain@du.ac.bd`) | Nusrat holds verified paper reviews + completed AI Viva for Prof. Farhan Rahman; Arif holds an active **Researcher Pro** PPP subscription |
| **Faculty PIs (2)** | **Prof. Dr. Farhan Rahman** (`farhan.rahman@insightnest.com`) · **Prof. Dr. Lukas Meier** (`lukas.meier@ethz.ch`) | Prof. Rahman sees Nusrat pinned #1 in his private **Priority Prep** inbox; Prof. Meier's separate inbox verifies strict cross-faculty privacy (`viewer.id == faculty.id` only) |
| **University Reps (2)** | **Tanvir Ahmed** (BUET Admissions Desk) · **Dr. Claire Moreau** (TUM Graduate Admissions Desk) | Manage institutional degree programmes, step-by-step application procedures, and applicant pipelines (`#/rep`) |
| **Research Funders (2)** | **Dr. Tariq Mahmud** (Frontier Science Catalyst) · **Elena Rostova** (Helvetia Frontier Research Trust) | Full Grantmaking Ledger, 1-click Non-Commercial NDA Vault, Printable 0%-Fee Grant Certificates, and AI Technical Due-Diligence (`#/funder`) |
| **Administrators (2)** | **Dr. Kamal Uddin** (`admin@insightnest.com`) · **Sarah Jenkins** (Institutional Compliance Lead) | Platform governance, live AI Cascade Studio (`#/admin/ai`), audit trail, user role management, and catalogue moderation |

Standard email + password login (`Admin@123` on seeded accounts) and new account registration remain available alongside persona sign-in.

---

## Embedded Vector Store, 4 Classical ML Models & Hybrid RRF Search

### 1. MySQL-Persisted Vector Store (`vector_embeddings`) + Reciprocal Rank Fusion (`RRF`)
- On `ApplicationReadyEvent`, `SemanticVectorStoreService` bulk-indexes all **8 entity types** (`UNIVERSITY`, `PROGRAM`, `FACULTY`, `RESEARCH`, `SCHOLARSHIP`, `FUNDING`, `RESOURCE`, `VENUE`) into MySQL `vector_embeddings` and a unit-normalized hot cosine index in **< 500ms** using SHA-256 `contentHash` skip detection and batched `saveAll` (< 12 MB total ML/IR steady-state heap overhead).
- **`EmbeddingClient` (`256d`):** Projects documents across **32 curated Academic Semantic Concept Manifolds** (dimensions `0..31`) plus signed Murmur/FNV unigram, bigram, and character 4-gram subword hashing (`32..255`), L2-normalized to unit length (`local-semantic-256d`). Setting `AGENT_EMBEDDINGS_LIVE_API=true` enables live query embeddings via Gemini `text-embedding-004` or OpenAI `text-embedding-3-small`.
- **Hybrid Search (`GET /api/v1/discovery/search`):** `DiscoveryService` fuses dense 256d Vector Cosine ranks with `ClassicalMlSearchEngine` inverted-posting BM25/TF-IDF lexical ranks via **Reciprocal Rank Fusion (`RRF`, `k = 60`)**.

### 2. Four Classical Machine Learning Endpoints (`/api/v1/ml/**`)
- `GET /api/v1/ml/vector-status` - Live vector index telemetry (`256d`, per-entity counts, active provider, RRF engine label; also serves as the container healthcheck).
- `GET /api/v1/ml/similar/{entityType}/{entityId}?limit=4` - **Cosine `k-NN`** nearest-neighbor recommendations (excluding self) across Universities, Programmes, Scholarships, Faculty, Open Labs, and Grants.
- `GET /api/v1/ml/clusters?k=4` - **Spherical K-Means++ Clustering** (Arthur-Vassilvitskii $D^2$ centroid seeding + cosine Lloyd iterations with epoch-invalidated cluster cache) over active `RESEARCH`, `FUNDING`, and `PROGRAM` vectors.
- `POST /api/v1/ml/admission-readiness` - **Calibrated L2 Logistic Regression** $\sigma(w^\top x + b)$ over 6 standardized features (CGPA, IELTS, publications, project portfolio, 256d profile-to-target vector cosine, and degree-level selectivity fit), returning per-feature log-odds `featureAttributions` and `actionableGaps`, plus the **Researcher Pro Interactive What-If Simulator**.
- `POST /api/v1/ml/classify-text` - **Multinomial Naive Bayes** ($\alpha = 0.5$ Laplace smoothing across 8 canonical academic disciplines), powering auto-category & tag suggestions in Forums and discipline classification in the Publishing Hub.

---

## Four API-Call-Backed Embedded Agentic Workflows (`/api/v1/ai-workflows/**`)

Routed through the multi-provider AI cascade (**Google Gemini** -> **Groq** -> **OpenAI** -> **Local Ollama**, configurable live in `#/admin/ai` AI Cascade Studio with encrypted primary/fallback key slots and per-model cooldown failover), falling back automatically to context-grounded multi-step synthesis (`200 OK`) when no API key is configured.

**Subscriber Credit Gate (`UserSubscription`):** `FREE_SCHOLAR` accounts include **5 monthly AI workflow credits** (`HTTP 402 PAYMENT_REQUIRED` once all 5 are used); **Researcher Pro** subscribers (`#/pricing`, including Regional PPP) receive **unlimited** agentic workflows (`remainingCredits = null`).

1. **Paper Methodology Synthesis & Correspondence Copilot:** `POST /api/v1/ai-workflows/paper-synthesis` & `POST /api/v1/ai-workflows/correspondence-copilot`
2. **SOP & Programme Fit Critic:** `POST /api/v1/ai-workflows/application-critic`
3. **Technical Grant Due-Diligence & Milestone Auditor:** `POST /api/v1/ai-workflows/grant-diligence`
4. **Vector-RAG Forum Grounding & Reviewer Rebuttal Matrix:** `POST /api/v1/ai-workflows/forum-grounding` & `POST /api/v1/ai-workflows/rebuttal-matrix`

---

## Copyright-Safe DOI Paper Judge & Faculty-Private Priority Inbox

- **Abstracts + Official DOIs Publicly; Private PDFs for AI Verification Only:** Public faculty hubs share paper metadata, official `https://doi.org/...` links, abstracts, and structural section outlines, never raw PDF downloads (`403 FORBIDDEN` for non-owners). Professors upload private PDFs (`Apache PDFBox`) solely so the **AI Review Cross-Check Judge** can verify genuine section-level comprehension and block abstract copy-pasting.
- **Merit-Only, Faculty-Private Priority Tag:** Candidates earn Priority Prep status for Professor $X$ **only** by completing both verified paper reviews and a scored AI Viva for Professor $X$ (never via paid subscriptions). Priority metadata is strictly visible **only** when `viewer.id == faculty.id`.
