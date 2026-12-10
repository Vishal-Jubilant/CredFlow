const LEGACY_DEMO_STORAGE_KEYS = [
  "credflow.incentives.v1",
  "credflow.notifications.v1",
  "credflow.admin-settings.v1",
  "credflow.admin-requests-cleanup.v1",
  "credflow.users.v1",
  "credflow.session.v1",
];

/** Removes any stale legacy browser storage from before PostgreSQL backend integration. */
export function clearLegacyDemoStorage() {
  if (typeof window === "undefined") return;
  for (const storage of [window.localStorage, window.sessionStorage]) {
    try {
      for (const key of LEGACY_DEMO_STORAGE_KEYS) {
        storage.removeItem(key);
      }
    } catch {
      // Ignore storage access errors in restricted contexts.
    }
  }
}

export const DAILY_INT_TYPE = "Daily Int";

export const COMPANY_CODES = ["JC", "SCS", "AS", "ACE", "ASE", "SCE", "SN", "RE"];

export const INCENTIVE_TYPES = [
  { label: "Fresh - Own", rate: 0.05, dot: "bg-sky-400" },
  { label: "Fresh - Partner", rate: 0.025, dot: "bg-sky-500" },
  { label: "Ardent", rate: 0.06, dot: "bg-purple-400" },
  { label: "Renewal", rate: 0.02, dot: "bg-amber-500" },
  { label: DAILY_INT_TYPE, rate: 2.5, dot: "bg-emerald-500" },
];

const INCENTIVE_TYPE_BADGE_BY_LABEL = {
  "Fresh - Own":
    "bg-sky-500/12 text-sky-700 ring-1 ring-inset ring-sky-500/25 dark:bg-sky-500/20 dark:text-sky-300 dark:ring-sky-400/30",
  "Fresh - Partner":
    "bg-indigo-500/12 text-indigo-700 ring-1 ring-inset ring-indigo-500/25 dark:bg-indigo-500/20 dark:text-indigo-300 dark:ring-indigo-400/30",
  Ardent:
    "bg-purple-500/12 text-purple-700 ring-1 ring-inset ring-purple-500/25 dark:bg-purple-500/20 dark:text-purple-300 dark:ring-purple-400/30",
  Renewal:
    "bg-amber-500/12 text-amber-700 ring-1 ring-inset ring-amber-500/25 dark:bg-amber-500/20 dark:text-amber-300 dark:ring-amber-400/30",
  [DAILY_INT_TYPE]:
    "bg-teal-500/12 text-teal-700 ring-1 ring-inset ring-teal-500/25 dark:bg-teal-500/20 dark:text-teal-300 dark:ring-teal-400/30",
};

/** Returns color-coded badge classes for a given incentive type. */
export function getIncentiveTypeBadgeClass(incentiveType) {
  return (
    INCENTIVE_TYPE_BADGE_BY_LABEL[incentiveType] ??
    "bg-muted text-foreground/85"
  );
}

export const DEFAULT_RATE_PCT_BY_TYPE = Object.fromEntries(
  INCENTIVE_TYPES.map((t) => [t.label, t.rate])
);

export function getDefaultRatePctForType(incentiveType) {
  return DEFAULT_RATE_PCT_BY_TYPE[incentiveType] ?? 0.05;
}

/**
 * Formats an incentive percentage keeping at least 2 decimal places without
 * rounding 3-decimal rates (such as 0.025%) to 2 places.
 */
export function formatRatePctValue(ratePct) {
  const num = Number(ratePct);
  if (!Number.isFinite(num)) return "0.00";
  const rounded = Math.round(num * 10000) / 10000;
  const str = String(rounded);
  const dotIdx = str.indexOf(".");
  if (dotIdx === -1) return rounded.toFixed(2);
  return str.length - dotIdx - 1 < 2 ? rounded.toFixed(2) : str;
}

