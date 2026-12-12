import { useCallback, useEffect, useMemo, useState } from "react";
import LoginPage from "@/components/login-page";
import { useTheme } from "@/components/theme-provider";
import FernlyDashboard from "@/components/ui/fernly-project-dashboard";
import {
  clearAccessToken,
  fetchCurrentUser,
  getStoredAccessToken,
  logoutSession,
  setUnauthorizedHandler,
} from "@/lib/api";
import {
  evaluateRouteAccess,
  getDashboardRouteForUser,
  normalizePathname,
} from "@/lib/rbac";
import { clearLegacyDemoStorage } from "@/lib/workflow";
import { detachPushOnLogout, syncExistingPushSubscription } from "@/lib/push";

const settings = {
  accent: "#1d7347",
  workspaceName: "CredFlow",
};

export default function Demo(props = {}) {
  const s = { ...settings, ...props };
  const { resolvedTheme, setTheme } = useTheme();
  const [accent, setAccent] = useState(s.accent);
  const [workspaceName, setWorkspaceName] = useState(s.workspaceName);
  const [activeUser, setActiveUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(() =>
    Boolean(getStoredAccessToken())
  );
  const [pathname, setPathname] = useState(() => {
    if (typeof window === "undefined") return "/login";
    const params = new URLSearchParams(window.location.search);
    if (params.get("view") === "requests") return "/requests";
    return normalizePathname(window.location.pathname);
  });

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

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearAccessToken();
      setActiveUser(null);
      navigate("/login", { replace: true });
    });
    return () => setUnauthorizedHandler(null);
  }, [navigate]);

  useEffect(() => {
    clearLegacyDemoStorage();
    const token = getStoredAccessToken();
    if (!token) {
      return undefined;
    }
    let cancelled = false;
    fetchCurrentUser()
      .then((me) => {
        if (cancelled) return;
        setActiveUser(me);
      })
      .catch(() => {
        if (cancelled) return;
        clearAccessToken();
        setActiveUser(null);
      })
      .finally(() => {
        if (!cancelled) setCheckingSession(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const routeResolution = useMemo(() => {
    if (!activeUser) return null;
    return evaluateRouteAccess(activeUser, pathname);
  }, [activeUser, pathname]);

  const resolvedPathname = routeResolution?.redirectTo ?? pathname;

  useEffect(() => {
    if (typeof window === "undefined" || checkingSession) return;
    if (!activeUser) {
      if (normalizePathname(window.location.pathname) !== "/login") {
        window.history.replaceState({}, "", "/login");
      }
      return;
    }
    if (routeResolution?.redirectTo && normalizePathname(window.location.pathname) !== routeResolution.redirectTo) {
      window.history.replaceState({}, "", routeResolution.redirectTo);
    }
  }, [activeUser, checkingSession, pathname, routeResolution]);

  useEffect(() => {
    if (!activeUser?.id) return;
    syncExistingPushSubscription();
  }, [activeUser?.id]);

  const handleLogin = (user) => {
    const dashboardPath = getDashboardRouteForUser(user);
    setActiveUser(user);
    navigate(dashboardPath, { replace: true });
  };

  const handleLogout = useCallback(() => {
    const token = getStoredAccessToken();
    clearAccessToken();
    setActiveUser(null);
    navigate("/login", { replace: true });
    void detachPushOnLogout({ token }).catch(() => {});
    void logoutSession({ token, clearStorage: false }).catch(() => {});
  }, [navigate]);

  const dark = resolvedTheme === "dark";

  if (checkingSession) {
    return (
      <div className="grid min-h-[100dvh] w-full place-items-center bg-background text-sm text-muted-foreground">
        Connecting to CredFlow...
      </div>
    );
  }

  if (!activeUser) {
    return (
      <div className="min-h-screen w-full bg-background">
        <LoginPage
          workspaceName={workspaceName}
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
        workspaceName={workspaceName}
        userName={activeUser.name}
        theme={dark ? "dark" : "light"}
        currentUser={activeUser}
        pathname={resolvedPathname}
        onNavigate={navigate}
        onCurrentUserUpdate={setActiveUser}
        onSettingsMetaChange={(meta) => {
          if (meta?.workspaceName) setWorkspaceName(meta.workspaceName);
          if (meta?.accent) setAccent(meta.accent);
        }}
        onLogout={handleLogout}
        onThemeChange={setTheme}
      />
    </div>
  );
}
