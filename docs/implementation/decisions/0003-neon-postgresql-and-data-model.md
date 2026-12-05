# 0003 — Neon PostgreSQL, `pg` Driver, and Versioned SQL Migrations

> **Status:** Accepted  
> **Date:** 2026-12-05  
> **Decision owners:** TaskFlow Project Owner & Coding Agent

## Context and problem

Stage 2 of TaskFlow requires connecting the Express API (`app/api`) to a real PostgreSQL database, establishing the core relational schema (`users`, `sessions`, `tasks`), tracking schema changes deterministically, and connecting `/health/ready` to verify live database connectivity.

Because local development runs on Windows 11 with ~8 GB RAM, we need a lightweight, zero-bloat database stack that avoids heavy local background services or large ORM toolchains while preserving standard PostgreSQL compatibility for future Docker (Stage 5) and AWS RDS (Stage 7+) environments.

## Requirements and constraints

- **PostgreSQL compatibility:** Must use standard PostgreSQL SQL so the schema works identically on Neon, local Docker PostgreSQL, and AWS RDS.
- **Lean local footprint:** Must avoid heavy ORMs, local database daemons, or unnecessary global CLIs on an 8 GB RAM machine.
- **Free-tier friendly:** Must work on a genuinely free cloud PostgreSQL tier without hidden charges.
- **Security:** Must enforce TLS/SSL for remote connections, validate `DATABASE_URL` at configuration load time, use parameterized queries (`$1`, `$2`), and never commit secrets.
- **Learning clarity:** SQL schema definitions and migrations must remain explicit and readable for a learner studying relational databases.

## Options considered

### Option A — Standard `pg` driver + Plain Versioned SQL Migrations + Neon Serverless PostgreSQL (Selected)

- **Benefits:** Minimal disk footprint (~3.5 MB for `pg` + `@types/pg`), zero local database RAM overhead when using Neon free tier, 100% standard PostgreSQL SQL, full control over parameterized queries and transactions, and trivial portability to Docker PostgreSQL or AWS RDS.
- **Costs and risks:** Requires writing SQL migrations and TypeScript query helpers manually rather than generating them from an ORM schema.
- **Fit for TaskFlow:** Ideal for both a lean 8 GB RAM machine and a learning-focused project where understanding SQL, transactions, and connection pooling is a core goal.

### Option B — Heavy ORM (Prisma or TypeORM)

- **Benefits:** Auto-generated TypeScript types and declarative schema files.
- **Costs and risks:** Adds large binary engines/dependencies, extra build/generation steps, and hides raw SQL and connection pooling behavior from the learner.
- **Fit for TaskFlow:** Poor fit for the lean-toolchain constraint and learning objectives.

### Option C — Supabase Hosted PostgreSQL

- **Benefits:** Managed PostgreSQL with dashboard.
- **Costs and risks:** User's Supabase free tier reached its 2-project limit.
- **Fit for TaskFlow:** Blocked by account project limit; Neon provides an equivalent free-tier standard PostgreSQL instance.

## Decision

Adopt **Neon** as the cloud PostgreSQL provider for Stage 2 development, **`pg` (`node-postgres`)** as the database client driver in `@taskflow/api`, and **plain versioned `.sql` migrations** under `database/migrations/` executed transactionally by `app/api/src/db/migrate.ts` and tracked in a `schema_migrations` table.

The approved initial schema consists of three core tables:
1. `users` (`id`, `email`, `password_hash`, `name`, `created_at`, `updated_at`)
2. `sessions` (`id`, `user_id`, `token_hash`, `expires_at`, `created_at`)
3. `tasks` (`id`, `user_id`, `title`, `description`, `status`, `priority`, `due_date`, `created_at`, `updated_at`)

## Reasons

1. **Zero local bloat:** No local Postgres server or vendor CLI is required; Express connects directly via `DATABASE_URL` over TLS.
2. **Standard PostgreSQL:** Every migration file uses standard PostgreSQL DDL (`UUID`, `TIMESTAMPTZ`, `CHECK` constraints, foreign keys), so migrating to Docker Compose (Stage 5) or AWS RDS (Stage 7+) requires only changing `DATABASE_URL`.
3. **Explicit error handling & safety:** Each migration runs inside `BEGIN ... COMMIT` with automatic `ROLLBACK` on failure, and `/health/ready` verifies live connectivity via `SELECT 1`.

## Consequences

- `app/api` requires `pg` and `@types/pg` in `app/api/package.json`.
- Local developers must supply `DATABASE_URL` in `app/api/.env` (ignored by Git) to run migrations or receive `200 ready` from `/health/ready`.
- Unit tests and CI can still run without a live database because `DATABASE_URL` is optional at Zod schema parse time and `/health/ready` cleanly reports `503 not_ready` when unconfigured or unreachable.

## Revisit when

- Query volume or schema complexity grows to a point where a lightweight query builder (such as Kysely) would reduce boilerplate without hiding SQL.
- Stage 5 introduces local Docker Compose PostgreSQL alongside Neon.

## Related material

- Implementation guide: [Stage 2: Database and Persistence](../architecture/02-database-and-persistence.md)
- Relevant theory lessons: [Phase 1 — Database Design](../../01-application/database-design.md)
- Code/configuration: [app/api/src/db/pool.ts](../../../app/api/src/db/pool.ts), [app/api/src/db/migrate.ts](../../../app/api/src/db/migrate.ts), [database/migrations/](../../../database/migrations/)
