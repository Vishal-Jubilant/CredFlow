import { useCallback, useEffect, useMemo, useState } from "react";
import LoginPage from "@/components/login-page";
import { useTheme } from "@/components/theme-provider";
import FernlyDashboard from "@/components/ui/fernly-project-dashboard";
import {
  buildDefaultAdminUser,
  clearAuthSession,
  loadAuthSession,
  loadWorkspaceUsers,
  saveAuthSession,
  saveWorkspaceUsers,
} from "@/lib/auth";
import {
  evaluateRouteAccess,
  getDashboardRouteForUser,
  normalizePathname,
} from "@/lib/rbac";

const settings = {
  accent: "#1d7347",
  workspaceName: "CredFlow",
  userName: "Noah Castell",
};

export default function Demo(props = {}) {
  const s = { ...settings, ...props };
  const { resolvedTheme, setTheme } = useTheme();
  const [accent, setAccent] = useState(s.accent);
  const adminAccount = useMemo(
    () => buildDefaultAdminUser(s.userName, s.workspaceName),
    [s.userName, s.workspaceName]
  );

  const [users, setUsers] = useState(() => loadWorkspaceUsers(adminAccount));
  const [session, setSession] = useState(() => loadAuthSession(users));
  const [pathname, setPathname] = useState(() =>
    typeof window !== "undefined" ? normalizePathname(window.location.pathname) : "/login"
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onPopState = () => {
      setPathname(normalizePathname(window.location.pathname));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = useCallback((nextPath, { replace = false } = {}) => {
    const target = normalizePathname(nextPath);
    if (typeof window !== "undefined" && normalizePathname(window.location.pathname) !== target) {
      window.history[replace ? "replaceState" : "pushState"]({}, "", target);
    }
    setPathname(target);
  }, []);

  const handleUsersChange = (updater) => {
    setUsers((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      saveWorkspaceUsers(next);
      return next;
    });
  };

  const activeUser = useMemo(() => {
    if (!session?.user) return null;
    return users.find((u) => u.id === session.user.id) ?? session.user;
  }, [session, users]);

  const routeResolution = useMemo(() => {
    if (!activeUser) return null;
    return evaluateRouteAccess(activeUser, pathname);
  }, [activeUser, pathname]);

  const resolvedPathname = routeResolution?.redirectTo ?? pathname;

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!activeUser) {
      if (normalizePathname(window.location.pathname) !== "/login") {
        window.history.replaceState({}, "", "/login");
      }
      return;
    }
    if (routeResolution?.redirectTo && normalizePathname(window.location.pathname) !== routeResolution.redirectTo) {
      window.history.replaceState({}, "", routeResolution.redirectTo);
    }
  }, [activeUser, pathname, routeResolution]);

  const handleLogin = (user, remember) => {
    const dashboardPath = getDashboardRouteForUser(user);
    saveAuthSession(user, remember);
    setSession({ user, remember });
    navigate(dashboardPath, { replace: true });
  };

  const handleLogout = () => {
    clearAuthSession();
    setSession(null);
    navigate("/login", { replace: true });
  };

  const dark = resolvedTheme === "dark";

  if (!activeUser) {
    return (
      <div className="min-h-screen w-full bg-background">
        <LoginPage
          users={users}
          adminAccount={adminAccount}
          workspaceName={s.workspaceName}
          accent={accent}
          theme={dark ? "dark" : "light"}
          onToggleTheme={() => setTheme(dark ? "light" : "dark")}
          onLogin={handleLogin}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-background">
      <FernlyDashboard
        key={activeUser.id}
        accent={accent}
        workspaceName={s.workspaceName}
        userName={activeUser.name}
        theme={dark ? "dark" : "light"}
        currentUser={activeUser}
        users={users}
        pathname={resolvedPathname}
        onNavigate={navigate}
        onUsersChange={handleUsersChange}
        onLogout={handleLogout}
        onThemeChange={setTheme}
        onAccentChange={setAccent}
      />
    </div>
  );
}
