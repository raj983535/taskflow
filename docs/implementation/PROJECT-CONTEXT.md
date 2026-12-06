# TaskFlow project context for coding agents

**Last reviewed:** 2026-12-06  
**Current state:** Stage 7 Observability, Structured Logging, and Auth Security Hardening (Implemented & Verified)  
**Purpose:** Give a human or AI coding agent complete, accurate context to begin work safely without relying on a private chat history.

---

## 1. What TaskFlow is

TaskFlow is a learning-oriented full-stack task-management application and a practical engineering learning repository. The application is developed as a real, maintainable project while the learner studies the published theory material at their own pace.

The detailed product requirements and business rules are introduced in incremental vertical slices. Do not invent complex roles, permissions, collaboration rules, billing, notifications, or enterprise features without explicit approval.

---

## 2. The learning and development model

There are two parallel tracks:
- **Theory Track:** The learner studies Phase 0–11 curriculum documents at their own pace. Completing theory is not a prerequisite for implementing code.
- **Implementation Track:** The application is developed in small, verified vertical slices. When an unfamiliar concept is introduced, an implementation guide under `docs/implementation/` explains it in context and links to the relevant theory lesson.

The repository must serve both a reader who wants to understand the code and a reader who wants to study the concepts.

---

## 3. Technology direction and accepted decisions

| Area | Direction | Selected Tooling | Decision Status |
|---|---|---|---|
| Project Structure | Monorepo layout under `app/` | `app/api`, `app/web`, `app/shared` | Accepted ([ADR 0001](decisions/0001-project-folder-structure.md)) |
| Application Foundation | npm Workspaces | Node.js (>=20), npm | Accepted ([ADR 0002](decisions/0002-stage-1-application-foundation.md)) |
| Backend API | Express + TypeScript | Express 4.21, TypeScript 5.7, Helmet, CORS, Zod | Implemented (Stage 1) |
| Web Frontend | React + TypeScript | React 19, Vite 6, Plain CSS | Implemented (Stage 1) |
| Testing Stack | Native Test Runner | `node:test`, `node:assert`, `tsx` | Implemented (Stage 1) |
| Database | PostgreSQL (Neon) | `pg` driver + versioned SQL migrations | Accepted & Implemented (Stage 2, [ADR 0003](decisions/0003-neon-postgresql-and-data-model.md)) |
| Cloud Path | AWS | VPC, ECS/EC2, RDS | Open (Stage 7+) |

Do not quietly substitute other frameworks, databases, or cloud providers without an explicit proposal and accepted decision record.

---

## 4. Current repository state (Stage 3 Complete)

