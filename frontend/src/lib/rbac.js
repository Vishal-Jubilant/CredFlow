export const APP_SECTIONS = {
  DASHBOARD: "dashboard",
  INCENTIVE: "incentive",
  REQUEST: "request",
  USERS: "users",
  SETTINGS: "settings",
};

export const ROLE_RBAC_CONFIG = {
  User: {
    role: "User",
    rolePrefix: "user",
    isAdmin: false,
    dashboardPath: "/user/dashboard",
    dashboardTitle: "Incentive Dashboard",
    sections: [APP_SECTIONS.DASHBOARD, APP_SECTIONS.INCENTIVE],
    canCreateIncentive: false,
    canEditIncentive: false,
    canDeleteIncentive: false,
    canManageUsers: false,
    canManageWorkspace: false,
    canReviewRequests: false,
    canSettlePayouts: false,
    canManageSettings: false,
  },
  Partner: {
    role: "Partner",
    rolePrefix: "partner",
    isAdmin: false,
    dashboardPath: "/partner/dashboard",
    dashboardTitle: "Partner Dashboard",
    sections: [APP_SECTIONS.DASHBOARD, APP_SECTIONS.INCENTIVE, APP_SECTIONS.REQUEST],
    canCreateIncentive: false,
    canEditIncentive: false,
    canDeleteIncentive: false,
    canManageUsers: false,
    canManageWorkspace: false,
    canReviewRequests: true,
    canSettlePayouts: false,
    canManageSettings: false,
  },
  MD: {
    role: "MD",
    rolePrefix: "md",
    isAdmin: false,
    dashboardPath: "/md/dashboard",
    dashboardTitle: "Executive Dashboard",
    sections: [APP_SECTIONS.DASHBOARD, APP_SECTIONS.INCENTIVE, APP_SECTIONS.REQUEST],
    canCreateIncentive: false,
    canEditIncentive: false,
    canDeleteIncentive: false,
    canManageUsers: false,
    canManageWorkspace: false,
    canReviewRequests: true,
    canSettlePayouts: false,
    canManageSettings: false,
  },
  Accounts: {
    role: "Accounts",
    rolePrefix: "accounts",
    isAdmin: false,
    dashboardPath: "/accounts/dashboard",
    dashboardTitle: "Payout Dashboard",
    sections: [APP_SECTIONS.DASHBOARD, APP_SECTIONS.INCENTIVE],
    canCreateIncentive: false,
    canEditIncentive: false,
    canDeleteIncentive: false,
    canManageUsers: false,
    canManageWorkspace: false,
    canReviewRequests: false,
    canSettlePayouts: true,
    canManageSettings: false,
  },
  Verifier: {
    role: "Verifier",
    rolePrefix: "verifier",
    isAdmin: false,
    dashboardPath: "/verifier/dashboard",
    dashboardTitle: "Verification Dashboard",
    sections: [APP_SECTIONS.DASHBOARD, APP_SECTIONS.REQUEST],
    canCreateIncentive: false,
    canEditIncentive: false,
    canDeleteIncentive: false,
    canManageUsers: false,
    canManageWorkspace: false,
    canReviewRequests: true,
    canSettlePayouts: false,
    canManageSettings: false,
  },
  Admin: {
    role: "Admin",
    rolePrefix: "admin",
    isAdmin: true,
    dashboardPath: "/admin/dashboard",
    dashboardTitle: "Command Dashboard",
    sections: [
      APP_SECTIONS.DASHBOARD,
      APP_SECTIONS.INCENTIVE,
      APP_SECTIONS.REQUEST,
      APP_SECTIONS.USERS,
      APP_SECTIONS.SETTINGS,
    ],
    canCreateIncentive: true,
    canEditIncentive: true,
    canDeleteIncentive: true,
    canManageUsers: true,
    canManageWorkspace: true,
    canReviewRequests: false,
    canSettlePayouts: false,
    canManageSettings: true,
  },
};

