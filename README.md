# InsightNest

InsightNest is a global academic research, admissions, and science-philanthropy platform uniting **Learners**, **Faculty PIs**, **University Admissions Representatives**, **Research Funders**, and **Administrators** across 16 international regions: a real global academic atlas, MySQL-persisted 256d Vector DB + Reciprocal Rank Fusion (RRF) hybrid search, 4 classical machine learning models, 4 API-call-backed embedded agentic workflows, copyright-safe DOI + private-PDF AI paper review verification, a merit-only Faculty-Private Priority Inbox, direct 0%-fee research grantmaking, community Q&A forums, and scholarly publishing workflows.

## Architecture

| Layer | Stack |
| --- | --- |
| Frontend | React 18 + TypeScript + Vite 6, Tailwind CSS v4, Radix UI, Motion/GSAP + Three.js, typed fetch API client |
| Backend | Spring Boot 3.3 (Java 17), Spring Security (JWT + Rotating Refresh Tokens), Spring Data JPA, Apache PDFBox 3 |
| Vector & ML Layer | MySQL `vector_embeddings` (256d Concept-Manifold + Gemini/OpenAI Embeddings), Hot Cosine Index, RRF (`k=60`), L2 Logistic Regression, Cosine `k-NN`, Spherical K-Means++, Multinomial Naive Bayes |
| Database & Storage | MySQL 8 + local `storage/` directory (`STORAGE_PATH`) |

Repository layout:

- [backend/](backend/) — Spring Boot API (`com.insightnest.*` modules: `auth`, `user`, `profile`, `university`, `program`, `scholarship`, `research`, `faculty`, `funding`, `publishing`, `resource`, `forum`, `community`, `webinar`, `discovery`, **`ml`**, **`aiworkflow`**, **`subscription`**, `messaging`, `agent`, `notification`, `audit`, `saved`, `admin`)
- [frontend/](frontend/) — React editorial UI (**Manuscript** light & **Observatory** dark themes, hash-routed workspaces, typed API clients)
- `extras/` — local launcher (`python extras/run.py`), portable JDK 17 / Maven toolchain (`extras/.tools/`), and MySQL seed snapshot (`extras/seed/insightnest_seed.sql`)
- [LICENSE](LICENSE) — MIT

Stakeholder roles: `LEARNER`, `FACULTY`, `UNIVERSITY_REP`, `FUNDER`, `ADMIN`.

---

## Quick Start (Zero External Containers Required)

Teammates pulling `main` only need **MySQL 8**, **Java 17**, and **Node 18+** (or simply Python 3 to run the one-command launcher — no Qdrant/Milvus/Docker containers or paid API keys are required):

```bash
python extras/run.py            # add --reseed to rebuild the seed snapshot
```

Or start backend and frontend manually:

1. Create a MySQL database named `insightnest`.
2. Copy [backend/.env.example](backend/.env.example) to `backend/.env` and set your MySQL credentials (`JWT_SECRET` >= 32 characters). Leave `GEMINI_API_KEY` / `OPENAI_API_KEY` blank for 100% local deterministic execution, or add either key to activate live LLM calls.
3. Run the backend (JDK 17):
   ```bash
   cd backend
   mvn spring-boot:run
   ```
   API runs at `http://localhost:8080` (`http://localhost:8080/swagger-ui/index.html`). Run backend tests with `mvn test`.
4. Run the frontend:
   ```bash
   cd frontend
   npm install
   npm run dev        # http://localhost:5173
   npm run typecheck  # tsc --noEmit
   npm run build      # production bundle
   ```

---

## 10-Persona Passwordless Showcase Auth (2 Per Stakeholder Role)

On `#/login`, InsightNest provides **1-click passwordless JWT sign-in** (`GET /api/v1/auth/personas` & `POST /api/v1/auth/persona-login`) across **10 named academic personas** (2 per stakeholder role) so teammates and evaluators can inspect every workflow and cross-stakeholder privacy boundary cleanly. To switch personas, click **Sign out** first to return to `#/login`:

