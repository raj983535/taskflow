# Stage 2: PostgreSQL Database and Persistence

> **Status:** Implemented & Verified  
> **Last updated:** 2026-12-05  
> **Code areas:** [app/api/src/db/](../../../app/api/src/db/), [app/api/src/config/config.ts](../../../app/api/src/config/config.ts), [app/api/src/modules/health/health.routes.ts](../../../app/api/src/modules/health/health.routes.ts), [app/api/src/server.ts](../../../app/api/src/server.ts), [database/migrations/](../../../database/migrations/), [.github/workflows/ci.yml](../../../.github/workflows/ci.yml)  
> **Related theory:** [Phase 1 — Database Design](../../01-application/database-design.md)

## 1. Why this exists

In Stage 1, TaskFlow's Express API could only confirm that the Node.js process was running (`/health/ready` returned a static `stage-1-process-only` response) and had no way to store users, login sessions, or tasks.

Stage 2 introduces real relational persistence with PostgreSQL (hosted on **Neon**), establishes the foundational database tables (`users`, `sessions`, `tasks`), connects `/health/ready` to a live database check, and adds an automated CI workflow so every future change is verified.

## 2. What was introduced

- **PostgreSQL Driver:** Added `pg` and `@types/pg` to `@taskflow/api` ([app/api/package.json](../../../app/api/package.json)).
- **Environment Validation:** Extended [app/api/src/config/config.ts](../../../app/api/src/config/config.ts) and [app/api/.env.example](../../../app/api/.env.example) to validate `DATABASE_URL` (`postgres://` or `postgresql://`).
- **Connection Pool & Health Helper:** Added [app/api/src/db/pool.ts](../../../app/api/src/db/pool.ts) with TLS/SSL detection for Neon, `checkDatabaseHealth()`, and `closePool()`.
- **Versioned SQL Migrations:** Added [database/migrations/001_create_users_table.sql](../../../database/migrations/001_create_users_table.sql), [002_create_sessions_table.sql](../../../database/migrations/002_create_sessions_table.sql), and [003_create_tasks_table.sql](../../../database/migrations/003_create_tasks_table.sql), plus the transactional runner [app/api/src/db/migrate.ts](../../../app/api/src/db/migrate.ts) (`npm run db:migrate --workspace=@taskflow/api`).
- **Dependency Readiness Probe:** Updated [app/api/src/modules/health/health.routes.ts](../../../app/api/src/modules/health/health.routes.ts) so `GET /health/ready` runs `SELECT 1` and returns HTTP `200` when connected or `503` when unconfigured/unreachable.
- **Graceful Shutdown:** Updated [app/api/src/server.ts](../../../app/api/src/server.ts) to call `closePool()` on `SIGINT`/`SIGTERM`.
- **Automated Tests & Early CI:** Added [app/api/src/db/db.test.ts](../../../app/api/src/db/db.test.ts), expanded [config.test.ts](../../../app/api/src/config/config.test.ts) and [health.test.ts](../../../app/api/src/modules/health/health.test.ts) (30 passing tests), and added [.github/workflows/ci.yml](../../../.github/workflows/ci.yml).

## 3. Beginner's mental model

- **Connection String (`DATABASE_URL`):** Like a phone number + password + security rule packed into one URL (`postgresql://user:password@host/database?sslmode=require`). It tells the API where the database lives and how to authenticate.
- **Connection Pool (`pg.Pool`):** Opening a fresh TLS + PostgreSQL connection for every HTTP request is slow. A pool keeps a small set of reusable connections open (up to `max: 10` here) and lends them out to requests as needed.
- **SQL Migration:** A numbered `.sql` file (`001_...`, `002_...`, `003_...`) that evolves the database structure in a repeatable order. A tracking table (`schema_migrations`) records which files have already run so running `db:migrate` twice never duplicates tables.
- **Liveness vs. Readiness:** `/health/live` asks *"Is the Node.js process alive?"* `/health/ready` asks *"Is the API actually ready to serve real requests (including reaching PostgreSQL)?"*

