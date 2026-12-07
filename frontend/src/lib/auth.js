export const USER_ROLES = ["Admin", "Verifier", "Partner", "MD", "Accounts", "User"];

export const USER_ROLE_OPTIONS = [
  {
    value: "Admin",
    label: "Admin",
    desc: "Full portal access",
    dot: "bg-[var(--fy-600)]",
  },
  {
    value: "Verifier",
    label: "Verifier",
    desc: "Reviews submitted incentives",
    dot: "bg-[#7c3aed] dark:bg-[#c4a7ff]",
  },
  {
    value: "Partner",
    label: "Partner",
    desc: "Deals & incentives",
    dot: "bg-[var(--fy-amber)]",
  },
  {
    value: "MD",
    label: "MD",
    desc: "Executive oversight",
    dot: "bg-[#3b5bdb] dark:bg-[#9db3ff]",
  },
  {
    value: "Accounts",
    label: "Accounts",
    desc: "Confirms and records payout",
    dot: "bg-[#0284c7] dark:bg-[#7dd3fc]",
  },
  {
    value: "User",
    label: "User",
    desc: "Standard portal access",
    dot: "bg-[#475569] dark:bg-[#94a3b8]",
  },
];

export const ROLE_BADGE_CLS = {
  Admin:
    "border-[color-mix(in_srgb,var(--fy-600)_22%,transparent)] bg-[var(--fy-soft)] text-[var(--fy-text)]",
  Partner:
    "border-transparent bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]",
  Verifier:
    "border-transparent bg-[#f3e8ff] text-[#7c3aed] dark:bg-[#2e1852] dark:text-[#c4a7ff]",
  MD: "border-transparent bg-[color-mix(in_srgb,#3b5bdb_12%,transparent)] text-[#3b5bdb] dark:bg-[color-mix(in_srgb,#9db3ff_14%,transparent)] dark:text-[#9db3ff]",
  Accounts:
    "border-transparent bg-[#e0f2fe] text-[#0369a1] dark:bg-[#102d40] dark:text-[#7dd3fc]",
  User:
    "border-transparent bg-[#f1f5f9] text-[#334155] dark:bg-[#1e293b] dark:text-[#cbd5e1]",
};

export const ROLE_DOT_CLS = {
  Admin: "bg-[var(--fy-600)]",
  Verifier: "bg-[#7c3aed] dark:bg-[#c4a7ff]",
  Partner: "bg-[var(--fy-amber)]",
  MD: "bg-[#3b5bdb] dark:bg-[#9db3ff]",
  Accounts: "bg-[#0284c7] dark:bg-[#7dd3fc]",
  User: "bg-[#475569] dark:bg-[#94a3b8]",
};

export const DEFAULT_ADMIN_CREDENTIALS = {
  id: "u-admin-1",
  name: "Noah Castell",
  empCode: "EMP001",
  email: "noah@credflow.app",
  role: "Admin",
  password: "Admin@123",
  tint: "#f4c9b4",
  task: "Admin · EMP001",
  state: "done",
};

const USERS_STORAGE_KEY = "credflow.users.v1";
const SESSION_STORAGE_KEY = "credflow.session.v1";

function slugify(value) {
  return (
    String(value || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "") || "credflow"
  );
}

/** Builds the default seeded Admin account matching the workspace settings. */
export function buildDefaultAdminUser(
  userName = DEFAULT_ADMIN_CREDENTIALS.name,
  workspaceName = "CredFlow"
) {
  const cleanName = userName?.trim() || DEFAULT_ADMIN_CREDENTIALS.name;
  const firstWord = cleanName.split(/\s+/)[0] || "noah";
  const email = `${slugify(firstWord)}@${slugify(workspaceName)}.app`;

  return {
    ...DEFAULT_ADMIN_CREDENTIALS,
    name: cleanName,
    email,
  };
}

function ensureAdminPresent(list, adminUser) {
  const items = Array.isArray(list) ? list.filter((u) => u && typeof u === "object") : [];
  const hasAdmin = items.some(
    (u) =>
      u.id === adminUser.id ||
      u.empCode?.toLowerCase() === adminUser.empCode.toLowerCase() ||
      u.email?.toLowerCase() === adminUser.email.toLowerCase()
  );

  if (!hasAdmin) {
    return [adminUser, ...items];
  }

  return items.map((u) => {
    const isSeedAdmin =
      u.id === adminUser.id ||
      u.empCode?.toLowerCase() === adminUser.empCode.toLowerCase() ||
      u.email?.toLowerCase() === adminUser.email.toLowerCase();

    if (!isSeedAdmin) return u;
    return {
      ...adminUser,
      ...u,
      role: u.role || "Admin",
      password: u.password || adminUser.password,
      empCode: u.empCode || adminUser.empCode,
      email: u.email || adminUser.email,
    };
  });
}

/** Loads persisted workspace users, always guaranteeing the default Admin ID exists. */
export function loadWorkspaceUsers(adminUser = DEFAULT_ADMIN_CREDENTIALS) {
  if (typeof window === "undefined") {
    return [adminUser];
  }

  try {
    const raw = window.localStorage.getItem(USERS_STORAGE_KEY);
    if (!raw) {
      const seeded = [adminUser];
      window.localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw);
    const normalized = ensureAdminPresent(parsed, adminUser);
    return normalized;
  } catch {
    return [adminUser];
  }
}

/** Saves workspace users to localStorage. */
export function saveWorkspaceUsers(users) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
  } catch {
    // Ignore storage access errors in restricted contexts.
  }
}

/** Authenticates a user by Email ID or Emp Code (case-insensitive) and password. */
export function authenticateUser(users, identifier, password) {
  const cleanId = String(identifier || "").trim().toLowerCase();
  const rawPassword = String(password || "");

  if (!cleanId || !rawPassword) {
    return null;
  }

  return (
    users.find((u) => {
      if (!u || typeof u.password !== "string" || !u.password) return false;
      const emailMatch = u.email?.trim().toLowerCase() === cleanId;
      const empMatch = u.empCode?.trim().toLowerCase() === cleanId;
      return (emailMatch || empMatch) && u.password === rawPassword;
    }) || null
  );
}

/** Loads an active session from localStorage ("Remember me") or sessionStorage. */
export function loadAuthSession(users) {
  if (typeof window === "undefined") return null;

  const readFrom = (storage) => {
    try {
      const raw = storage.getItem(SESSION_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed?.userId) return null;
      const user = users.find(
        (u) => u.id === parsed.userId && typeof u.password === "string" && u.password.length > 0
      );
      if (!user) return null;
      return { user, remember: Boolean(parsed.remember) };
    } catch {
      return null;
    }
  };

  return readFrom(window.localStorage) || readFrom(window.sessionStorage);
}

/** Persists the signed-in session across reloads. */
export function saveAuthSession(user, remember = true) {
  if (typeof window === "undefined" || !user?.id) return;
  clearAuthSession();
  const payload = JSON.stringify({ userId: user.id, remember: Boolean(remember) });
  try {
    const target = remember ? window.localStorage : window.sessionStorage;
    target.setItem(SESSION_STORAGE_KEY, payload);
  } catch {
    // Ignore storage access errors in restricted contexts.
  }
}

/** Clears active session data on sign out. */
export function clearAuthSession() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
    window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage access errors in restricted contexts.
  }
}