export function formatNumericDate(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return "";
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${day}-${month}-${date.getFullYear()}`;
}

export const VERIFIER_DISPATCH_MODES = {
  IMMEDIATELY: "immediately",
  AFTER_20_DAYS: "20_days",
  MONTHWISE: "monthwise",
};

export const VERIFIER_DISPATCH_OPTIONS = [
  {
    value: VERIFIER_DISPATCH_MODES.IMMEDIATELY,
    label: "Immediately",
    desc: "Send to Verifier immediately when Save is clicked.",
  },
  {
    value: VERIFIER_DISPATCH_MODES.MONTHWISE,
    label: "Monthwise",
    desc: "Send only the previous month's incentives to the Verifier on the selected day each month.",
  },
];

const VALID_DISPATCH_MODES = new Set(Object.values(VERIFIER_DISPATCH_MODES));

export const DEFAULT_ADMIN_SETTINGS = {
  verifierDispatchMode: VERIFIER_DISPATCH_MODES.IMMEDIATELY,
  verifierDispatchDay: 1,
  verifierDispatchDate: "",
};

function parseDispatchBaseDate(baseDateInput) {
  if (baseDateInput instanceof Date) {
    return Number.isNaN(baseDateInput.getTime()) ? new Date() : baseDateInput;
  }
  const raw = String(baseDateInput || "").trim();
  const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (ymd) {
    return new Date(Date.UTC(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]), 0, 0, 0, 0));
  }
  const dmy = /^(\d{2})-(\d{2})-(\d{4})$/.exec(raw);
  if (dmy) {
    return new Date(Date.UTC(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]), 0, 0, 0, 0));
  }
  if (raw) {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0));
}

/**
 * Computes the scheduled Verifier release ISO timestamp from the Disbursed Date and dispatch mode.
 * Returns null when requests should be sent immediately.
 */
export function computeVerifierReleaseAt(mode, baseDateInput, dispatchDay = 1) {
  if (!mode || mode === VERIFIER_DISPATCH_MODES.IMMEDIATELY) {
    return null;
  }
  const safeBase = parseDispatchBaseDate(baseDateInput);

  if (mode === VERIFIER_DISPATCH_MODES.AFTER_20_DAYS) {
    return new Date(
      Date.UTC(
        safeBase.getUTCFullYear(),
        safeBase.getUTCMonth(),
        safeBase.getUTCDate() + 20,
        0,
        0,
        0,
        0
      )
    ).toISOString();
  }

  if (mode === VERIFIER_DISPATCH_MODES.MONTHWISE) {
    const day =
      Number.isInteger(dispatchDay) && dispatchDay >= 1 && dispatchDay <= 31
        ? dispatchDay
        : DEFAULT_ADMIN_SETTINGS.verifierDispatchDay;
    const year = safeBase.getUTCFullYear();
    const month = safeBase.getUTCMonth() + 1;
    const lastDayOfMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return new Date(
      Date.UTC(year, month, Math.min(day, lastDayOfMonth), 0, 0, 0, 0)
    ).toISOString();
  }

  return null;
}

/** Formats a scheduled release timestamp as DD-MM-YYYY. */
export function formatScheduledReleaseDate(isoDate) {
  if (!isoDate) return "";
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "";
  return formatNumericDate(d);
}

/**
 * Returns the Daily Int commission tier (%) from daily interest price:
 * below 300 -> 0%, 300-399 -> 2.5%, 400-499 -> 5%, 500+ -> 7.5%.
 */
export function getDailyIntTierRate(dailyInterest) {
  const amt = Number(dailyInterest || 0);
  if (!Number.isFinite(amt) || amt < 300) return 0;
  if (amt >= 500) return 7.5;
  if (amt >= 400) return 5;
  return 2.5;
}

/**
 * Computes total Daily Int incentive reward for one share allocation.
 */
export function computeDailyIntShareReward(dailyInterest, noOfDays) {
  const amt = Number(dailyInterest || 0);
  const days = Number(noOfDays || 0);
  const tierRate = getDailyIntTierRate(amt);
  if (tierRate <= 0 || days <= 0) return 0;
  return Math.round(amt * days * (tierRate / 100) * 100) / 100;
}

export const APPROVAL_STAGES = {
  VERIFIER_SCHEDULED: "verifier_scheduled",
  VERIFIER_PENDING: "verifier_pending",
  VERIFIER_DECLINED: "verifier_declined",
  PARTNER_PENDING: "partner_pending",
  PARTNER_DECLINED: "partner_declined",
  MD_PENDING: "md_pending",
  MD_APPROVED: "md_approved",
  MD_DECLINED: "md_declined",
  ACCOUNTS_PENDING: "accounts_pending",
  ACCOUNTS_DECLINED: "accounts_declined",
  ACCOUNTS_PAID: "accounts_paid",
};

/**
 * Returns true when Verifier modified company allocations on the request.
 */
export function isEditedByVerifier(record) {
  return Boolean(record?.approval?.verifierEdit);
}

/**
 * Formats the Verifier edit indicator badge including date and time when present.
 */
export function formatVerifierEditBadge(record) {
  const editedAt = record?.approval?.verifierEdit?.at;
  if (!editedAt) return "Edited by Verifier";
  const formatted = formatApprovalDateTime(editedAt);
  if (!formatted) return "Edited by Verifier";
  return `Edited by Verifier on ${formatted.replace(" · ", " at ")}`;
}

/**
 * Formats an ISO timestamp into a compact relative time label (e.g. "Just now", "5m", "2h").
 */
export function formatRelativeTime(isoDate) {
  if (!isoDate) return "Just now";
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return "Just now";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

/**
 * Normalizes an incentive record so missing approval metadata carries valid defaults.
 */
export function normalizeIncentiveRecord(item) {
  if (!item || typeof item !== "object") return item;
  if (item.approval && typeof item.approval === "object" && item.approval.stage) {
    if (item.approval.flowVersion !== 2) {
      return {
        ...item,
        approval: {
          ...item.approval,
          stage:
            item.approval.stage === APPROVAL_STAGES.PARTNER_PENDING
              ? APPROVAL_STAGES.VERIFIER_PENDING
              : item.approval.stage,
          flowVersion: 2,
        },
      };
    }
    return item;
  }

  const ts = item.disbursedDate ? `${item.disbursedDate}T10:00:00.000Z` : new Date().toISOString();
  const isPaid = item.state === "paid";

  return {
    ...item,
    approval: {
      flowVersion: 2,
      stage: isPaid ? APPROVAL_STAGES.MD_APPROVED : APPROVAL_STAGES.VERIFIER_PENDING,
      createdBy: { id: null, name: "Admin", empCode: "" },
      createdAt: ts,
      partnerTarget: { id: null, name: item.partner || "", empCode: "" },
      verifierAction: isPaid
        ? {
            decision: "approved",
            by: { id: null, name: "Verifier", empCode: "" },
            at: ts,
            note: "",
          }
        : null,
      partnerAction: isPaid
        ? {
            decision: "approved",
            by: { id: null, name: item.partner || "Partner", empCode: "" },
            at: ts,
            note: "",
          }
        : null,
      mdAction: isPaid
        ? {
            decision: "approved",
            by: { id: null, name: "Managing Director", empCode: "" },
            at: ts,
            note: "",
          }
        : null,
    },
  };
}

function isIncomingRequestNotification(note) {
  if (!note || typeof note !== "object") return false;
  if (note.view !== "request") return false;
  if (
    note.verb === "declined" ||
    note.verb === "recorded payout for" ||
    note.verb?.includes("declined")
  ) {
    return false;
  }
  return true;
}

/**
 * Checks whether a Partner user matches the selected partner on an incentive record.
 */
export function isPartnerMatch(record, user) {
  if (!record || !user || user.role !== "Partner") return false;
  const targetId = record.approval?.partnerTarget?.id;
  if (targetId) {
    return Boolean(user.id && targetId === user.id);
  }
  const targetEmpCode = String(record.approval?.partnerTarget?.empCode || "").trim().toLowerCase();
  const userEmpCode = String(user.empCode || "").trim().toLowerCase();
  if (targetEmpCode && userEmpCode) {
    return targetEmpCode === userEmpCode;
  }
  const recordPartner = String(record.partner || "").trim().toLowerCase();
  const userName = String(user.name || "").trim().toLowerCase();
  return Boolean(recordPartner && userName && recordPartner === userName);
}

/**
 * Checks whether a user matches the incentive record's Recipient field.
 */
export function isRecipientMatch(record, user) {
  if (!record || !user) return false;
  const targetId = record.approval?.recipientTarget?.id;
  if (targetId) {
    return Boolean(user.id && targetId === user.id);
  }
  const targetEmpCode = String(record.approval?.recipientTarget?.empCode || "").trim().toLowerCase();
  const userEmpCode = String(user.empCode || "").trim().toLowerCase();
  if (targetEmpCode && userEmpCode) {
    return targetEmpCode === userEmpCode;
  }
  const recipientName = String(record.recipient || "").trim().toLowerCase();
  const userName = String(user.name || "").trim().toLowerCase();
  return Boolean(recipientName && userName && recipientName === userName);
}

/**
 * Checks whether the signed-in Admin created a given incentive record.
 */
export function isCreatedByUser(record, user) {
  const creator = record?.approval?.createdBy;
  if (!creator || !user) return false;
  if (creator.id) {
    return Boolean(user.id && creator.id === user.id);
  }
  const creatorEmp = String(creator.empCode || "").trim().toLowerCase();
  const userEmp = String(user.empCode || "").trim().toLowerCase();
  if (creatorEmp && userEmp) {
    return creatorEmp === userEmp;
  }
  const creatorName = String(creator.name || "").trim().toLowerCase();
  const userName = String(user.name || "").trim().toLowerCase();
  return Boolean(creatorName && userName && creatorName === userName);
}

/**
 * Checks whether a notification should be shown to the given signed-in user.
 */
export function isNotificationForUser(note, user, incentives = null) {
  if (!isIncomingRequestNotification(note) || !user) return false;
  if (note.targetRole && note.targetRole !== user.role) return false;
  if (Array.isArray(incentives) && note.incentiveId) {
    const targetRecord = incentives.find((item) => item?.id === note.incentiveId);
    if (!targetRecord) return false;
    return canUserActOnIncentive(targetRecord, user);
  }
  if (note.targetRole === "Partner") {
    if (note.targetUserId && user.id && note.targetUserId === user.id) return true;
    const targetName = String(note.targetName || "").trim().toLowerCase();
    const userName = String(user.name || "").trim().toLowerCase();
    return Boolean(targetName && userName && targetName === userName);
  }
  return note.targetRole === "Verifier" || note.targetRole === "MD" || note.targetRole === "Accounts";
}

export function isNotificationUnreadForUser(note, user, incentives = null) {
  if (!isNotificationForUser(note, user, incentives)) return false;
  const readBy = Array.isArray(note.readBy) ? note.readBy : [];
  return !readBy.includes(user.id);
}

/**
 * Checks whether the signed-in user can currently approve or decline this incentive record.
 */
export function canUserActOnIncentive(record, user) {
  if (!record || !user) return false;
  const stage = record.approval?.stage;
  const pendingStageByRole = {
    Verifier: APPROVAL_STAGES.VERIFIER_PENDING,
    Partner: APPROVAL_STAGES.PARTNER_PENDING,
    MD: APPROVAL_STAGES.MD_PENDING,
    Accounts: APPROVAL_STAGES.ACCOUNTS_PENDING,
  };
  if (!user.role || !pendingStageByRole[user.role] || pendingStageByRole[user.role] !== stage) {
    return false;
  }
  return user.role !== "Partner" || isPartnerMatch(record, user);
}

/**
 * Returns an approval action only when it was taken by the signed-in user.
 */
export function getIncentiveActionForUser(record, user) {
  const actionKeyByRole = {
    Verifier: "verifierAction",
    Partner: "partnerAction",
    MD: "mdAction",
    Accounts: "accountsAction",
  };
  const action = record?.approval?.[actionKeyByRole[user?.role]];
  if (!action?.decision || !action.by) return null;

  if (action.by.id) {
    return user?.id && action.by.id === user.id ? action : null;
  }
  const actionName = action.by.name?.trim().toLowerCase();
  const userName = user?.name?.trim().toLowerCase();
  return actionName && userName && actionName === userName ? action : null;
}

const ACCOUNTS_INCENTIVE_STAGES = new Set([
  APPROVAL_STAGES.ACCOUNTS_PENDING,
  APPROVAL_STAGES.ACCOUNTS_DECLINED,
  APPROVAL_STAGES.ACCOUNTS_PAID,
  APPROVAL_STAGES.MD_APPROVED,
]);

const MD_VISIBLE_STAGES = new Set([
  APPROVAL_STAGES.MD_PENDING,
  APPROVAL_STAGES.MD_DECLINED,
  ...ACCOUNTS_INCENTIVE_STAGES,
]);

const PARTNER_VISIBLE_STAGES = new Set([
  APPROVAL_STAGES.PARTNER_PENDING,
  APPROVAL_STAGES.PARTNER_DECLINED,
  ...MD_VISIBLE_STAGES,
]);

/**
 * Returns the requests visible in My Requests for the signed-in user's role.
 */
export function getRequestsForUser(incentives, user) {
  if (!Array.isArray(incentives) || !user) return [];

  if (user.role === "Partner") {
    return incentives.filter(
      (item) => PARTNER_VISIBLE_STAGES.has(item.approval?.stage) && isPartnerMatch(item, user)
    );
  }

  if (user.role === "Verifier") {
    return incentives.filter(
      (item) =>
        item.approval?.flowVersion === 2 &&
        item.approval?.stage !== APPROVAL_STAGES.VERIFIER_SCHEDULED
    );
  }

  if (user.role === "MD") {
    return incentives.filter((item) => MD_VISIBLE_STAGES.has(item.approval?.stage));
  }

  if (user.role === "Accounts") {
    return incentives.filter((item) => ACCOUNTS_INCENTIVE_STAGES.has(item.approval?.stage));
  }

  if (user.role === "User") {
    return incentives.filter(
      (item) =>
        Boolean(item.approval) &&
        item.approval?.stage !== APPROVAL_STAGES.VERIFIER_SCHEDULED &&
        isRecipientMatch(item, user)
    );
  }

  if (user.role === "Admin") {
    return [];
  }

  return incentives.filter((item) => Boolean(item.approval));
}

/**
 * Returns the incentive records visible in the Incentive table for the signed-in user's role.
 * Admin sees all records; Verifier/Partner/MD/Accounts only see records once prior approval stages pass;
 * Recipients only see released records assigned to them.
 */
export function getIncentivesForUser(incentives, user) {
  if (!Array.isArray(incentives) || !user) return [];
  const role = user.role;

  if (role === "Admin") {
    return incentives;
  }

  const releasedIncentives = incentives.filter(
    (item) => item?.approval?.stage !== APPROVAL_STAGES.VERIFIER_SCHEDULED
  );

  if (role === "MD") {
    return releasedIncentives.filter((item) => MD_VISIBLE_STAGES.has(item.approval?.stage));
  }
  if (role === "Partner") {
    return releasedIncentives.filter(
      (item) => PARTNER_VISIBLE_STAGES.has(item.approval?.stage) && isPartnerMatch(item, user)
    );
  }
  if (role === "Accounts") {
    return releasedIncentives.filter(
      (item) =>
        ACCOUNTS_INCENTIVE_STAGES.has(item.approval?.stage) ||
        isRecipientMatch(item, user)
    );
  }
  return releasedIncentives.filter((item) => isRecipientMatch(item, user));
}

/**
 * Counts how many pending approval requests are currently waiting on the signed-in user.
 */
export function countPendingActionsForUser(incentives, user) {
  if (!Array.isArray(incentives) || !user) return 0;
  return incentives.filter((item) => canUserActOnIncentive(item, user)).length;
}

const fmtApprovalTime = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
});

/**
 * Formats an ISO date string for approval step timestamps.
 */
export function formatApprovalDateTime(isoDate) {
  if (!isoDate) return "";
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "";
  return `${formatNumericDate(d)} · ${fmtApprovalTime.format(d)}`;
}

/**
 * Returns stage-aware labels for an incentive record across status tabs and badges.
 */
export function getStageMeta(record) {
  const normalized = normalizeIncentiveRecord(record);
  const stage = normalized?.approval?.stage;

  if (stage === APPROVAL_STAGES.VERIFIER_SCHEDULED) {
    const scheduledLabel = formatScheduledReleaseDate(normalized?.approval?.scheduledFor);
    return {
      stage,
      label: scheduledLabel ? `Scheduled for ${scheduledLabel}` : "Scheduled · Send Manually",
      shortLabel: "Scheduled",
      eyebrow: scheduledLabel
        ? `Scheduled · Sends to Verifier on ${scheduledLabel}`
        : "Scheduled · Hold & Send Manually to Verifier",
      state: "scheduled",
    };
  }
  if (stage === APPROVAL_STAGES.VERIFIER_PENDING) {
    return {
      stage,
      label: "Pending with Verifier",
      shortLabel: "Pending",
      eyebrow: "Awaiting Verification",
      state: "pending",
    };
  }
  if (stage === APPROVAL_STAGES.VERIFIER_DECLINED) {
    return {
      stage,
      label: "Declined by Verifier",
      shortLabel: "Declined",
      eyebrow: "Declined by Verifier",
      state: "declined",
    };
  }
  if (stage === APPROVAL_STAGES.PARTNER_PENDING) {
    return {
      stage,
      label: "Pending with Partner",
      shortLabel: "Pending",
      eyebrow: "Awaiting Partner Approval",
      state: "pending",
    };
  }
  if (stage === APPROVAL_STAGES.PARTNER_DECLINED) {
    return {
      stage,
      label: "Declined by Partner",
      shortLabel: "Declined",
      eyebrow: "Declined by Partner",
      state: "declined",
    };
  }
  if (stage === APPROVAL_STAGES.MD_PENDING) {
    return {
      stage,
      label: "Pending with MD",
      shortLabel: "Eligible",
      eyebrow: "Partner Approved · Awaiting MD",
      state: "eligible",
    };
  }
  if (stage === APPROVAL_STAGES.MD_DECLINED) {
    return {
      stage,
      label: "Declined by MD",
      shortLabel: "Declined",
      eyebrow: "Declined by MD",
      state: "declined",
    };
  }
  if (stage === APPROVAL_STAGES.ACCOUNTS_PENDING) {
    return {
      stage,
      label: "Pending with Accounts",
      shortLabel: "Eligible",
      eyebrow: "MD Approved · Awaiting Accounts",
      state: "eligible",
    };
  }
  if (stage === APPROVAL_STAGES.ACCOUNTS_DECLINED) {
    return {
      stage,
      label: "Declined by Accounts",
      shortLabel: "Declined",
      eyebrow: "Payout Declined by Accounts",
      state: "declined",
    };
  }
  if (stage === APPROVAL_STAGES.ACCOUNTS_PAID) {
    return {
      stage,
      label: "Paid",
      shortLabel: "Paid",
      eyebrow: "Accounts Confirmed · Payout Settled",
      state: "paid",
    };
  }
  return {
    stage: APPROVAL_STAGES.MD_APPROVED,
    label: "Paid",
    shortLabel: "Paid",
    eyebrow: "Payout Settled",
    state: "paid",
  };
}

export const PAYOUT_STATUS_ROLES = new Set(["Admin", "Accounts", "User"]);

/**
 * Returns true when an incentive counts as Approved for an approver role (Verifier, Partner, MD).
 * Admin, Accounts, and User use Pending -> Unpaid -> Paid payout stages instead.
 */
export function isApprovedForRole(record, viewerRole) {
  const stage = record?.approval?.stage;
  if (PAYOUT_STATUS_ROLES.has(viewerRole)) {
    return false;
  }
  if (!record?.approval) {
    return record?.state === "paid";
  }
  if (
    stage === APPROVAL_STAGES.VERIFIER_DECLINED ||
    stage === APPROVAL_STAGES.PARTNER_DECLINED ||
    stage === APPROVAL_STAGES.MD_DECLINED ||
    stage === APPROVAL_STAGES.ACCOUNTS_DECLINED
  ) {
    return false;
  }
  if (viewerRole === "Verifier") {
    return (
      stage === APPROVAL_STAGES.PARTNER_PENDING ||
      stage === APPROVAL_STAGES.MD_PENDING ||
      stage === APPROVAL_STAGES.ACCOUNTS_PENDING ||
      stage === APPROVAL_STAGES.ACCOUNTS_PAID ||
      stage === APPROVAL_STAGES.MD_APPROVED
    );
  }
  if (viewerRole === "Partner") {
    return (
      stage === APPROVAL_STAGES.MD_PENDING ||
      stage === APPROVAL_STAGES.ACCOUNTS_PENDING ||
      stage === APPROVAL_STAGES.ACCOUNTS_PAID ||
      stage === APPROVAL_STAGES.MD_APPROVED
    );
  }
  return (
    stage === APPROVAL_STAGES.ACCOUNTS_PENDING ||
    stage === APPROVAL_STAGES.ACCOUNTS_PAID ||
    stage === APPROVAL_STAGES.MD_APPROVED
  );
}

/**
 * Maps internal workflow stage and viewer role into Pending / Approved / Rejected status
 * matching the My Requests table.
 */
export function getRequestStatus(record, role, user) {
  const userAction = getIncentiveActionForUser(record, user);
  if (userAction) return userAction.decision === "approved" ? "Approved" : "Rejected";

  const stage = record?.approval?.stage;
  if (
    stage === APPROVAL_STAGES.VERIFIER_DECLINED ||
    stage === APPROVAL_STAGES.PARTNER_DECLINED ||
    stage === APPROVAL_STAGES.MD_DECLINED ||
    stage === APPROVAL_STAGES.ACCOUNTS_DECLINED
  ) {
    return "Rejected";
  }
  if (PAYOUT_STATUS_ROLES.has(role)) {
    return stage === APPROVAL_STAGES.ACCOUNTS_PAID || stage === APPROVAL_STAGES.MD_APPROVED
      ? "Approved"
      : "Pending";
  }
  if (isApprovedForRole(record, role)) {
    return "Approved";
  }
  return "Pending";
}

/**
 * Classifies a My Requests row into its filter key (pending / unpaid / paid / approved / declined / scheduled).
 */
export function getRequestFilterStatusKey(record, role, user) {
  const stageMeta = getStageMeta(record);
  if (stageMeta.state === "scheduled") return "scheduled";
  if (stageMeta.state === "declined") return "declined";
  if (PAYOUT_STATUS_ROLES.has(role)) {
    if (stageMeta.state === "paid") return "paid";
    if (stageMeta.stage === APPROVAL_STAGES.ACCOUNTS_PENDING) return "unpaid";
    return role === "Accounts" ? "unpaid" : "pending";
  }
  const status = getRequestStatus(record, role, user);
  if (status === "Rejected") return "declined";
  if (status === "Approved") return "approved";
  return "pending";
}

/**
 * Builds the Admin -> Verifier -> Partner -> MD -> Accounts approval timeline.
 */
export function getApprovalTimeline(record, workspaceUsers = []) {
  const normalized = normalizeIncentiveRecord(record);
  const approval = normalized?.approval ?? {};
  const stage = approval.stage ?? APPROVAL_STAGES.VERIFIER_PENDING;

  const partnerName = approval.partnerTarget?.name || normalized?.partner || "Unassigned Partner";
  const matchedPartnerUser = workspaceUsers.find(
    (u) =>
      u?.role === "Partner" &&
      ((approval.partnerTarget?.id && u.id === approval.partnerTarget.id) ||
        (u.name && u.name.trim().toLowerCase() === partnerName.trim().toLowerCase()))
  );
  const partnerEmpCode = approval.partnerTarget?.empCode || matchedPartnerUser?.empCode || "";
  const flow = [
    {
      key: "verifier",
      role: "Verifier",
      title: "Verification",
      pending: APPROVAL_STAGES.VERIFIER_PENDING,
      declined: APPROVAL_STAGES.VERIFIER_DECLINED,
      action: approval.verifierAction,
      roleIndex: 1,
      fallbackName: "Verifier Desk",
      successVerb: "verified",
    },
    {
      key: "partner",
      role: "Partner",
      title: "Partner Approval",
      pending: APPROVAL_STAGES.PARTNER_PENDING,
      declined: APPROVAL_STAGES.PARTNER_DECLINED,
      action: approval.partnerAction,
      roleIndex: 2,
      fallbackName: partnerName,
      fallbackEmpCode: partnerEmpCode,
      successVerb: "approved",
    },
    {
      key: "md",
      role: "MD",
      title: "MD Approval",
      pending: APPROVAL_STAGES.MD_PENDING,
      declined: APPROVAL_STAGES.MD_DECLINED,
      action: approval.mdAction,
      roleIndex: 3,
      fallbackName: "MD Desk",
      successVerb: "approved",
    },
    {
      key: "accounts",
      role: "Accounts",
      title: "Payout Processing",
      pending: APPROVAL_STAGES.ACCOUNTS_PENDING,
      declined: APPROVAL_STAGES.ACCOUNTS_DECLINED,
      action: approval.accountsAction,
      roleIndex: 4,
      fallbackName: "Accounts Desk",
      successVerb: "recorded the payout for",
    },
  ];
  const stageRanks = {
    [APPROVAL_STAGES.VERIFIER_SCHEDULED]: 0,
    [APPROVAL_STAGES.VERIFIER_PENDING]: 1,
    [APPROVAL_STAGES.VERIFIER_DECLINED]: 1,
    [APPROVAL_STAGES.PARTNER_PENDING]: 2,
    [APPROVAL_STAGES.PARTNER_DECLINED]: 2,
    [APPROVAL_STAGES.MD_PENDING]: 3,
    [APPROVAL_STAGES.MD_DECLINED]: 3,
    [APPROVAL_STAGES.ACCOUNTS_PENDING]: 4,
    [APPROVAL_STAGES.ACCOUNTS_DECLINED]: 4,
    [APPROVAL_STAGES.ACCOUNTS_PAID]: 5,
    [APPROVAL_STAGES.MD_APPROVED]: 5,
  };
  const stageRank = stageRanks[stage] ?? 1;
  const isScheduled = stage === APPROVAL_STAGES.VERIFIER_SCHEDULED;
  const scheduledLabel = formatScheduledReleaseDate(approval.scheduledFor);
  const declinedRole = flow.find((step) => step.declined === stage)?.role;
  const getRoleUser = (role) => {
    const users = workspaceUsers.filter((user) => user?.role === role);
    if (users.length === 1) return users[0];
    if (users.length > 1) return { name: `${role} Desk (${users.length} reviewers)` };
    return null;
  };
  const adminStep = {
    key: "admin",
    stepNo: "01",
    role: "Admin",
    roleKind: "Constant",
    title: isScheduled ? "Created & Scheduled" : "Created & Submitted",
    actorName: approval.createdBy?.name || "Workspace Admin",
    actorEmpCode: approval.createdBy?.empCode || "",
    state: "completed",
    badge: isScheduled ? "Scheduled" : "Submitted",
    timestamp: approval.createdAt || null,
    note: "",
    description: isScheduled
      ? scheduledLabel
        ? `Admin created this incentive; scheduled to reach Verifier on ${scheduledLabel}.`
        : "Admin created this incentive; scheduled for delayed Verifier dispatch."
      : "Admin created this incentive and submitted it for verification.",
  };
  const approvalSteps = flow.map((step) => {
    const roleUser = step.role === "Partner" ? matchedPartnerUser : getRoleUser(step.role);
    const isCurrentStep = stage === step.pending || stage === step.declined;
    const state = isCurrentStep
      ? stage === step.pending
        ? "active"
        : "declined"
      : stageRank > step.roleIndex
        ? "completed"
        : declinedRole
          ? "halted"
          : "waiting";
    const actorName =
      step.action?.by?.name ||
      (step.role === "Partner" ? step.fallbackName : roleUser?.name || step.fallbackName);
    const successDescription =
      step.action?.decision === "approved"
        ? `${actorName} ${step.successVerb} this request${step.role === "Accounts" ? " and marked it Paid" : ` and forwarded it to ${flow[step.roleIndex]?.role ?? "the next stage"}`}.`
        : step.role === "Accounts" && stage === APPROVAL_STAGES.MD_APPROVED
          ? "This incentive was already marked Paid before the Accounts workflow was introduced."
        : step.role === "Verifier" && !step.action
          ? "This record had already passed verification in the previous workflow."
          : `${actorName} completed this stage.`;

    return {
      key: step.key,
      stepNo: String(step.roleIndex + 1).padStart(2, "0"),
      role: step.role,
      roleKind: step.role === "Partner" ? "Selected Partner" : "Workflow Role",
      title: step.title,
      actorName,
      actorEmpCode:
        step.action?.by?.empCode || step.fallbackEmpCode || roleUser?.empCode || "",
      state,
      badge:
        state === "active"
          ? "Awaiting Approval"
          : state === "declined"
            ? "Declined"
            : state === "halted"
              ? "Stopped"
              : state === "waiting"
                ? isScheduled && step.role === "Verifier"
                  ? "Scheduled"
                  : "Queued"
                : step.role === "Accounts" && stage === APPROVAL_STAGES.MD_APPROVED
                  ? "Legacy Paid"
                : step.action
                  ? "Approved"
                  : "Previously Passed",
      timestamp: step.action?.at || null,
      note: step.action?.note || "",
      description:
        state === "active"
          ? `Waiting for ${actorName} to review this request.`
          : state === "declined"
            ? `${actorName} declined this request; the workflow stopped.`
            : state === "halted"
              ? `Did not reach this stage because ${declinedRole} declined the request.`
              : state === "waiting"
                ? isScheduled && step.role === "Verifier"
                  ? scheduledLabel
                    ? `Scheduled to reach ${actorName} on ${scheduledLabel}.`
                    : `Scheduled for delayed release to ${actorName}.`
                  : `Queued until the ${flow[step.roleIndex - 2]?.role ?? "previous"} stage is approved.`
                : successDescription,
    };
  });

  return [adminStep, ...approvalSteps];
}

const FULL_WORKFLOW_ROLES = new Set(["Admin", "Accounts", "User"]);
const MAX_VISIBLE_STEP_KEY_BY_ROLE = {
  Verifier: "verifier",
  Partner: "partner",
  MD: "md",
};

/**
 * Filters the approval timeline for the Approval Status Workflow card by viewer role.
 * Admin, Accounts, and User see all steps; Verifier, Partner, and MD only see active/completed stages up to their own stage (excluding Queued/Stopped and downstream profiles).
 */
export function getVisibleApprovalTimeline(record, workspaceUsers = [], viewerRole = "Admin") {
  const timeline = getApprovalTimeline(record, workspaceUsers);
  if (FULL_WORKFLOW_ROLES.has(viewerRole)) {
    return timeline;
  }
  const maxKey = MAX_VISIBLE_STEP_KEY_BY_ROLE[viewerRole];
  const maxIdx = maxKey ? timeline.findIndex((step) => step.key === maxKey) : -1;
  const cappedTimeline = maxIdx >= 0 ? timeline.slice(0, maxIdx + 1) : timeline;
  return cappedTimeline.filter((step) => step.state !== "waiting" && step.state !== "halted");
}

function createVerifierNotification(item, creator, sentAt) {
  const subject = item.clientName || item.recipient || "Incentive record";
  return {
    id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    targetRole: "Verifier",
    targetUserId: null,
    targetName: "Verifier",
    incentiveId: item.id,
    requestCode: item.requestCode || item.approval?.requestCode || "",
    actor: {
      id: creator?.id ?? "u-admin-1",
      name: creator?.name ?? "Admin",
      empCode: creator?.empCode ?? "",
      role: creator?.role ?? "Admin",
    },
    verb: "submitted for verification:",
    what: subject,
    tail: "Review and approve to send it to the assigned Partner.",
    createdAt: sentAt || new Date().toISOString(),
    view: "request",
    readBy: [],
  };
}

/**
 * Builds a newly submitted Admin incentive record plus its Verifier notification (or schedules it if delayed).
 */
export function buildSubmittedIncentive({
  id,
  requestCode,
  record,
  creator,
  workspaceUsers = [],
  nowIso,
  dispatchMode = VERIFIER_DISPATCH_MODES.IMMEDIATELY,
  dispatchDay = DEFAULT_ADMIN_SETTINGS.verifierDispatchDay,
}) {
  const createdAt = nowIso || new Date().toISOString();
  const requestedMode = creator?.role === "Admin" ? dispatchMode : VERIFIER_DISPATCH_MODES.IMMEDIATELY;
  const safeMode = VALID_DISPATCH_MODES.has(requestedMode)
    ? requestedMode
    : VERIFIER_DISPATCH_MODES.IMMEDIATELY;
  const isScheduled = safeMode !== VERIFIER_DISPATCH_MODES.IMMEDIATELY;
  const candidateScheduledFor = isScheduled
    ? computeVerifierReleaseAt(safeMode, record?.disbursedDate || createdAt, dispatchDay)
    : null;
  const isFutureSchedule = Boolean(
    candidateScheduledFor &&
      new Date(candidateScheduledFor).getTime() > new Date(createdAt).getTime()
  );
  const scheduledFor = isFutureSchedule ? candidateScheduledFor : null;

  const partnerName = String(record?.partner || "").trim();
  const partnerUser =
    (record?.partnerId
      ? workspaceUsers.find((u) => u?.id === record.partnerId)
      : null) ??
    workspaceUsers.find(
      (u) => u?.role === "Partner" && u?.name?.trim().toLowerCase() === partnerName.toLowerCase()
    );
  const recipientName = String(record?.recipient || "").trim();
  const recipientUser =
    (record?.recipientId
      ? workspaceUsers.find((u) => u?.id === record.recipientId)
      : null) ??
    workspaceUsers.find(
      (u) => u?.role === "User" && u?.name?.trim().toLowerCase() === recipientName.toLowerCase()
    ) ??
    workspaceUsers.find(
      (u) => u?.name?.trim().toLowerCase() === recipientName.toLowerCase()
    );

  const item = {
    id,
    ...record,
    recipient: recipientUser?.name ?? recipientName,
    partner: partnerUser?.name ?? partnerName,
    requestCode: requestCode || "",
    state: isScheduled ? "scheduled" : "pending",
    approval: {
      flowVersion: 2,
      requestCode: requestCode || "",
      stage: isScheduled ? APPROVAL_STAGES.VERIFIER_SCHEDULED : APPROVAL_STAGES.VERIFIER_PENDING,
      dispatchMode: safeMode,
      scheduledFor,
      sentToVerifierAt: isScheduled ? null : createdAt,
      createdBy: {
        id: creator?.id ?? "u-admin-1",
        name: creator?.name ?? "Admin",
        empCode: creator?.empCode ?? "",
      },
      createdAt,
      recipientTarget: {
        id: recipientUser?.id ?? null,
        name: recipientUser?.name ?? recipientName,
        empCode: recipientUser?.empCode ?? "",
      },
      partnerTarget: {
        id: partnerUser?.id ?? null,
        name: partnerUser?.name ?? partnerName,
        empCode: partnerUser?.empCode ?? "",
      },
      verifierAction: null,
      partnerAction: null,
      mdAction: null,
      accountsAction: null,
    },
  };

  const notification = isScheduled ? null : createVerifierNotification(item, creator, createdAt);

  return { item, notification };
}

/**
 * Releases any scheduled incentives whose release timestamp has arrived to Verifier Pending.
 */
export function releaseDueScheduledIncentives(incentives, nowMs = Date.now()) {
  if (!Array.isArray(incentives) || incentives.length === 0) {
    return { incentives: incentives ?? [], notifications: [], releasedCount: 0 };
  }

  let releasedCount = 0;
  const notifications = [];
  const releasedAtIso = new Date(nowMs).toISOString();

  const nextIncentives = incentives.map((item) => {
    if (item?.approval?.stage !== APPROVAL_STAGES.VERIFIER_SCHEDULED) {
      return item;
    }
    const dueTs = new Date(item.approval.scheduledFor).getTime();
    if (!Number.isFinite(dueTs) || dueTs > nowMs) {
      return item;
    }
    releasedCount += 1;
    const updatedItem = {
      ...item,
      state: "pending",
      approval: {
        ...item.approval,
        stage: APPROVAL_STAGES.VERIFIER_PENDING,
        sentToVerifierAt: releasedAtIso,
      },
    };
    notifications.push(
      createVerifierNotification(updatedItem, updatedItem.approval.createdBy, releasedAtIso)
    );
    return updatedItem;
  });

  return {
    incentives: releasedCount > 0 ? nextIncentives : incentives,
    notifications,
    releasedCount,
  };
}

/**
 * Applies the current role's Approve/Decline decision and returns the next workflow event.
 */
export function applyIncentiveDecision({ record, actor, decision, note = "", nowIso }) {
  const normalized = normalizeIncentiveRecord(record);
  if (!canUserActOnIncentive(normalized, actor)) {
    return null;
  }

  const ts = nowIso || new Date().toISOString();
  const cleanNote = String(note || "").trim().slice(0, 240);
  const actorSummary = {
    id: actor.id,
    name: actor.name,
    empCode: actor.empCode ?? "",
  };
  const subject = normalized.clientName || normalized.recipient || "Incentive record";
  const prevApproval = normalized.approval;
  const stagesByRole = {
    Verifier: {
      pending: APPROVAL_STAGES.VERIFIER_PENDING,
      declined: APPROVAL_STAGES.VERIFIER_DECLINED,
      next: APPROVAL_STAGES.PARTNER_PENDING,
      actionKey: "verifierAction",
      nextRole: "Partner",
      nextLabel: "Sent to Partner",
    },
    Partner: {
      pending: APPROVAL_STAGES.PARTNER_PENDING,
      declined: APPROVAL_STAGES.PARTNER_DECLINED,
      next: APPROVAL_STAGES.MD_PENDING,
      actionKey: "partnerAction",
      nextRole: "MD",
      nextLabel: "Sent to MD",
    },
    MD: {
      pending: APPROVAL_STAGES.MD_PENDING,
      declined: APPROVAL_STAGES.MD_DECLINED,
      next: APPROVAL_STAGES.ACCOUNTS_PENDING,
      actionKey: "mdAction",
      nextRole: "Accounts",
      nextLabel: "Sent to Accounts",
    },
    Accounts: {
      pending: APPROVAL_STAGES.ACCOUNTS_PENDING,
      declined: APPROVAL_STAGES.ACCOUNTS_DECLINED,
      next: APPROVAL_STAGES.ACCOUNTS_PAID,
      actionKey: "accountsAction",
      nextRole: null,
      nextLabel: "Paid",
    },
  };
  const currentStep = stagesByRole[actor.role];
  if (!currentStep || prevApproval.stage !== currentStep.pending) return null;

  const approved = decision === "approved";
  const action = { decision: approved ? "approved" : "declined", by: actorSummary, at: ts, note: cleanNote };
  const updatedRecord = {
    ...normalized,
    state: approved
      ? actor.role === "Accounts"
        ? "paid"
        : actor.role === "MD"
          ? "eligible"
          : "pending"
      : "declined",
    approval: {
      ...prevApproval,
      stage: approved ? currentStep.next : currentStep.declined,
      [currentStep.actionKey]: action,
    },
  };
  const notification =
    approved && currentStep.nextRole
      ? {
          id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          targetRole: currentStep.nextRole,
          targetUserId:
            currentStep.nextRole === "Partner" ? prevApproval.partnerTarget?.id ?? null : null,
          targetName:
            currentStep.nextRole === "Partner"
              ? prevApproval.partnerTarget?.name || "Partner"
              : currentStep.nextRole,
          incentiveId: normalized.id,
          requestCode: prevApproval.requestCode || normalized.requestCode,
          actor: { ...actorSummary, role: actor.role },
          verb: "approved",
          what: subject,
          tail: `and forwarded to ${currentStep.nextRole}`,
          createdAt: ts,
          view: "request",
          readBy: [],
        }
      : null;

  return {
    updatedRecord,
    notifications: notification ? [notification] : [],
    nextStateLabel: approved ? currentStep.nextLabel : `Declined by ${actor.role}`,
  };
}

/**
 * Marks one or all visible notifications read for the given user ID.
 */
export function markNotificationsReadForUser(notes, user, noteId = null) {
  if (!Array.isArray(notes) || !user?.id) return notes;
  return notes.map((note) => {
    if (noteId && note.id !== noteId) return note;
    if (!noteId && !isNotificationForUser(note, user)) return note;
    const readBy = Array.isArray(note.readBy) ? note.readBy : [];
    if (readBy.includes(user.id)) return note;
    return { ...note, readBy: [...readBy, user.id] };
  });
}