## 4. Business logic and expected behaviour

- **Users (`users`):** Emails must be non-blank and unique. Passwords will be stored only as hashes (`password_hash`) in Stage 3.
- **Sessions (`sessions`):** Linked to `users.id` with `ON DELETE CASCADE`, storing `token_hash` and `expires_at` so sessions can be revoked server-side.
- **Tasks (`tasks`):** Every task belongs to a user (`user_id REFERENCES users(id) ON DELETE CASCADE`), must have a non-blank `title`, and enforces allowed values at the database level:
  - `status`: `'todo'`, `'in_progress'`, or `'completed'` (default `'todo'`)
  - `priority`: `'low'`, `'medium'`, or `'high'` (default `'medium'`)
- **`GET /health/ready`:**
  - Returns `200` (`{ status: "ready", stage: "stage-2-database", database: "connected", latencyMs, timestamp }`) when `SELECT 1` succeeds.
  - Returns `503` (`{ status: "not_ready", stage: "stage-2-database", database: "unconfigured" | "unreachable", timestamp }`) when `DATABASE_URL` is missing or PostgreSQL cannot be reached.

## 5. How the complete flow works

```mermaid
flowchart LR
    API["Express API (app/api)"] -->|1. Read DATABASE_URL| Env["config.ts (Zod)"]
    API -->|2. Reuse TLS connections| Pool["pg.Pool (pool.ts)"]
    Pool -->|3. SELECT 1 / SQL| Neon[("Neon PostgreSQL")]
    Ready["GET /health/ready"] --> Pool
    Migrate["migrate.ts (db:migrate)"] -->|BEGIN -> DDL -> schema_migrations -> COMMIT| Neon
```

1. On startup, `config.ts` loads `app/api/.env` (when running in `@taskflow/api`) and validates `DATABASE_URL` if provided.
2. When `/health/ready` is requested, `health.routes.ts` calls `checkDatabaseHealth()`.
3. `pool.ts` lazily creates a `pg.Pool` with TLS (`rejectUnauthorized: true` for Neon) and runs `SELECT 1`.
4. Express returns `200` with latency if the query succeeds, or `503` if unconfigured or unreachable.
5. On `SIGINT`/`SIGTERM`, `server.ts` closes the HTTP server and then calls `closePool()` to release all database connections cleanly.

## 6. Code map

| File or location | Responsibility | Important symbol(s) |
|---|---|---|
| [app/api/src/config/config.ts](../../../app/api/src/config/config.ts) | Validates `PORT`, `NODE_ENV`, `FRONTEND_ORIGIN`, `DATABASE_URL` | `envSchema`, `isValidPostgresUrl` |
| [app/api/src/db/pool.ts](../../../app/api/src/db/pool.ts) | Manages singleton `pg.Pool`, SSL config, health check, shutdown | `buildPoolConfig`, `getPool`, `checkDatabaseHealth`, `closePool` |
| [app/api/src/db/migrate.ts](../../../app/api/src/db/migrate.ts) | Runs unapplied `.sql` migrations inside transactions | `runMigrations` |
| [database/migrations/](../../../database/migrations/) | Versioned PostgreSQL DDL (`001`, `002`, `003`) | `users`, `sessions`, `tasks` |
| [app/api/src/modules/health/health.routes.ts](../../../app/api/src/modules/health/health.routes.ts) | `/health/live` and DB-backed `/health/ready` probes | `createHealthRouter`, `healthRouter` |
| [app/api/src/server.ts](../../../app/api/src/server.ts) | Graceful HTTP + database pool shutdown | `shutdown` |
| [.github/workflows/ci.yml](../../../.github/workflows/ci.yml) | Automated typecheck, API tests, and workspace build on `main` | `verify` job |

## 7. Important code and configuration explained

- **Environment Variables (`app/api/.env`):**
  - `DATABASE_URL` — PostgreSQL connection string. Example placeholder: `postgresql://user:password@localhost:5432/taskflow?sslmode=require`. Never commit real credentials.