| Stakeholder Role | Named Personas | Key Showcase State |
| --- | --- | --- |
| **Learners (2)** | **Nusrat Jahan** (`nusrat.jahan@insightnest.com`) · **Arif Hossain** (`arif.hossain@insightnest.com`) | Nusrat holds verified paper reviews + completed AI Viva for Prof. Farhan Rahman; Arif holds an active **Researcher Pro** PPP subscription |
| **Faculty PIs (2)** | **Prof. Dr. Farhan Rahman** (`farhan.rahman@insightnest.com`) · **Prof. Dr. Lukas Meier** (`lukas.meier@insightnest.com`) | Prof. Rahman sees Nusrat pinned #1 in his private **Priority Prep** inbox; Prof. Meier's separate inbox verifies strict cross-faculty privacy (`viewer.id == faculty.id` only) |
| **University Reps (2)** | **Tanvir Ahmed** (BUET Admissions Desk) · **Dr. Claire Moreau** (TUM Graduate Admissions Desk) | Manage institutional degree programmes, step-by-step application procedures, and applicant pipelines (`#/rep`) |
| **Research Funders (2)** | **Dr. Tariq Mahmud** (Frontier Science Catalyst) · **Elena Rostova** (Helvetia Frontier Research Trust) | Full Grantmaking Ledger, 1-click Non-Commercial NDA Vault, Printable 0%-Fee Grant Certificates, and AI Technical Due-Diligence (`#/funder`) |
| **Administrators (2)** | **Dr. Kamal Uddin** (Academic Governance Lead) · **Sarah Jenkins** (Institutional Compliance Lead) | Platform governance, audit trail, user role management, and catalogue moderation (`#/admin`) |

Standard email + password login (`Admin@123` on seeded accounts) and new account registration remain available alongside persona sign-in.

---

## Embedded Vector Store, 4 Classical ML Models & Hybrid RRF Search

### 1. MySQL-Persisted Vector Store (`vector_embeddings`) + Reciprocal Rank Fusion (`RRF`)
- On `ApplicationReadyEvent`, `SemanticVectorStoreService` bulk-indexes all **8 entity types** (`UNIVERSITY`, `PROGRAM`, `FACULTY`, `RESEARCH`, `SCHOLARSHIP`, `FUNDING`, `RESOURCE`, `VENUE`) into MySQL `vector_embeddings` and a thread-safe hot cosine index in **< 500ms** using SHA-256 `contentHash` skip detection and batched `saveAll`.
- **`EmbeddingClient` (`256d`):** Projects documents across **32 curated Academic Semantic Concept Manifolds** (dimensions `0..31`, aligning synonyms such as `{neural, transformer, llm, pytorch}` or `{hydrology, monsoon, watershed, arsenic}`) plus signed Murmur/FNV unigram, bigram, and character 4-gram subword hashing (`32..255`), L2-normalized to unit length (`local-semantic-256d`). Setting `AGENT_EMBEDDINGS_LIVE_API=true` enables live query embeddings via Gemini `text-embedding-004` or OpenAI `text-embedding-3-small`.
- **Hybrid Search (`GET /api/v1/discovery/search`):** `DiscoveryService` fuses dense 256d Vector Cosine ranks with `ClassicalMlSearchEngine` BM25/TF-IDF lexical ranks via **Reciprocal Rank Fusion (`RRF`, `k = 60`)**.

### 2. Four Classical Machine Learning Endpoints (`/api/v1/ml/**`)
- `GET /api/v1/ml/vector-status` — Live vector index telemetry (`256d`, per-entity counts, active provider, RRF engine label).
- `GET /api/v1/ml/similar/{entityType}/{entityId}?limit=4` — **Cosine `k-NN`** nearest-neighbor recommendations (excluding self) with shared latent academic concepts across Universities, Programmes, Scholarships, Faculty, Open Labs, and Grants.
- `GET /api/v1/ml/clusters?k=4` — **Spherical K-Means++ Clustering** (Arthur-Vassilvitskii $D^2$ centroid seeding + cosine Lloyd iterations) over active `RESEARCH`, `FUNDING`, and `PROGRAM` vectors on Explore & Matchmaker.
- `POST /api/v1/ml/admission-readiness` — **Calibrated L2 Logistic Regression** $\sigma(w^\top x + b)$ over 6 standardized features (CGPA, IELTS, publications, project portfolio, 256d profile-to-target vector cosine, and degree-level selectivity fit), returning per-feature log-odds `featureAttributions` and `actionableGaps`. Includes the **Researcher Pro Interactive What-If Simulator** (`hypotheticalCgpa`, `hypotheticalIelts`, `extraPublications`, `extraProjects` -> live `deltaPercent`; cleanly locked with `whatIfLockedForFree = true` on `FREE_SCHOLAR`).
- `POST /api/v1/ml/classify-text` — **Multinomial Naive Bayes** ($\alpha = 0.5$ Laplace smoothing across 8 canonical academic disciplines), powering auto-category & tag suggestions in Forums and discipline classification in the Publishing Hub.

