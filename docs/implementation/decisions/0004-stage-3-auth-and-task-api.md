# 0004 — Stage 3 Portable Express Session Authentication and Task CRUD API

> **Status:** Accepted  
> **Date:** 2026-12-05  
> **Decision owners:** TaskFlow Project Owner & Coding Agent

## Context and problem

Stage 3 introduces multi-user authentication, authorization, and core Task CRUD endpoints on top of Stage 2's PostgreSQL schema (`users`, `sessions`, `tasks`). Because TaskFlow is also designed to teach Docker containerization (Stage 5), GitHub Actions CI (Stage 6), AWS EC2/ALB/RDS deployment (Stage 7+), and Kubernetes/Terraform (Stage 11), the authentication architecture must remain portable across cloud providers and local containers.

## Requirements and constraints

- **Multi-user support:** Any number of users can register, log in, log out, and manage their own isolated tasks.
- **Zero vendor lock-in:** Must work identically against Neon PostgreSQL, local Docker PostgreSQL, and AWS RDS.
- **Lean dependencies:** Must avoid unnecessary external packages on an 8 GB RAM Windows machine.
- **Strong security defaults:** Salted password hashing, `HttpOnly` session cookies, SHA-256 hashed session tokens in the database, Zod validation at trust boundaries, and SQL-level ownership enforcement (`WHERE id = $1 AND user_id = $2`).

## Options considered

### Option A — Self-Hosted Express Session Auth (`node:crypto` + `pg` + `cookie-parser`) (Selected)

- **Benefits:** Zero new npm dependencies; uses the `users` and `sessions` tables already created in Stage 2; 100% portable to Docker Compose and AWS RDS; teaches real-world authentication and session revocation mechanics.
- **Costs and risks:** Begins with email + password login; social OAuth or email OTP would require additional endpoints or a later migration if desired.
- **Fit for TaskFlow:** Best fit for both learning advanced infrastructure (Docker, AWS, Kubernetes) and keeping full control over the security boundary.

### Option B — Neon Auth (Managed Better Auth via `@neon/auth`)

- **Benefits:** Built-in social OAuth, magic links, and email OTP managed by Neon.
- **Costs and risks:** Tied to Neon's cloud Auth URL and `neon_auth` schema; cannot run inside local Docker PostgreSQL or AWS RDS without re-architecting; requires installing `@neon/auth`.
- **Fit for TaskFlow:** Less suitable for the portable Docker/AWS/Kubernetes curriculum, though still possible to adopt later if managed OAuth becomes a priority.

## Decision

Implement **Option A**: server-side session authentication in Express (`app/api/src/modules/auth/`) using Node.js built-in `node:crypto` (`scrypt` with 16-byte random salts for passwords, `randomBytes(32)` + SHA-256 for session tokens) and `HttpOnly` cookies, paired with user-scoped Task CRUD endpoints (`app/api/src/modules/tasks/`).

## Reasons

1. **Full portability:** Moving from Neon to Docker PostgreSQL or AWS RDS requires only changing `DATABASE_URL`.
2. **Defense-in-depth authorization:** Every task query scopes by `req.user.id` derived from the verified server-side session, never trusting client-supplied user IDs.
3. **Zero extra installs:** Uses built-in `node:crypto` and `cookie-parser` already installed in Stage 1.

## Consequences

- `app/api` exposes `/api/auth/*` (`register`, `login`, `logout`, `me`) and `/api/tasks/*` (`GET`, `POST`, `PATCH`, `DELETE`).
- Repository interfaces (`AuthRepository`, `TasksRepository`) allow both PostgreSQL production execution and deterministic in-memory integration testing in CI.
- Migrating to an external OAuth provider later remains straightforward if needed.

## Revisit when

- Social OAuth (Google/GitHub) or passwordless login (Magic Links / OTP) becomes a product requirement.

## Related material

- Implementation guide: [Stage 3: Authentication and Task CRUD API](../features/03-authentication-and-task-api.md)
- Relevant theory lessons: [Phase 1 — Authentication and Security](../../01-application/authentication-and-security.md), [Phase 1 — API Reference](../../01-application/api-reference.md)
- Code/configuration: [app/api/src/modules/auth/](../../../app/api/src/modules/auth/), [app/api/src/modules/tasks/](../../../app/api/src/modules/tasks/), [app/api/src/app.ts](../../../app/api/src/app.ts)