export const ROUTE_SECTION_META = {
  [APP_SECTIONS.DASHBOARD]: {
    id: APP_SECTIONS.DASHBOARD,
    label: "Dashboard",
    path: "/dashboard",
  },
  [APP_SECTIONS.INCENTIVE]: {
    id: APP_SECTIONS.INCENTIVE,
    label: "Incentive",
    path: "/incentive",
    allowedRoles: ["User", "Partner", "MD", "Accounts", "Admin"],
  },
  [APP_SECTIONS.REQUEST]: {
    id: APP_SECTIONS.REQUEST,
    label: "My Requests",
    path: "/my-requests",
    allowedRoles: ["Partner", "MD", "Verifier", "Admin"],
  },
  [APP_SECTIONS.USERS]: {
    id: APP_SECTIONS.USERS,
    label: "Users",
    path: "/users",
    allowedRoles: ["Admin"],
  },
  [APP_SECTIONS.SETTINGS]: {
    id: APP_SECTIONS.SETTINGS,
    label: "Settings",
    path: "/settings",
    allowedRoles: ["Admin"],
  },
};

const DASHBOARD_OWNER_BY_PREFIX = Object.values(ROLE_RBAC_CONFIG).reduce((acc, cfg) => {
  acc[cfg.rolePrefix] = cfg.role;
  return acc;
}, {});

const DASHBOARD_OWNER_BY_PATH = Object.values(ROLE_RBAC_CONFIG).reduce((acc, cfg) => {
  acc[cfg.dashboardPath] = cfg.role;
  return acc;
}, {});

function toRouteToken(value) {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function resolveUser(userOrRole) {
  if (!userOrRole) return null;
  if (typeof userOrRole === "string") {
    return { role: userOrRole, name: "", empCode: "", id: "" };
  }
  return userOrRole;
}

/** Builds a deterministic, collision-safe route slug for an individual logged-in user. */
export function getUserDashboardSlug(userOrRole) {
  const user = resolveUser(userOrRole);
  if (!user) return "member";
  const nameSlug = toRouteToken(user.name);
  const empSlug = toRouteToken(user.empCode);
  const idSlug = toRouteToken(user.id);
  if (nameSlug && empSlug) return `${nameSlug}-${empSlug}`;
  if (empSlug) return empSlug;
  if (nameSlug && idSlug) return `${nameSlug}-${idSlug}`;
  return idSlug || nameSlug || "member";
}

/** Returns RBAC permissions metadata for a role (falling back to least-privilege User). */
export function getRolePermissions(role) {
  return ROLE_RBAC_CONFIG[role] ?? ROLE_RBAC_CONFIG.User;
}

/** Returns the legacy role-level dashboard path fallback. */
export function getDashboardRouteForRole(role) {
  return getRolePermissions(role).dashboardPath;
}

/** Returns the separate canonical personal dashboard route for a specific logged-in user. */
export function getDashboardRouteForUser(userOrRole) {
  const user = resolveUser(userOrRole);
  if (!user) return "/login";
  const perms = getRolePermissions(user.role);
  const userSlug = getUserDashboardSlug(user);
  if (!user.name && !user.empCode && !user.id) {
    return perms.dashboardPath;
  }
  return `/${perms.rolePrefix}/${userSlug}/dashboard`;
}

/** Checks whether the role has access to a given navigation section ID. */
export function canAccessSection(role, sectionId) {
  return getRolePermissions(role).sections.includes(sectionId);
}

/** Filters sidebar / tab navigation items strictly to what the role can access. */
export function getRoleNavGroups(navGroups, role) {
  const allowed = new Set(getRolePermissions(role).sections);
  return navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => allowed.has(item.id)),
    }))
    .filter((group) => group.items.length > 0);
}

/** Resolves the canonical URL path for a section ID and individual user. */
export function getPathForSection(sectionId, userOrRole) {
  if (sectionId === APP_SECTIONS.DASHBOARD) {
    return getDashboardRouteForUser(userOrRole);
  }
  return ROUTE_SECTION_META[sectionId]?.path ?? getDashboardRouteForUser(userOrRole);
}

/** Normalizes any URL pathname by stripping duplicate or trailing slashes. */
export function normalizePathname(pathname) {
  const raw = String(pathname || "/").split("?")[0].split("#")[0].trim();
  const collapsed = raw.replace(/\/{2,}/g, "/");
  if (collapsed.length > 1 && collapsed.endsWith("/")) {
    return collapsed.slice(0, -1);
  }
  return collapsed || "/";
}

