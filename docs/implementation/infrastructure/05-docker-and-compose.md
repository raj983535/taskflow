# Stage 5: Dockerfiles and Docker Compose Local Environment

> **Status:** Implemented (Container build/runtime pending local Docker installation)  
> **Last updated:** 2026-12-05  
> **Code areas:** [infrastructure/docker/](../../../infrastructure/docker/), [.dockerignore](../../../.dockerignore), [app/api/src/config/config.ts](../../../app/api/src/config/config.ts)  
> **Related theory:** [Phase 3 — Docker Fundamentals](../../03-docker/README.md), [Phase 4 — Docker Compose](../../04-compose/README.md)

## 1. Why this exists

Until Stage 4, running TaskFlow required starting two Node terminals manually and connecting to a remote Neon database. Stage 5 packages the backend (`app/api`), frontend (`app/web`), database migrations, and a local PostgreSQL 16 database into repeatable Docker containers managed by a single `docker-compose.yml` file.

## 2. What was introduced

- **[.dockerignore](../../../.dockerignore):** Keeps `node_modules`, `.git`, `dist`, and local `.env` secrets out of Docker build contexts.
- **[Dockerfile.api](../../../infrastructure/docker/Dockerfile.api):** Multi-stage `node:22-slim` image that compiles TypeScript in stage 1 and copies only production dependencies, `dist/`, and `database/migrations/` into a non-root (`USER node`) runtime stage with a `/health/live` healthcheck.
- **[Dockerfile.web](../../../infrastructure/docker/Dockerfile.web):** Multi-stage build that runs `vite build` on `node:22-slim` and serves static assets via `nginx:1.27-alpine`.
- **[nginx.conf](../../../infrastructure/docker/nginx.conf):** Serves the React SPA (`try_files $uri $uri/ /index.html`), adds security headers, and reverse-proxies `/api/` and `/health/` to `http://api:5000`.
- **[docker-compose.yml](../../../infrastructure/docker/docker-compose.yml) & [.env.docker.example](../../../infrastructure/docker/.env.docker.example):** Orchestrates `postgres` (with persistent `taskflow_pgdata` volume), one-shot `migrate`, `api`, and `web` on port `8080`.
- **`COOKIE_SECURE` config option ([config.ts](../../../app/api/src/config/config.ts) & [auth.routes.ts](../../../app/api/src/modules/auth/auth.routes.ts)):** Allows local HTTP Docker testing (`COOKIE_SECURE=false`) while defaulting to `true` when `NODE_ENV=production` behind HTTPS.

## 3. Beginner's mental model

- **Multi-stage Dockerfile:** Think of it like cooking in a prep kitchen (Stage 1: TypeScript compiler, Vite bundler) and plating only the finished meal onto a clean serving tray (Stage 2: small runtime image without heavy dev tools).
- **Docker Compose:** A conductor that starts PostgreSQL first, waits until Postgres is healthy, runs SQL migrations once (`migrate`), starts the Express `api`, and finally starts the `web` Nginx server.
- **Nginx Reverse Proxy:** Because Nginx serves the React files AND forwards `/api/*` to `api:5000` on the same `http://localhost:8080` address, the browser treats everything as one origin so login cookies work smoothly.

## 4. How to run (when Docker is installed)

From `E:\taskflow` in PowerShell:

```powershell
# 1. Optional: copy and customize Docker env values
Copy-Item infrastructure\docker\.env.docker.example infrastructure\docker\.env.docker

# 2. Build images and start Postgres + Migrations + API + Web
docker compose -f infrastructure/docker/docker-compose.yml --env-file infrastructure/docker/.env.docker up --build
```

Then open `http://localhost:8080` in your browser. To stop and keep database data: `docker compose -f infrastructure/docker/docker-compose.yml down`.

## 5. Verification status

| Check | Result | Evidence or notes |
|---|---|---|
| `npm run typecheck --workspaces` | Passed | Verified `COOKIE_SECURE` config and workspace types. |
| `npm run build --workspaces` | Passed | Verified API `tsc` and Web `vite build`. |
| `npm test --workspace=@taskflow/api` | Passed | 41/41 API tests passed. |
| `docker build` / `docker compose up` | **Not run** | Docker CLI is not installed on this local Windows machine. |

## 6. Connection to the theory course

- [Phase 3 — Docker Fundamentals](../../03-docker/README.md): Covers images, containers, and multi-stage `Dockerfile` design.
- [Phase 4 — Docker Compose](../../04-compose/README.md): Covers multi-service networking, volumes, and healthcheck ordering.