---

## Four API-Call-Backed Embedded Agentic Workflows (`/api/v1/ai-workflows/**`)

Routed through `AgenticLlmGateway`: tries **Google Gemini** (`GEMINI_API_KEY`) -> **OpenAI** (`OPENAI_API_KEY`) -> **Local Ollama** (`AGENT_LLM_ENABLED=true`), and automatically executes a **context-grounded multi-step synthesis fallback** when no API key is set so teammates always receive `200 OK` structured scholarly outputs.

**Subscriber Credit Gate (`UserSubscription`):** `FREE_SCHOLAR` accounts include **5 monthly AI workflow credits** (`HTTP 402 PAYMENT_REQUIRED` once all 5 are used); **Researcher Pro** subscribers (`#/pricing`, including Regional PPP) receive **unlimited** agentic workflows (`remainingCredits = null`).

1. **Paper Methodology Synthesis & Correspondence Copilot:**
   - `POST /api/v1/ai-workflows/paper-synthesis` — Synthesizes `methodologicalThesis`, `keyAssumptions`, `vulnerableEdgeCases`, `vivaPrepQuestions`, and `k-NN` `relatedLibraryResources` from DOI/abstract/section metadata (**copyright-safe:** never exposes verbatim private PDF full text).
   - `POST /api/v1/ai-workflows/correspondence-copilot` — Drafts grounded `CANDIDATE_OUTREACH` or `FACULTY_FIT_SUMMARY` messages anchored in verified `FacultyMaterialRead` reviews, `FacultyInterviewSession` viva scores, and lab openings.
2. **SOP & Programme Fit Critic:**
   - `POST /api/v1/ai-workflows/application-critic` — Critiques applicant statements against target `PROGRAM` or `SCHOLARSHIP` rubrics inside `ApplyFlow`, combining L2 Logistic Regression readiness with `k-NN` matched faculty/labs and a polished scholarly opening excerpt.
3. **Technical Grant Due-Diligence & Milestone Auditor:**
   - `POST /api/v1/ai-workflows/grant-diligence` — Audits `FundingCampaign` itemized budget reconciliation, 7-pillar disclosure completeness, milestone verification checks, funder diligence questions, and `k-NN` comparable campaigns.
4. **Vector-RAG Forum Grounding & Reviewer Rebuttal Matrix:**
   - `POST /api/v1/ai-workflows/forum-grounding` — Retrieves 256d Vector-RAG sources across Library Resources, Faculty DOI Abstracts, and Lab Blogs to draft inline `[1]`, `[2]` cited forum replies and methodological checklists.
   - `POST /api/v1/ai-workflows/rebuttal-matrix` — Parses peer-review decision letters into a structured point-by-point `RebuttalRowDto` matrix (`pointId`, `reviewerConcern`, `severity`, `diplomaticResponse`, `manuscriptChange`) plus an Editor cover note.

---

## Copyright-Safe DOI Paper Judge & Faculty-Private Priority Inbox

- **Abstracts + Official DOIs Publicly; Private PDFs for AI Verification Only:** Public faculty hubs share paper metadata, official `https://doi.org/...` links, abstracts, and structural section outlines — never raw PDF downloads. Professors upload private PDFs (`Apache PDFBox`) solely so the **AI Review Cross-Check Judge** can verify genuine section-level comprehension and block abstract copy-pasting.
- **Merit-Only, Faculty-Private Priority Tag:** Candidates earn Priority Prep status for Professor $X$ **only** by completing both verified paper reviews and a scored AI Viva for Professor $X$ (never via paid subscriptions). Priority metadata is strictly visible **only** when `viewer.id == faculty.id`.
