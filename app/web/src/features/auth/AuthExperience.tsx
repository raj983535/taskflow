import { useState, FormEvent } from "react";
import { authApi, ApiClientError } from "../../services/apiClient";
import type { HealthReadyResponse, User } from "../../types/api";
import { Reveal } from "../../components/Reveal";
import {
  BrandMarkIcon,
  DatabaseIcon,
  KanbanIcon,
  ShieldIcon,
} from "../../components/Icons";

interface AuthExperienceProps {
  onAuthenticated: (user: User) => void;
  healthStatus: { ok: boolean; data: HealthReadyResponse | null } | null;
}

export function AuthExperience({ onAuthenticated, healthStatus }: AuthExperienceProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function switchMode(nextMode: "login" | "register") {
    setMode(nextMode);
    setErrorMessage(null);
    setFieldErrors({});
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setFieldErrors({});

    try {
      const response =
        mode === "login"
          ? await authApi.login(email, password)
          : await authApi.register(email, password, name);
      onAuthenticated(response.user);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
        const mapped: Record<string, string> = {};
        for (const detail of err.details) {
          if (!mapped[detail.field]) {
            mapped[detail.field] = detail.message;
          }
        }
        setFieldErrors(mapped);
      } else {
        setErrorMessage("Unable to reach the TaskFlow API. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  const dbConnected = healthStatus?.ok && healthStatus.data?.database === "connected";

  return (
    <div className="landing-shell">
      <div className="ambient-glow ambient-glow--top" aria-hidden="true" />
      <div className="ambient-glow ambient-glow--mid" aria-hidden="true" />

      <header className="landing-nav">
        <a href="#top" className="brand-lockup">
          <span className="brand-icon-wrap">
            <BrandMarkIcon size={20} />
          </span>
          <span className="brand-text">TaskFlow</span>
        </a>

        <nav className="landing-nav-links" aria-label="Primary">
          <a href="#features">Workflow</a>
          <a href="#architecture">Architecture</a>
          <a href="#auth-panel">Sign In</a>
        </nav>

        <div className="health-pill" title="Live API and PostgreSQL readiness">
          <span className={`status-dot ${dbConnected ? "status-dot--ok" : "status-dot--warn"}`} />
          <span>{dbConnected ? "API & Neon Ready" : "Checking API"}</span>
        </div>
      </header>

      <main id="top" className="landing-main">
        <section className="hero-grid">
          <div className="hero-copy">
            <div className="hero-eyebrow hero-enter">
              <span className="eyebrow-dot" />
              <span>Full-Stack PostgreSQL Kanban Workspace</span>
            </div>

            <h1 className="hero-title hero-enter hero-enter--delay-1">
              Ship work with <span className="text-lavender">focused clarity</span>, not clutter.
            </h1>

            <p className="hero-subtitle hero-enter hero-enter--delay-2">
              TaskFlow pairs a dark, distraction-free Kanban workspace with real PostgreSQL
              persistence, salted session security, and strict per-user task isolation.
            </p>

            <div className="hero-preview-bento hero-enter hero-enter--delay-3" aria-hidden="true">
              <div className="preview-stat">
                <span className="preview-stat-label">Workflow Columns</span>
                <span className="preview-stat-value">To Do · Active · Done</span>
              </div>
              <div className="preview-stat">
                <span className="preview-stat-label">Session Security</span>
                <span className="preview-stat-value">HttpOnly · scrypt</span>
              </div>
              <div className="preview-stat">
                <span className="preview-stat-label">Data Layer</span>
                <span className="preview-stat-value">Neon PostgreSQL</span>
              </div>
            </div>
          </div>

          <div id="auth-panel" className="auth-card glass-panel hero-enter hero-enter--delay-2">
            <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "login"}
                className={`pill-tab ${mode === "login" ? "pill-tab--active" : ""}`}
                onClick={() => switchMode("login")}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "register"}
                className={`pill-tab ${mode === "register" ? "pill-tab--active" : ""}`}
                onClick={() => switchMode("register")}
              >
                Create Account
              </button>
            </div>

            <div className="auth-card-header">
              <h2>{mode === "login" ? "Welcome back" : "Start your workspace"}</h2>
              <p>
                {mode === "login"
                  ? "Sign in with your TaskFlow account to access your private board."
                  : "Create an account backed by PostgreSQL and encrypted sessions."}
              </p>
            </div>

            {errorMessage && (
              <div className="alert-banner alert-banner--error" role="alert">
                {errorMessage}
              </div>
            )}

            <form className="auth-form" onSubmit={handleSubmit} noValidate>
              {mode === "register" && (
                <div className="form-field">
                  <label htmlFor="auth-name">
                    Name <span className="field-optional">(optional)</span>
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    autoComplete="name"
                    placeholder="e.g. Nadia Rachel"
                    value={name}
                    maxLength={120}
                    onChange={(e) => setName(e.target.value)}
                  />
                  {fieldErrors.name && <span className="field-error">{fieldErrors.name}</span>}
                </div>
              )}

              <div className="form-field">
                <label htmlFor="auth-email">Email address</label>
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                {fieldErrors.email && <span className="field-error">{fieldErrors.email}</span>}
              </div>

              <div className="form-field">
                <label htmlFor="auth-password">
                  Password {mode === "register" && <span className="field-optional">(min 8 chars)</span>}
                </label>
                <input
                  id="auth-password"
                  type="password"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  required
                  minLength={mode === "register" ? 8 : 1}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                {fieldErrors.password && <span className="field-error">{fieldErrors.password}</span>}
              </div>

              <button type="submit" className="btn-primary btn-full" disabled={submitting}>
                {submitting
                  ? mode === "login"
                    ? "Signing in..."
                    : "Creating account..."
                  : mode === "login"
                  ? "Sign In to Workspace"
                  : "Create Account"}
              </button>
            </form>
          </div>
        </section>

        <section id="features" className="landing-section">
          <Reveal direction="up">
            <div className="section-heading">
              <span className="section-tag">Core Capabilities</span>
              <h2>Engineered for real-world task execution</h2>
              <p>
                Every interaction in the interface maps directly to validated REST endpoints and
                PostgreSQL constraints.
              </p>
            </div>
          </Reveal>

          <div className="bento-showcase">
            <Reveal direction="up" delayMs={60}>
              <article className="bento-card glass-panel">
                <div className="bento-icon">
                  <KanbanIcon size={20} />
                </div>
                <h3>Three-Stage Kanban Flow</h3>
                <p>
                  Move work cleanly across <strong>To Do</strong>, <strong>In Progress</strong>,
                  and <strong>Completed</strong> with priority tags and target due dates.
                </p>
              </article>
            </Reveal>

            <Reveal direction="up" delayMs={140}>
              <article className="bento-card glass-panel">
                <div className="bento-icon">
                  <ShieldIcon size={20} />
                </div>
                <h3>Strict Ownership &amp; Sessions</h3>
                <p>
                  Passwords are hashed with salted <code>scrypt</code>, sessions live in{" "}
                  <code>HttpOnly</code> cookies, and every query is scoped to your user ID.
                </p>
              </article>
            </Reveal>

            <Reveal direction="up" delayMs={220}>
              <article className="bento-card glass-panel">
                <div className="bento-icon">
                  <DatabaseIcon size={20} />
                </div>
                <h3>Neon PostgreSQL Persistence</h3>
                <p>
                  Versioned SQL migrations, relational foreign keys, and live{" "}
                  <code>/health/ready</code> checks ensure reliable data integrity.
                </p>
              </article>
            </Reveal>
          </div>
        </section>

        <section id="architecture" className="landing-section">
          <Reveal direction="scale">
            <div className="architecture-strip glass-panel">
              <div className="architecture-strip-header">
                <span className="section-tag">Request Lifecycle</span>
                <h2>How every action stays verified end to end</h2>
              </div>
              <div className="flow-steps">
                <div className="flow-step">
                  <span className="flow-num">01</span>
                  <h4>React 19 Client</h4>
                  <p>Optimistic UX with inline Zod-aligned validation feedback.</p>
                </div>
                <div className="flow-step">
                  <span className="flow-num">02</span>
                  <h4>Express + Cookie Guard</h4>
                  <p>SHA-256 session lookup verifies your identity on every call.</p>
                </div>
                <div className="flow-step">
                  <span className="flow-num">03</span>
                  <h4>Parameterized SQL</h4>
                  <p>PostgreSQL enforces status, priority, and user ownership rules.</p>
                </div>
              </div>
            </div>
          </Reveal>
        </section>
      </main>

      <footer className="landing-footer">
        <span>TaskFlow — Stage 4 Web Workspace</span>
        <span>Built with React 19, Express, TypeScript &amp; Neon PostgreSQL</span>
      </footer>
    </div>
  );
}