/** Parses an application pathname into route descriptor metadata. */
export function parseAppRoute(pathname) {
  const clean = normalizePathname(pathname);
  const lower = clean.toLowerCase();

  if (lower === "/login") {
    return { kind: "login", path: "/login", isPublic: true };
  }
  if (lower === "/" || lower === "/dashboard") {
    return {
      kind: "dashboard-alias",
      section: APP_SECTIONS.DASHBOARD,
      path: clean,
    };
  }
  const userDashMatch = lower.match(/^\/(user|partner|md|accounts|verifier|admin)\/([a-z0-9-]+)\/dashboard$/);
  if (userDashMatch) {
    const [, rolePrefix, userSlug] = userDashMatch;
    const ownerRole = DASHBOARD_OWNER_BY_PREFIX[rolePrefix];
    return {
      kind: "user-dashboard",
      section: APP_SECTIONS.DASHBOARD,
      ownerRole,
      userSlug,
      allowedRoles: [ownerRole],
      label: ROLE_RBAC_CONFIG[ownerRole].dashboardTitle,
      path: clean,
    };
  }
  if (DASHBOARD_OWNER_BY_PATH[lower]) {
    const ownerRole = DASHBOARD_OWNER_BY_PATH[lower];
    return {
      kind: "dashboard",
      section: APP_SECTIONS.DASHBOARD,
      ownerRole,
      allowedRoles: [ownerRole],
      label: ROLE_RBAC_CONFIG[ownerRole].dashboardTitle,
      path: ROLE_RBAC_CONFIG[ownerRole].dashboardPath,
    };
  }
  if (lower === "/incentive" || lower === "/incentives") {
    const meta = ROUTE_SECTION_META[APP_SECTIONS.INCENTIVE];
    return { kind: "section", ...meta, section: APP_SECTIONS.INCENTIVE };
  }
  if (
    lower === "/my-requests" ||
    lower === "/my-request" ||
    lower === "/request" ||
    lower === "/requests"
  ) {
    const meta = ROUTE_SECTION_META[APP_SECTIONS.REQUEST];
    return { kind: "section", ...meta, section: APP_SECTIONS.REQUEST };
  }
  if (lower === "/users" || lower === "/user-management") {
    const meta = ROUTE_SECTION_META[APP_SECTIONS.USERS];
    return { kind: "section", ...meta, section: APP_SECTIONS.USERS };
  }
  if (lower === "/settings" || lower === "/admin/settings") {
    const meta = ROUTE_SECTION_META[APP_SECTIONS.SETTINGS];
    return { kind: "section", ...meta, section: APP_SECTIONS.SETTINGS };
  }
  return { kind: "not-found", path: clean };
}

/** Validates whether an individual signed-in user is authorized for the given route pathname. */
export function evaluateRouteAccess(userOrRole, pathname) {
  const user = resolveUser(userOrRole);
  const role = user?.role;
  const parsed = parseAppRoute(pathname);
  if (!role) {
    return { allowed: false, reason: "unauthenticated", route: parsed };
  }
  const personalDashboardPath = getDashboardRouteForUser(user);
  const expectedSlug = getUserDashboardSlug(user);

  if (parsed.kind === "login" || parsed.kind === "dashboard-alias") {
    return {
      allowed: true,
      redirectTo: personalDashboardPath,
      route: parsed,
    };
  }
  if (parsed.kind === "dashboard") {
    if (parsed.ownerRole === role) {
      return {
        allowed: true,
        redirectTo: personalDashboardPath !== parsed.path ? personalDashboardPath : undefined,
        route: parsed,
      };
    }
    return {
      allowed: false,
      reason: "wrong-role-dashboard",
      route: parsed,
      fallbackPath: personalDashboardPath,
    };
  }
  if (parsed.kind === "user-dashboard") {
    if (parsed.ownerRole !== role) {
      return {
        allowed: false,
        reason: "wrong-role-dashboard",
        route: parsed,
        fallbackPath: personalDashboardPath,
      };
    }
    if (parsed.userSlug !== expectedSlug) {
      return {
        allowed: false,
        reason: "wrong-user-dashboard",
        route: parsed,
        fallbackPath: personalDashboardPath,
      };
    }
    return { allowed: true, route: parsed };
  }
  if (parsed.kind === "section") {
    if (canAccessSection(role, parsed.section)) {
      return { allowed: true, route: parsed };
    }
    return {
      allowed: false,
      reason: "forbidden-section",
      route: parsed,
      fallbackPath: personalDashboardPath,
    };
  }
  return {
    allowed: false,
    reason: "not-found",
    route: parsed,
    fallbackPath: personalDashboardPath,
  };
}
