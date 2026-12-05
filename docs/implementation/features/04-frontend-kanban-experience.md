# Stage 4: Frontend Experience, Scroll-On Animations, and Bento Kanban Board

> **Status:** Implemented & Verified  
> **Last updated:** 2026-12-05  
> **Code areas:** [app/web/src/](../../../app/web/src/), [app/web/index.html](../../../app/web/index.html)  
> **Related theory:** [Lesson 1.2 — Browser, React, and TypeScript](../../01-application/lesson-1.2-browser-react-typescript.md), [Lesson 1.4 — HTTP, REST APIs, and JSON](../../01-application/lesson-1.4-http-rest-apis-json.md)

## 1. Why this exists

In Stage 3, TaskFlow gained real multi-user authentication (`/api/auth/*`) and user-scoped Task CRUD (`/api/tasks/*`), while the React frontend (`app/web`) still only rendered the Stage 1 health check card. Stage 4 delivers the complete interactive user experience: a dark obsidian + lavender-plum Bento interface with Scroll-On Animations (SOA), Login/Register flows, and a live 3-column Kanban workspace.

## 2. What was introduced

- **Typed API Client & Contracts:**
  - [app/web/src/types/api.ts](../../../app/web/src/types/api.ts): TypeScript interfaces matching the Stage 3 backend (`User`, `TaskRecord`, `TaskStatus`, `TaskPriority`, `ValidationDetail`).
  - [app/web/src/services/apiClient.ts](../../../app/web/src/services/apiClient.ts): `fetch` wrapper sending `credentials: "include"` for `HttpOnly` session cookies and parsing structured `{ message, details }` errors into `ApiClientError`.
- **Zero-Dependency Scroll-On Animation (SOA):**
  - [app/web/src/hooks/useScrollReveal.ts](../../../app/web/src/hooks/useScrollReveal.ts): `IntersectionObserver` hook triggering one-shot reveal transitions when sections scroll into view, respecting `prefers-reduced-motion: reduce`.
  - [app/web/src/components/Reveal.tsx](../../../app/web/src/components/Reveal.tsx): Reusable `<Reveal>` wrapper supporting `up`, `left`, and `scale` directions and staggered `delayMs`.
- **Authentication, Profile, & Landing Experience:**
  - [app/web/src/features/auth/AuthExperience.tsx](../../../app/web/src/features/auth/AuthExperience.tsx): Sticky glass navigation bar, user-centric hero and feature showcase with SOA animations, and Login/Register form with inline field errors.
  - [app/web/src/features/auth/ProfileModal.tsx](../../../app/web/src/features/auth/ProfileModal.tsx): Clickable account profile dialog allowing signed-in users to edit their display name (`PATCH /api/auth/me`).
- **Obsidian Bento Kanban & Admin Workspace:**
  - [app/web/src/features/tasks/DashboardWorkspace.tsx](../../../app/web/src/features/tasks/DashboardWorkspace.tsx): Sidebar navigation (`Dashboard`, `Kanban Board`, `High Priority`, plus an `Admin` tab shown only when `user.role === "admin"`), greeting header, status filter pills, search bar, Bento overview cards (completion progress, Priority Watchlist, 2x2 status breakdown), and 3-column Kanban board (`To Do`, `In Progress`, `Completed`) with quick status moves, inline delete confirmation, and loading/empty states.
  - [app/web/src/features/tasks/TaskModal.tsx](../../../app/web/src/features/tasks/TaskModal.tsx): Accessible modal (`Escape` key, backdrop close) for creating and editing tasks.
- **Root App & Styling:**
  - [app/web/src/app/App.tsx](../../../app/web/src/app/App.tsx): Bootstraps session state via `GET /api/auth/me` with `AbortController` (non-blocking, instant load when unauthenticated).
  - [app/web/src/styles/index.css](../../../app/web/src/styles/index.css): Dark obsidian + lavender-plum CSS theme, SOA keyframes/transitions, responsive breakpoints, and `prefers-reduced-motion` support.

## 3. Beginner's mental model

- **Session Bootstrap (`App.tsx`):** When the page loads, React cannot read the `HttpOnly` cookie directly (by design, for security). Instead, it calls `GET /api/auth/me` with `credentials: "include"`. If the browser has a valid session cookie, the API returns `{ user }` and React shows the Kanban workspace; if `401`, React shows the Login/Register landing page.
- **Scroll-On Animation (SOA):** Instead of installing an external animation library, `useScrollReveal` uses the browser's native `IntersectionObserver` API to watch when a section enters the screen and adds the `.soa-reveal--visible` CSS class.

## 4. Business logic and expected behaviour

- **Auth Form:** Switches cleanly between `Sign In` (`POST /api/auth/login`) and `Create Account` (`POST /api/auth/register`). Displays field-level errors (`email`, `password`, `name`) returned by the backend Zod validator.
- **Kanban Columns:** Maps directly to backend `status` values (`todo`, `in_progress`, `completed`).
- **Task Actions:** Creating, editing, quick-moving status, and deleting tasks immediately update the React state from the authoritative server response (`201`, `200`, `204`). Deleting requires a second click (`Confirm`) to prevent accidental data loss.

