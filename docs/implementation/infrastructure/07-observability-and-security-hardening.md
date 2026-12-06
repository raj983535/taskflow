# Stage 7: Observability, Structured Logging, and Auth Security Hardening

> **Status:** Implemented & Verified  
> **Last updated:** 2026-12-06  
> **Code areas:** [app/api/src/shared/logger.ts](../../../app/api/src/shared/logger.ts), [app/api/src/middleware/requestContext.ts](../../../app/api/src/middleware/requestContext.ts), [app/api/src/middleware/rateLimit.ts](../../../app/api/src/middleware/rateLimit.ts), [app/api/src/app.ts](../../../app/api/src/app.ts)  
> **Related theory:** [Phase 9 — Monitoring and Reliability](../../09-monitoring/README.md) ([Lesson 9.1](../../09-monitoring/lesson-9.1-observability-basics.md), [Lesson 9.2](../../09-monitoring/lesson-9.2-operational-response.md))

## 1. Why this exists

Before deploying an application to any cloud server, two things must be rock-solid at **$0 cost**:
1. **Visibility (Observability):** If a user hits an error, you need a clean way to trace which request failed and how long it took—without ever printing passwords or database URLs into logs.
2. **Abuse Protection (Rate Limiting):** Public login and registration endpoints are the #1 target for automated password-guessing bots. Limiting repeated attempts stops brute-force attacks early.

## 2. What was introduced

- **Structured JSON Logger with Secret Redaction ([logger.ts](../../../app/api/src/shared/logger.ts)):**
  - Outputs single-line JSON (`timestamp`, `level`, `message`, metadata) so cloud log tools can search and filter easily.
  - `redactSensitive()` automatically masks any field matching `password`, `token`, `cookie`, `authorization`, `secret`, or `database_url` with `"[REDACTED]"`.
- **Request Correlation IDs ([requestContext.ts](../../../app/api/src/middleware/requestContext.ts)):**
  - Attaches a unique `X-Request-Id` UUID to every request and response header, and logs completion status + duration in milliseconds.
- **Auth Brute-Force Rate Limiter ([rateLimit.ts](../../../app/api/src/middleware/rateLimit.ts)):**
  - Limits `/api/auth/login` and `/api/auth/register` (default: 40 attempts per 15 minutes per IP), returning `429 Too Many Requests` with `Retry-After` and `X-RateLimit-*` headers.
- **Automated Tests ([observability.test.ts](../../../app/api/src/middleware/observability.test.ts)):**
  - Verifies secret redaction, `X-Request-Id` generation/echoing, and `429` rate-limit enforcement.

## 3. Beginner's mental model

- **`X-Request-Id`:** Like a tracking number on a package. Every HTTP request gets one so you can match a browser error to the exact server log line.
- **Secret Redaction:** Even if a developer accidentally passes `{ password: "..." }` into a log call, `logger.ts` automatically replaces it with `"[REDACTED]"` before it ever reaches the terminal or cloud logs.
- **Rate Limiting:** Like a security guard who says *"You tried the wrong key 40 times in 15 minutes—wait a bit before trying again."*

## 4. Beginner's Cloud Payment & Security Guardrails (Read Before Any Cloud Step!)

When you eventually move from local development to live cloud hosting (AWS, etc.), watch out for these **two common beginner traps**:

### Trap 1: Hidden Cloud Payments
- **Always set a Billing Alarm first** (e.g., AWS Budgets `$1` alert) before launching any cloud resource.
- **Watch out for non-free AWS services:** NAT Gateways (~$32/month), Application Load Balancers (~$16/month), and idle RDS instances cost money even with zero traffic.
- **Cleanup rule:** Always destroy test cloud resources (`terraform destroy` or delete in console) when finished practicing.

### Trap 2: Security Leaks
- **Never commit `.env`** or paste `DATABASE_URL` / API keys into code, logs, or chat.
- **Never trust frontend checks alone:** Always enforce authentication, ownership (`WHERE user_id = $2`), and admin roles (`role = 'admin'`) on the backend and database.

## 5. How to run and verify

| Check | Result | Evidence or notes |
|---|---|---|
| `npm run typecheck --workspaces` | Passed | Zero TypeScript errors. |
| `npm run build --workspaces` | Passed | API `tsc` and Web `vite build` succeeded. |
| `npm test --workspace=@taskflow/api` | Passed | 45/45 tests passed across 15 suites (including secret redaction, `X-Request-Id`, and `429` rate limiting). |

## 6. Connection to the theory course

- [Lesson 9.1 — Observability basics](../../09-monitoring/lesson-9.1-observability-basics.md)
- [Lesson 9.2 — Operational response](../../09-monitoring/lesson-9.2-operational-response.md)
