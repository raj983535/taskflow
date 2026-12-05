import { useEffect, useState } from "react";
import { authApi } from "../services/apiClient";
import type { User } from "../types/api";
import { AuthExperience } from "../features/auth/AuthExperience";
import { DashboardWorkspace } from "../features/tasks/DashboardWorkspace";
import { BrandMarkIcon } from "../components/Icons";

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    async function bootstrap() {
      try {
        const { user: currentUser } = await authApi.me(controller.signal);
        if (!controller.signal.aborted) {
          setUser(currentUser);
        }
      } catch {
        if (!controller.signal.aborted) {
          setUser(null);
        }
      } finally {
        if (!controller.signal.aborted) {
          setCheckingSession(false);
        }
      }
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
          <p>Loading TaskFlow...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthExperience onAuthenticated={setUser} />;
  }

  return (
    <DashboardWorkspace
      user={user}
      onUserUpdated={setUser}
      onLogout={handleLogout}
    />
  );
}
