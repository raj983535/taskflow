# Stage 3: Authentication, Authorization, and Core Task CRUD API

> **Status:** Implemented & Verified  
> **Last updated:** 2026-12-05  
> **Code areas:** [app/api/src/modules/auth/](../../../app/api/src/modules/auth/), [app/api/src/modules/tasks/](../../../app/api/src/modules/tasks/), [app/api/src/shared/validation.ts](../../../app/api/src/shared/validation.ts), [app/api/src/app.ts](../../../app/api/src/app.ts)  
> **Related theory:** [Lesson 1.4 — HTTP, REST APIs, and JSON](../../01-application/lesson-1.4-http-rest-apis-json.md), [Lesson 1.6 — Identity, security, and quality basics](../../01-application/lesson-1.6-identity-security-quality.md), [Authentication and Security](../../01-application/authentication-and-security.md)

## 1. Why this exists

Stage 2 created the `users`, `sessions`, and `tasks` tables in PostgreSQL, but the API had no endpoints to register accounts, sign in, or create and manage tasks. Stage 3 delivers the complete multi-user backend API so multiple users can securely authenticate and manage only their own tasks.

## 2. What was introduced

- **Shared Validation Helper:** [app/api/src/shared/validation.ts](../../../app/api/src/shared/validation.ts) (`formatZodError`, `uuidSchema`) returning consistent `{ message, details }` `400` responses.
- **Auth Cryptography:** [app/api/src/modules/auth/auth.crypto.ts](../../../app/api/src/modules/auth/auth.crypto.ts) (`hashPassword`, `verifyPassword` using `node:crypto` `scrypt` + `timingSafeEqual`; `generateSessionToken`, `hashSessionToken` using `randomBytes` + SHA-256).
- **Auth Repository, Middleware, & Routes:**
  - [auth.types.ts](../../../app/api/src/modules/auth/auth.types.ts) & [auth.repository.ts](../../../app/api/src/modules/auth/auth.repository.ts) (`DESIGNATED_ADMIN_EMAIL`, `UserRole`)
  - [auth.middleware.ts](../../../app/api/src/modules/auth/auth.middleware.ts) (`createRequireAuth`, `createRequireAdmin`, `taskflow_session` cookie)
  - [auth.routes.ts](../../../app/api/src/modules/auth/auth.routes.ts) (`POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `PATCH /api/auth/me`)
- **Admin RBAC Module (`app/api/src/modules/admin/`):**
  - [admin.routes.ts](../../../app/api/src/modules/admin/admin.routes.ts) & [admin.repository.ts](../../../app/api/src/modules/admin/admin.repository.ts): `GET /api/admin/overview` guarded by `createRequireAuth` + `createRequireAdmin`, enforcing both `role === 'admin'` in PostgreSQL ([004_add_user_role.sql](../../../database/migrations/004_add_user_role.sql)) and the designated admin email.
- **Task Repository & CRUD Routes:**
  - [tasks.types.ts](../../../app/api/src/modules/tasks/tasks.types.ts) & [tasks.repository.ts](../../../app/api/src/modules/tasks/tasks.repository.ts)
  - [tasks.routes.ts](../../../app/api/src/modules/tasks/tasks.routes.ts) (`GET /api/tasks`, `POST /api/tasks`, `PATCH /api/tasks/:id`, `DELETE /api/tasks/:id`)
- **Application Wiring:** Updated [app/api/src/app.ts](../../../app/api/src/app.ts) (`createApp`) to mount `/api/auth` and `/api/tasks`, list them at `GET /`, and return `503` when `DatabaseNotConfiguredError` occurs.
- **Automated Tests:** Added [auth.test.ts](../../../app/api/src/modules/auth/auth.test.ts), [tasks.test.ts](../../../app/api/src/modules/tasks/tasks.test.ts), and [admin.test.ts](../../../app/api/src/modules/admin/admin.test.ts) (40 total passing API tests).

## 3. Beginner's mental model

- **Authentication ("Who are you?"):** When you register or log in, the server verifies your password and hands your browser a random secret ticket inside an `HttpOnly` cookie (`taskflow_session`). Because it is `HttpOnly`, browser JavaScript cannot steal it.
- **Authorization ("What are you allowed to touch?"):** On every `/api/tasks` request, the server checks your cookie against the `sessions` table to find your `user.id`, and adds `AND user_id = $2` to every SQL query. Even if User B guesses User A's task UUID, PostgreSQL finds 0 matching rows and the API returns `404`.
- **Why two different hashes?** Passwords are human-chosen, so we hash them with slow, salted `scrypt`. Session tokens are 256-bit random hex strings, so fast SHA-256 hashing is safe and efficient for database lookups.

## 4. Business logic and expected behaviour

- **Registration (`POST /api/auth/register`):** Normalizes email (`trim().toLowerCase()`), requires password >= 8 chars, rejects duplicate emails with `409 Conflict`, creates user + 7-day session, sets `HttpOnly` cookie, returns `201` `{ user }` (without `passwordHash`).
- **Login (`POST /api/auth/login`):** Returns `401` (`"Invalid email or password."`) for both unknown emails and wrong passwords to avoid leaking whether an email exists; on success sets `HttpOnly` cookie and returns `200` `{ user }`.
- **Logout (`POST /api/auth/logout`):** Deletes the hashed session row from `sessions`, clears `taskflow_session`, returns `204 No Content`.
- **Current User (`GET /api/auth/me`):** Protected by `requireAuth`; returns `200` `{ user }` or `401`.
- **Tasks (`GET/POST/PATCH/DELETE /api/tasks`):**
  - Requires valid session (`401` otherwise).
  - `GET /api/tasks` supports optional `?status=todo|in_progress|completed`.
  - `POST /api/tasks` defaults `status` to `'todo'`, `priority` to `'medium'`, `dueDate` to `null`.
  - `PATCH /api/tasks/:id` requires valid UUID (`400` otherwise) and at least one field; returns `404` if not found or owned by another user.
  - `DELETE /api/tasks/:id` requires valid UUID; returns `204` on delete or `404` if not found or owned by another user.

## 5. How the complete flow works

```mermaid
sequenceDiagram
    participant Client as Browser / Client
    participant Auth as /api/auth
    participant Guard as requireAuth Middleware
    participant Tasks as /api/tasks
    participant DB as PostgreSQL (users, sessions, tasks)

    Client->>Auth: POST /api/auth/login (email, password)
    Auth->>DB: SELECT user + verify scrypt hash
    Auth->>DB: INSERT INTO sessions (token_hash, expires_at)
    Auth-->>Client: 200 OK + Set-Cookie: taskflow_session (HttpOnly)

    Client->>Guard: GET /api/tasks (Cookie: taskflow_session)
    Guard->>DB: SELECT user WHERE token_hash = sha256(cookie) AND expires_at > NOW()
    Guard->>Tasks: req.user = authenticated user
    Tasks->>DB: SELECT * FROM tasks WHERE user_id = $1
    Tasks-->>Client: 200 OK { tasks }
```

## 6. Code map

| File or location | Responsibility | Important symbol(s) |
|---|---|---|
| [app/api/src/shared/validation.ts](../../../app/api/src/shared/validation.ts) | Standard Zod error formatting and UUID validation | `formatZodError`, `uuidSchema` |
| [app/api/src/modules/auth/auth.crypto.ts](../../../app/api/src/modules/auth/auth.crypto.ts) | `scrypt` password hashing & SHA-256 session token hashing | `hashPassword`, `verifyPassword`, `generateSessionToken`, `hashSessionToken` |
| [app/api/src/modules/auth/auth.middleware.ts](../../../app/api/src/modules/auth/auth.middleware.ts) | Session cookie verification middleware | `createRequireAuth`, `SESSION_COOKIE_NAME` |
| [app/api/src/modules/auth/auth.repository.ts](../../../app/api/src/modules/auth/auth.repository.ts) | Parameterized PostgreSQL queries for `users` & `sessions` | `createPgAuthRepository`, `DatabaseNotConfiguredError` |
| [app/api/src/modules/auth/auth.routes.ts](../../../app/api/src/modules/auth/auth.routes.ts) | Auth HTTP endpoints | `createAuthRouter` |
| [app/api/src/modules/tasks/tasks.repository.ts](../../../app/api/src/modules/tasks/tasks.repository.ts) | User-scoped PostgreSQL CRUD queries for `tasks` | `createPgTasksRepository` |
| [app/api/src/modules/tasks/tasks.routes.ts](../../../app/api/src/modules/tasks/tasks.routes.ts) | Task CRUD HTTP endpoints | `createTasksRouter` |
| [app/api/src/app.ts](../../../app/api/src/app.ts) | Mounts `/health`, `/api/auth`, `/api/tasks`, error handler | `createApp`, `app` |

## 7. Important code and configuration explained

- **Cookie settings (`getSessionCookieOptions`):** `httpOnly: true`, `sameSite: "lax"`, `secure: config.NODE_ENV === "production"`, `path: "/"`, `maxAge: 7 days`.
- **Commands (run from `E:\taskflow` in PowerShell):**
  - `npm test --workspace=@taskflow/api` — Runs all 37 API tests.
  - `npm run dev --workspace=@taskflow/api` — Starts the API on `http://localhost:5000` with live Neon PostgreSQL.

## 8. Security, data safety, and failure cases

- **No Plaintext Passwords or Raw Tokens Stored:** `users.password_hash` stores `scrypt$<salt>$<hash>`; `sessions.token_hash` stores SHA-256 of the cookie token.
- **No Password Leakage:** `PublicUser` omits `passwordHash` in all API responses.
- **SQL Injection Prevention:** All queries use `$1, $2, ...` parameterized placeholders; `PATCH` dynamically builds only whitelisted column assignments.
- **Ownership Enforcement:** `PATCH` and `DELETE` include `AND user_id = $n` in SQL so cross-user access is impossible even if a task UUID is known.

## 9. How to run and verify

| Check | Result | Evidence or notes |
|---|---|---|
| `npm run typecheck --workspaces` | Passed | Zero TypeScript errors across `@taskflow/api` and `@taskflow/web`. |
| `npm run build --workspaces` | Passed | API `tsc` and Web `tsc && vite build` succeeded. |
| `npm test --workspace=@taskflow/api` | Passed | 37/37 tests passed across 11 suites (`config`, `db`, `migrate`, `auth`, `tasks`, `health`). |

## 10. How to debug it

1. **Requests return `401 Authentication required.`:**
   - Ensure the client sends cookies (`credentials: "include"` in `fetch`) and the session has not expired or been logged out.
2. **Requests return `503 Database service is not configured.`:**
   - Ensure `app/api/.env` has a valid `DATABASE_URL` and you started the API from `app/api` (or via `npm run dev --workspace=@taskflow/api`).

## 11. Alternatives and trade-offs

See [ADR 0004 — Stage 3 Portable Express Session Authentication and Task CRUD API](../decisions/0004-stage-3-auth-and-task-api.md) for why self-hosted Express sessions were selected over Managed Neon Auth.

## 12. Connection to the theory course

- [Lesson 1.4 — HTTP, REST APIs, and JSON](../../01-application/lesson-1.4-http-rest-apis-json.md) & [API Reference](../../01-application/api-reference.md)
- [Lesson 1.6 — Identity, security, and quality basics](../../01-application/lesson-1.6-identity-security-quality.md) & [Authentication and Security](../../01-application/authentication-and-security.md)

**These lessons are optional learning support, not prerequisites for using or changing the implementation.**

## 13. Limitations and next steps

- **Current Limitation:** Frontend UI (`app/web`) still displays only the Stage 1 health dashboard; login/register forms and the Kanban board are not built yet.
- **Next Step (Stage 4):** Build the React authentication screens and interactive Kanban board (`Todo`, `In Progress`, `Completed`) connected to `/api/auth` and `/api/tasks`.
