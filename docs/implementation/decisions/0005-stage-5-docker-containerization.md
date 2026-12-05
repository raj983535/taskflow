# 0005 — Stage 5 Multi-Stage Dockerfiles and Docker Compose Stack

> **Status:** Accepted  
> **Date:** 2026-12-05  
> **Decision owners:** TaskFlow Project Owner & Coding Agent

## Context and problem

Stage 5 prepares TaskFlow to run reproducibly as isolated containers (`postgres`, `migrate`, `api`, `web`) using Docker and Docker Compose, so the same application stack runs identically on any developer machine or cloud host.

## Requirements and constraints

- **Small, secure production images:** Separate build tools (`typescript`, `vite`, `tsx`) from runtime containers, and run the API as a non-root user (`USER node`).
- **Windows-to-Linux build reliability:** Avoid `npm ci` failures on Linux caused by Windows-generated `package-lock.json` omitting `@rollup/rollup-linux-x64-gnu` (`npm/cli#4828`).
- **Same-origin cookie support:** Serve the frontend and proxy `/api/` + `/health/` through Nginx on port `8080` so `HttpOnly` session cookies work cleanly in local Docker Compose.
- **No secret baking:** Never copy `.env` files into Docker images.

## Options considered

### Option A — Multi-Stage `node:22-slim` + `nginx:1.27-alpine` + Docker Compose (Selected)

- **Benefits:** `node:22-slim` uses glibc (avoiding Alpine musl native binary issues during Vite/esbuild builds), `nginx:1.27-alpine` keeps the web runtime tiny, and `docker-compose.yml` orchestrates PostgreSQL, one-shot migrations, API, and Web with `service_healthy` / `service_completed_successfully` dependencies.
- **Costs and risks:** Installing dependencies inside the Docker builder omits `package-lock.json` so Linux optional binaries resolve cleanly.
- **Fit for TaskFlow:** Matches Phase 3 and Phase 4 containerization lessons while preventing cross-OS build errors.

### Option B — Single-Stage Node Images

- **Benefits:** Fewer lines in Dockerfile.
- **Costs and risks:** Ships `devDependencies`, TypeScript source, and build caches into production, increasing image size and attack surface.
- **Fit for TaskFlow:** Poor fit for production-style containerization goals.

## Decision

Adopt multi-stage Dockerfiles ([Dockerfile.api](../../../infrastructure/docker/Dockerfile.api), [Dockerfile.web](../../../infrastructure/docker/Dockerfile.web)), root [.dockerignore](../../../.dockerignore), [nginx.conf](../../../infrastructure/docker/nginx.conf), and [docker-compose.yml](../../../infrastructure/docker/docker-compose.yml) with an explicit `COOKIE_SECURE` toggle for local HTTP vs. production HTTPS.

## Related material

- Implementation guide: [Stage 5: Docker and Local Compose Environment](../infrastructure/05-docker-and-compose.md)
- Relevant theory lessons: [Phase 3 — Docker Fundamentals](../../03-docker/README.md), [Phase 4 — Docker Compose](../../04-compose/README.md)