## 5. How the complete flow works

```mermaid
flowchart TD
    Boot["App.tsx mounts"] -->|GET /api/auth/me + /health/ready| Check{Authenticated?}
    Check -->|401| Auth["AuthExperience (Login / Register + SOA Landing)"]
    Auth -->|POST /api/auth/login or /register| Workspace
    Check -->|200 User| Workspace["DashboardWorkspace (Bento + Kanban)"]
    Workspace -->|GET /api/tasks| Board["3-Column Kanban Board"]
    Board -->|POST / PATCH / DELETE /api/tasks| API["Express API -> Neon PostgreSQL"]
```

## 6. Code map

| File or location | Responsibility | Important symbol(s) |
|---|---|---|
| [app/web/src/types/api.ts](../../../app/web/src/types/api.ts) | Shared frontend API types | `User`, `TaskRecord`, `ApiErrorPayload` |
| [app/web/src/services/apiClient.ts](../../../app/web/src/services/apiClient.ts) | Cookie-enabled REST client | `authApi`, `tasksApi`, `healthApi`, `ApiClientError` |
| [app/web/src/hooks/useScrollReveal.ts](../../../app/web/src/hooks/useScrollReveal.ts) | `IntersectionObserver` SOA hook | `useScrollReveal` |
| [app/web/src/components/Reveal.tsx](../../../app/web/src/components/Reveal.tsx) | Scroll reveal wrapper | `Reveal` |
| [app/web/src/features/auth/AuthExperience.tsx](../../../app/web/src/features/auth/AuthExperience.tsx) | Landing & Login/Register UI | `AuthExperience` |
| [app/web/src/features/tasks/DashboardWorkspace.tsx](../../../app/web/src/features/tasks/DashboardWorkspace.tsx) | Bento overview & Kanban board | `DashboardWorkspace` |
| [app/web/src/features/tasks/TaskModal.tsx](../../../app/web/src/features/tasks/TaskModal.tsx) | Create/Edit task dialog | `TaskModal` |
| [app/web/src/styles/index.css](../../../app/web/src/styles/index.css) | Dark obsidian theme & SOA CSS | `.soa-reveal`, `.glass-panel`, `.kanban-grid` |

## 7. Important code and configuration explained

- **Vite Proxy ([app/web/vite.config.ts](../../../app/web/vite.config.ts)):** Routes `/api/*` and `/health/*` from `http://localhost:5173` to `http://localhost:5000`, keeping auth cookies same-origin during local development.
- **Commands (run from `E:\taskflow` in PowerShell):**
  - `npm run dev --workspace=@taskflow/api` (Terminal 1) and `npm run dev --workspace=@taskflow/web` (Terminal 2) to run the full stack locally.

## 8. Security, data safety, and failure cases

- **No Token Storage in `localStorage`:** Auth relies strictly on `HttpOnly` cookies sent via `credentials: "include"`.
- **Two-Step Delete Confirmation:** Prevents accidental `DELETE /api/tasks/:id` calls.
- **Reduced Motion:** `@media (prefers-reduced-motion: reduce)` disables animations and immediately reveals `.soa-reveal` elements.

## 9. How to run and verify

| Check | Result | Evidence or notes |
|---|---|---|
| `npm run typecheck --workspaces` | Passed | Zero TypeScript errors across `@taskflow/api` and `@taskflow/web`. |
| `npm run build --workspaces` | Passed | Web `tsc && vite build` bundled 37 modules cleanly. |
| `npm test --workspace=@taskflow/api` | Passed | 40/40 API tests passed (including Admin RBAC). |
| Chrome DevTools MCP Audit (`390x844` & `1440x900`) | Passed | Verified Landing SOA scroll reveals, Register/Login, `ProfileModal`, `TaskModal`, Kanban board, and zero horizontal overflow (`overflowX: false`). |

## 10. How to debug it

1. **Login succeeds but refreshing logs you out:**
   - Ensure you open the app via `http://localhost:5173` (using Vite's `/api` proxy) and `FRONTEND_ORIGIN=http://localhost:5173` in `app/api/.env`.
2. **Scroll animations don't trigger:**
   - Check OS/browser "Reduce motion" accessibility settings (`prefers-reduced-motion: reduce` intentionally disables motion).

## 11. Alternatives and trade-offs

- **Custom `IntersectionObserver` + Plain CSS vs. External Animation Libraries (`aos`, `framer-motion`):** Chosen to avoid extra npm installs, keep bundle size lean, and maintain full control over `prefers-reduced-motion`.

## 12. Connection to the theory course

- [Lesson 1.2 — Browser, React, and TypeScript](../../01-application/lesson-1.2-browser-react-typescript.md): Explains React state, effects, and TypeScript UI components. **Optional learning support, not a prerequisite.**

## 13. Limitations and next steps

- **Current Limitation:** Drag-and-drop between Kanban columns is not implemented yet (quick status move buttons and Edit modal handle status transitions).
- **Next Step (Stage 5):** Containerize `app/web` and `app/api` with multi-stage Dockerfiles and Docker Compose.
