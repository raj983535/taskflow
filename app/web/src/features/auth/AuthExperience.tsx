import { useState, FormEvent } from "react";
import { authApi, ApiClientError } from "../../services/apiClient";
import type { User } from "../../types/api";
import { Reveal } from "../../components/Reveal";
import {
  BrandMarkIcon,
  CalendarIcon,
  KanbanIcon,
  ShieldIcon,
} from "../../components/Icons";

interface AuthExperienceProps {
  onAuthenticated: (user: User) => void;
}

export function AuthExperience({ onAuthenticated }: AuthExperienceProps) {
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
        setErrorMessage("Unable to reach TaskFlow right now. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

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
          <a href="#features">Features</a>
          <a href="#workflow">How It Works</a>
          <a href="#auth-panel">Sign In</a>
        </nav>

        <a
          href="#auth-panel"
          className="btn-ghost"
          onClick={() => switchMode("register")}
        >
          Get Started
        </a>
      </header>

      <main id="top" className="landing-main">
        <section className="hero-grid">
          <div className="hero-copy">
            <div className="hero-eyebrow hero-enter">
              <span className="eyebrow-dot" />
              <span>Personal Kanban &amp; Focus Workspace</span>
            </div>

            <h1 className="hero-title hero-enter hero-enter--delay-1">
              Ship work with <span className="text-lavender">focused clarity</span>, not clutter.
            </h1>

            <p className="hero-subtitle hero-enter hero-enter--delay-2">
              TaskFlow gives you a calm, dark workspace to plan your day, prioritize what matters,
              and track every task from start to finish.
            </p>

            <div className="hero-preview-bento hero-enter hero-enter--delay-3" aria-hidden="true">
              <div className="preview-stat">
                <span className="preview-stat-label">Visual Board</span>
                <span className="preview-stat-value">To Do · Active · Done</span>
              </div>
              <div className="preview-stat">
                <span className="preview-stat-label">Privacy First</span>
                <span className="preview-stat-value">Your Own Private Space</span>
              </div>
              <div className="preview-stat">
                <span className="preview-stat-label">Always Synced</span>
                <span className="preview-stat-value">Saved Automatically</span>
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
              <h2>{mode === "login" ? "Welcome back" : "Create your workspace"}</h2>
              <p>
                {mode === "login"
                  ? "Sign in to pick up right where you left off."
                  : "Set up your personal account in seconds."}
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
              <span className="section-tag">Why TaskFlow</span>
              <h2>Everything you need to stay on top of your day</h2>
              <p>
                Designed to keep your priorities front and center without distracting menus or
                unnecessary complexity.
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
                  Move tasks effortlessly across <strong>To Do</strong>,{" "}
                  <strong>In Progress</strong>, and <strong>Completed</strong> with one click.
                </p>
              </article>
            </Reveal>

            <Reveal direction="up" delayMs={140}>
              <article className="bento-card glass-panel">
                <div className="bento-icon">
                  <ShieldIcon size={20} />
                </div>
                <h3>Private &amp; Secure by Default</h3>
                <p>
                  Your account and tasks stay strictly private to you, protected by encrypted
                  sessions and personal access control.
                </p>
              </article>
            </Reveal>

            <Reveal direction="up" delayMs={220}>
              <article className="bento-card glass-panel">
                <div className="bento-icon">
                  <CalendarIcon size={20} />
                </div>
                <h3>Priorities &amp; Due Dates</h3>
                <p>
                  Highlight high-priority items in your watchlist, set target dates, and track your
                  completion progress in real time.
                </p>
              </article>
            </Reveal>
          </div>
        </section>

        <section id="workflow" className="landing-section">
          <Reveal direction="scale">
            <div className="architecture-strip glass-panel">
              <div className="architecture-strip-header">
                <span className="section-tag">Simple Workflow</span>
                <h2>From idea to done in three calm steps</h2>
              </div>
              <div className="flow-steps">
                <div className="flow-step">
                  <span className="flow-num">01</span>
                  <h4>Capture Tasks</h4>
                  <p>Add titles, notes, priority levels, and due dates in seconds.</p>
                </div>
                <div className="flow-step">
                  <span className="flow-num">02</span>
                  <h4>Focus on High Priority</h4>
                  <p>Filter by status or search instantly to find what needs attention today.</p>
                </div>
                <div className="flow-step">
                  <span className="flow-num">03</span>
                  <h4>Track Completion</h4>
                  <p>Watch your progress bar climb as tasks move into Completed.</p>
                </div>
              </div>
            </div>
          </Reveal>
        </section>
      </main>

      <footer className="landing-footer">
        <span>TaskFlow — Focus-Driven Task Management</span>
        <span>Plan clearly. Execute calmly.</span>
      </footer>
    </div>
  );
}