### Implemented and Verified:
- **Workspace Monorepo (Stage 1):** Root `package.json` with npm workspaces (`app/api`, `app/web`).
- **Backend API (`app/api`, Stages 1–3):**
  - Express application with Helmet, CORS restricted to validated frontend origin, JSON body parser, and `cookie-parser`.
  - Validated runtime configuration with Zod (`PORT`, `FRONTEND_ORIGIN`, `DATABASE_URL`).
  - PostgreSQL connection pool (`pg.Pool`) with Neon TLS verification (`app/api/src/db/pool.ts`) and graceful `closePool()` shutdown in `server.ts`.
  - Transactional SQL migration runner (`app/api/src/db/migrate.ts`) tracking applied migrations in `schema_migrations`.
  - Modular health endpoints: `/health/live` (process liveness probe) and `/health/ready` (live PostgreSQL `SELECT 1` readiness probe returning `200` or `503`).
  - **Authentication & Authorization (`app/api/src/modules/auth/`):** `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `PATCH /api/auth/me`, `createRequireAuth` middleware, `scrypt` password hashing, and SHA-256 `HttpOnly` session cookies.
  - **Task CRUD (`app/api/src/modules/tasks/`):** `GET /api/tasks`, `POST /api/tasks`, `PATCH /api/tasks/:id`, `DELETE /api/tasks/:id` with Zod validation and SQL-level `user_id` ownership isolation.
  - Structured JSON logger with automatic secret redaction (`app/api/src/shared/logger.ts`), `X-Request-Id` correlation middleware (`requestContext.ts`), and brute-force rate limiting on `/api/auth/login` & `/api/auth/register` (`rateLimit.ts`).
  - Automated test suite using `node:test` covering configuration validation, pool/migration logic, auth crypto & flows, task CRUD & ownership isolation, admin RBAC, observability/rate-limiting, health probes, 404 handling, and security headers (45 passing tests).
- **Database Schema (`database/migrations/`, Stage 2):**
  - `001_create_users_table.sql`, `002_create_sessions_table.sql`, `003_create_tasks_table.sql`, `004_add_user_role.sql` applied and verified against Neon PostgreSQL.
- **Early CI (Stage 2):** `.github/workflows/ci.yml` running typechecks, API tests, and workspace builds on `main`.
- **Web Frontend (`app/web`, Stage 4):**
  - React 19 + TypeScript browser application bundled with Vite (`36` modules).
  - Dark obsidian + lavender-plum Bento UI (`app/web/src/styles/index.css`) with custom `IntersectionObserver` Scroll-On Animations (`useScrollReveal`, `Reveal`), `:focus-visible`, and `prefers-reduced-motion`.
  - Complete authentication experience (`AuthExperience.tsx`) wired to `/api/auth/register` and `/api/auth/login` with inline Zod error mapping.
  - Interactive Bento dashboard, clickable `ProfileModal` (`PATCH /api/auth/me`), backend-gated Admin Overview (`GET /api/admin/overview`), and mobile-responsive 3-column Kanban board (`DashboardWorkspace.tsx`, `TaskModal.tsx`) verified via Chrome DevTools MCP (`390x844` & `1440x900`).
- **Docker & Compose (`infrastructure/docker/`, Stage 5):**
  - Multi-stage `Dockerfile.api`, `Dockerfile.web`, `.dockerignore`, `nginx.conf`, `docker-compose.yml`, and `.env.docker.example` (ready to run with `docker compose up --build`; not yet executed locally because Docker is not installed on this machine).
- **CI/CD & Cloud Container Verification (`.github/workflows/ci.yml`, Stage 6):**
  - Automated `verify` job (Node 22 typecheck, 41 API tests, workspace builds) and `docker` job (`docker compose config`, `Dockerfile.api` build + `/health/live` container smoke test, `Dockerfile.web` build).
- **Documentation:** Root `README.md`, `folderstructure.md`, [Stage 1 Guide](architecture/01-workspace-and-application-foundation.md), [Stage 2 Guide](architecture/02-database-and-persistence.md), [Stage 3 Guide](features/03-authentication-and-task-api.md), [Stage 4 Guide](features/04-frontend-kanban-experience.md), [Stage 5 Guide](infrastructure/05-docker-and-compose.md), [Stage 6 Guide](infrastructure/06-ci-cd-and-container-verification.md), [Stage 7 Guide](infrastructure/07-observability-and-security-hardening.md), and ADRs 0001–0005.

### Pending Implementation (Upcoming Stages):
- **Stages 8–11:** AWS cloud deployment, scaling, Kubernetes, and Terraform (requires explicit cost approval before provisioning any live cloud resources).

---

## 5. Directory layout and responsibilities

```text
taskflow/
├── AGENTS.md                # Single source of truth for all coding agents
├── README.md                # Public project overview
├── folderstructure.md       # Full architectural directory responsibilities
├── app/
│   ├── web/                 # React 19 browser application
│   ├── api/                 # Express backend HTTP API
│   └── shared/              # Reserved for future shared types/contracts
├── database/
│   ├── migrations/          # Ordered SQL migration files (Stage 2)
│   └── seeds/               # Development test fixtures (Stage 2)
├── infrastructure/
│   ├── local/               # Local environment configuration
│   ├── docker/              # Dockerfiles and Compose configurations (Stage 5)
│   └── aws/                 # AWS deployment templates (Stage 7+)
├── .github/workflows/       # GitHub Actions CI workflows (Stage 6)
├── tests/
│   ├── integration/         # Cross-application integration tests
│   └── e2e/                 # End-to-end browser tests
├── scripts/                 # Repeatable operational scripts
└── docs/
    ├── 00-foundations/ ... 11-kubernetes-terraform/
    └── implementation/
```

---

## 6. Development environment and resource constraints

The primary learner environment is **Windows 11 with PowerShell** on a machine with **~8 GB RAM**.
- Provide PowerShell commands from the correct working directory.
- Keep the local development stack lightweight; avoid unnecessary background services.
- The two hard permission gates from `AGENTS.md` (No unauthorized downloads/installations, No unauthorized paid services/costs) apply to every task.
- Verification commands must be executed and their actual results recorded before claiming success.

---

## 7. Source of truth precedence

When information differs, use this order:
1. Current explicit user-approved requirements and decisions.
2. The root `AGENTS.md` instruction file.
3. Current verified code, tests, and configuration on the active branch.
4. Accepted architecture decision records under `docs/implementation/decisions/`.
5. Current implementation guides under `docs/implementation/`.
6. Project context and README summaries.
7. Older theory examples, drafts, or historical discussion.
