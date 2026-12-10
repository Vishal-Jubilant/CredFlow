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