- **Commands (run from repository root `E:\taskflow` in PowerShell):**
  - `npm run db:migrate --workspace=@taskflow/api` — Connects to the configured PostgreSQL database, creates `schema_migrations` if missing, and applies any new `.sql` files in `database/migrations/`.
  - `npm test --workspace=@taskflow/api` — Runs all 30 unit and integration tests using `node:test`.
  - `npm run typecheck --workspaces` — Verifies TypeScript types across `app/api` and `app/web`.

## 8. Security, data safety, and failure cases

- **Secret Protection:** `app/api/.env` is ignored by `.gitignore`. Error responses from `/health/ready` report only `"unconfigured"` or `"unreachable"`, never connection strings or database credentials.
- **TLS Verification:** `buildPoolConfig()` enables `ssl: { rejectUnauthorized: true }` for `*.neon.tech` hosts, `sslmode=require`/`verify-full`/`verify-ca`, and production environments.
- **Transactional Rollback:** Each migration file runs inside `BEGIN ... COMMIT` and executes `ROLLBACK` on any SQL error so partial schema changes are not left behind.
- **Cascade Integrity:** `sessions.user_id` and `tasks.user_id` reference `users(id) ON DELETE CASCADE` so deleting a user cleans up their sessions and tasks.

## 9. How to run and verify

| Check | Result | Evidence or notes |
|---|---|---|
| `npm run typecheck --workspaces` | Passed | Zero TypeScript errors across `@taskflow/api` and `@taskflow/web`. |
| `npm run build --workspaces` | Passed | API `tsc` and Web `tsc && vite build` succeeded. |
| `npm test --workspace=@taskflow/api` | Passed | 30/30 tests passed across 8 suites (`config`, `db`, `migrate`, `health`). |
| `npm run db:migrate --workspace=@taskflow/api` | Passed | Applied 3 migrations (`001`, `002`, `003`) to Neon `taskflow` DB; re-run confirmed idempotency (`Applied: 0, Already applied: 3`). |
| Live `GET /health/ready` against Neon | Passed | Returned `HTTP 200` with `{ status: "ready", stage: "stage-2-database", database: "connected" }`. |

## 10. How to debug it

1. **`/health/ready` returns `503` with `database: "unconfigured"`:**
   - Check that `app/api/.env` exists and contains `DATABASE_URL=...`.
   - Ensure you start the API from `app/api` (or via `npm run dev --workspace=@taskflow/api`) so `dotenv` finds `app/api/.env`.
2. **`/health/ready` returns `503` with `database: "unreachable"` or `db:migrate` fails with `ENOTFOUND` / timeout:**
   - Check internet connectivity and verify your Neon project is active in the Neon Console.
   - Verify `DATABASE_URL` includes `?sslmode=require` (or `sslmode=verify-full`).
3. **Migration fails partway through:**
   - Because each migration runs in a transaction, the failed file is rolled back and not recorded in `schema_migrations`. Fix the SQL file and re-run `npm run db:migrate --workspace=@taskflow/api`.

## 11. Alternatives and trade-offs

See [ADR 0003 — Neon PostgreSQL, `pg` Driver, and Versioned SQL Migrations](../decisions/0003-neon-postgresql-and-data-model.md) for the comparison against Prisma/TypeORM and Supabase.

## 12. Connection to the theory course

- [Phase 1 — Database Design](../../01-application/database-design.md): Explains primary keys, foreign keys, `CHECK` constraints, indexes, and parameterized queries (`$1`). **Optional learning support; not a prerequisite for running the code.**

## 13. Limitations and next steps

- **Current Limitation:** No authentication routes or task CRUD endpoints exist yet (only the schema, pool, migration runner, and readiness probe are implemented).
- **Next Step (Stage 3):** Implement user registration/login/logout/session middleware and task CRUD endpoints (`POST/GET/PATCH/DELETE /api/tasks`) with Zod validation and ownership checks.
