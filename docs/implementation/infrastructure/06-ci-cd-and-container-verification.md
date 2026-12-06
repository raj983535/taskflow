# Stage 6: Automated CI/CD and Cloud Docker Verification

> **Status:** Implemented  
> **Last updated:** 2026-12-06  
> **Code areas:** [.github/workflows/ci.yml](../../../.github/workflows/ci.yml), [infrastructure/docker/](../../../infrastructure/docker/)  
> **Related theory:** [Phase 8 — CI/CD with GitHub Actions](../../08-cicd/README.md)

## 1. Why this exists

On an 8 GB RAM Windows 11 laptop, running Docker Desktop locally takes significant memory and disk space. Stage 6 solves this by offloading **Docker image builds, Compose validation, and container smoke tests** to GitHub Actions' free Linux cloud runners every time code is pushed or opened as a pull request on `main`.

## 2. What was introduced

Updated [.github/workflows/ci.yml](../../../.github/workflows/ci.yml) with two sequential jobs:

1. **`verify` (`Typecheck, Test, and Build`):**
   - Checks out the repository and sets up Node.js 22.
   - Removes the Windows-generated `package-lock.json` on the Linux runner before running `npm install --no-audit --no-fund` so Linux optional dependencies (such as `@rollup/rollup-linux-x64-gnu`) install cleanly.
   - Runs `npm run typecheck --workspaces`, `npm test --workspace=@taskflow/api`, and `npm run build --workspaces`.
2. **`docker` (`Docker Compose & Image Verification`, `needs: verify`):**
   - Validates [docker-compose.yml](../../../infrastructure/docker/docker-compose.yml) syntax with `docker compose ... config -q`.
   - Builds [Dockerfile.api](../../../infrastructure/docker/Dockerfile.api) (`taskflow-api:ci`).
   - Boots the built API container in Docker and polls `http://127.0.0.1:5000/health/live` to prove the production container starts and responds cleanly.
   - Builds [Dockerfile.web](../../../infrastructure/docker/Dockerfile.web) (`taskflow-web:ci`).

## 3. Beginner's mental model

- **CI (Continuous Integration):** An automated robot on GitHub that checks your code every time you push. If a TypeScript error, failing test, or broken Dockerfile slips in, GitHub turns red and tells you immediately.
- **Job Dependency (`needs: verify`):** GitHub only spends time building Docker images *after* TypeScript, tests, and Vite builds have passed.
- **Smoke Test:** Starting the real Docker container for a few seconds and calling `/health/live` proves the container didn't just build—it actually boots and listens on port `5000`.

## 4. Security and data safety

- **No Secrets Needed in CI:** The `verify` job uses deterministic in-memory repositories for auth/task/admin tests, and the `docker` smoke test checks `/health/live` (process liveness), so your real Neon `DATABASE_URL` never needs to be stored or exposed in basic CI runs.

## 5. Connection to the theory course

- [Phase 8 — CI/CD with GitHub Actions](../../08-cicd/README.md): Explains workflows, jobs, runners, and automated quality gates. **Optional learning support; not a prerequisite for using the workflow.**
