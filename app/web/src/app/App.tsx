import { useEffect, useState } from "react";
import { authApi, healthApi } from "../services/apiClient";
import type { HealthReadyResponse, User } from "../types/api";
import { AuthExperience } from "../features/auth/AuthExperience";
import { DashboardWorkspace } from "../features/tasks/DashboardWorkspace";
import { BrandMarkIcon } from "../components/Icons";

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [healthStatus, setHealthStatus] = useState<{
    ok: boolean;
    data: HealthReadyResponse | null;
  } | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function bootstrap() {
      const [meResult, readyResult] = await Promise.allSettled([
        authApi.me(controller.signal),
        healthApi.ready(controller.signal),
      ]);

      if (controller.signal.aborted) {
        return;
      }

      if (meResult.status === "fulfilled") {
        setUser(meResult.value.user);
      } else {
        setUser(null);
      }

      if (readyResult.status === "fulfilled") {
        setHealthStatus(readyResult.value);
      } else {
        setHealthStatus({ ok: false, data: null });
      }

      setCheckingSession(false);
    }

    bootstrap();
    return () => controller.abort();
  }, []);

  async function handleLogout() {
    try {
      await authApi.logout();
    } finally {
      setUser(null);
    }
  }

  if (checkingSession) {
    return (
      <div className="boot-screen" role="status" aria-live="polite">
        <div className="boot-loader glass-panel">
          <span className="brand-icon-wrap brand-icon-wrap--pulse">
            <BrandMarkIcon size={24} />
          </span>
          <p>Loading TaskFlow workspace...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthExperience onAuthenticated={setUser} healthStatus={healthStatus} />;
  }

  return (
    <DashboardWorkspace
      user={user}
      healthStatus={healthStatus}
      onLogout={handleLogout}
    />
  );
}
