# Docker

This directory contains TaskFlow's Stage 5 containerization and local multi-service orchestration setup:

- `Dockerfile.api` — Multi-stage `node:22-slim` build and non-root production runtime for `@taskflow/api`.
- `Dockerfile.web` — Multi-stage `node:22-slim` Vite build + `nginx:1.27-alpine` static & reverse-proxy runtime for `@taskflow/web`.
- `nginx.conf` — SPA routing and `/api/` + `/health/` reverse-proxy configuration.
- `docker-compose.yml` — Orchestrates `postgres` (`postgres:16-alpine`), one-shot `migrate`, `api`, and `web`.
- `.env.docker.example` — Safe template for local Docker Compose environment variables.

See the [Stage 5 Implementation Guide](../../docs/implementation/infrastructure/05-docker-and-compose.md) and [ADR 0005](../../docs/implementation/decisions/0005-stage-5-docker-containerization.md) for usage and verification status.
