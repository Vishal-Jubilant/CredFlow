const INCENTIVES_STORAGE_KEY = "credflow.incentives.v1";
const NOTIFICATIONS_STORAGE_KEY = "credflow.notifications.v1";
const ADMIN_SETTINGS_STORAGE_KEY = "credflow.admin-settings.v1";
const LEGACY_DEMO_INCENTIVE_IDS = new Set(["i1", "i2", "i3", "i4", "i5", "i6"]);
const ADMIN_REQUESTS_CLEANUP_KEY = "credflow.admin-requests-cleanup.v1";

export const DAILY_INT_TYPE = "Daily Int";

export function formatNumericDate(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return "";
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${day}-${month}-${date.getFullYear()}`;
}

export const VERIFIER_DISPATCH_MODES = {
  IMMEDIATELY: "immediately",
  AFTER_20_DAYS: "20_days",
  NEXT_MONTH_FIRST: "next_month_first",
  MONTHWISE: "monthwise",
};

export const VERIFIER_DISPATCH_OPTIONS = [
  {
    value: VERIFIER_DISPATCH_MODES.IMMEDIATELY,
    label: "Immediately",
    desc: "Send to Verifier immediately when Save & Send Request is clicked.",
  },
  {
    value: VERIFIER_DISPATCH_MODES.MONTHWISE,
    label: "Monthwise",
    desc: "Send only the previous month's incentives to the Verifier on the selected day each month.",
  },
  {
    value: VERIFIER_DISPATCH_MODES.NEXT_MONTH_FIRST,
    label: "Monthly (1st of Next Month)",
    desc: "Collect all incentives created this month and send on the 1st of next month.",
  },
];

const VALID_DISPATCH_MODES = new Set(Object.values(VERIFIER_DISPATCH_MODES));

export const DEFAULT_ADMIN_SETTINGS = {
  verifierDispatchMode: VERIFIER_DISPATCH_MODES.IMMEDIATELY,
  verifierDispatchDay: 1,
  verifierDispatchDate: "",
};

function isValidDateOnly(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

/** Loads Admin portal settings from localStorage with safe defaults. */
export function loadAdminSettings() {
  if (typeof window === "undefined") {
    return { ...DEFAULT_ADMIN_SETTINGS };
  }
  try {
    const raw = window.localStorage.getItem(ADMIN_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_ADMIN_SETTINGS };
    const parsed = JSON.parse(raw);
    const storedMode =
      parsed?.verifierDispatchMode === VERIFIER_DISPATCH_MODES.AFTER_20_DAYS
        ? VERIFIER_DISPATCH_MODES.MONTHWISE
        : parsed?.verifierDispatchMode;
    return {
      verifierDispatchMode: VALID_DISPATCH_MODES.has(storedMode)
        ? storedMode
        : DEFAULT_ADMIN_SETTINGS.verifierDispatchMode,
      verifierDispatchDay:
        Number.isInteger(parsed?.verifierDispatchDay) &&
        parsed.verifierDispatchDay >= 1 &&
        parsed.verifierDispatchDay <= 31
          ? parsed.verifierDispatchDay
          : DEFAULT_ADMIN_SETTINGS.verifierDispatchDay,
      verifierDispatchDate: isValidDateOnly(parsed?.verifierDispatchDate)
        ? parsed.verifierDispatchDate
        : DEFAULT_ADMIN_SETTINGS.verifierDispatchDate,
    };
  } catch {
    return { ...DEFAULT_ADMIN_SETTINGS };
  }
}

/** Saves Admin portal settings to localStorage. */
export function saveAdminSettings(settings) {
  if (typeof window === "undefined") return;
  try {
    const storedMode =
      settings?.verifierDispatchMode === VERIFIER_DISPATCH_MODES.AFTER_20_DAYS
        ? VERIFIER_DISPATCH_MODES.MONTHWISE
        : settings?.verifierDispatchMode;
    const mode = VALID_DISPATCH_MODES.has(storedMode)
      ? storedMode
      : DEFAULT_ADMIN_SETTINGS.verifierDispatchMode;
    const dispatchDay =
      isValidDateOnly(settings?.verifierDispatchDate)
        ? Number(settings.verifierDispatchDate.slice(-2))
        : Number.isInteger(settings?.verifierDispatchDay) &&
      settings.verifierDispatchDay >= 1 &&
      settings.verifierDispatchDay <= 31
          ? settings.verifierDispatchDay
          : DEFAULT_ADMIN_SETTINGS.verifierDispatchDay;
    const dispatchDate = isValidDateOnly(settings?.verifierDispatchDate)
      ? settings.verifierDispatchDate
      : DEFAULT_ADMIN_SETTINGS.verifierDispatchDate;
    window.localStorage.setItem(
      ADMIN_SETTINGS_STORAGE_KEY,
      JSON.stringify({
        verifierDispatchMode: mode,
        verifierDispatchDay: dispatchDay,
        verifierDispatchDate: dispatchDate,
      })
    );
  } catch {
    // Ignore storage access errors in restricted contexts.
  }
}

/**
 * Computes the scheduled Verifier release ISO timestamp from creation time and dispatch mode.
 * Returns null when requests should be sent immediately.
 */
export function computeVerifierReleaseAt(mode, createdAt, dispatchDay = 1) {
  if (!mode || mode === VERIFIER_DISPATCH_MODES.IMMEDIATELY) {
    return null;
  }
  const base = createdAt ? new Date(createdAt) : new Date();
  const safeBase = Number.isNaN(base.getTime()) ? new Date() : base;

  if (mode === VERIFIER_DISPATCH_MODES.AFTER_20_DAYS) {
    return new Date(
      safeBase.getFullYear(),
      safeBase.getMonth(),
      safeBase.getDate() + 20,
      0,
      0,
      0,
      0
    ).toISOString();
  }

  if (mode === VERIFIER_DISPATCH_MODES.NEXT_MONTH_FIRST) {
    return new Date(
      safeBase.getFullYear(),
      safeBase.getMonth() + 1,
      1,
      0,
      0,
      0,
      0
    ).toISOString();
  }

  if (mode === VERIFIER_DISPATCH_MODES.MONTHWISE) {
    const day =
      Number.isInteger(dispatchDay) && dispatchDay >= 1 && dispatchDay <= 31
        ? dispatchDay
        : DEFAULT_ADMIN_SETTINGS.verifierDispatchDay;
    const year = safeBase.getFullYear();
    const month = safeBase.getMonth() + 1;
    const lastDayOfMonth = new Date(year, month + 1, 0).getDate();
    return new Date(
      year,
      month,
      Math.min(day, lastDayOfMonth),
      0,
      0,
      0,
      0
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
 * Normalizes any incentive record so seeded or legacy records always carry valid approval metadata.
 */
export function normalizeIncentiveRecord(item) {
  if (!item || typeof item !== "object") return item;
  if (item.approval && typeof item.approval === "object" && item.approval.stage) {
    const normalized =
      item.approval.flowVersion !== 2
        ? {
            ...item,
            approval: {
              ...item.approval,
              stage:
                item.approval.stage === APPROVAL_STAGES.PARTNER_PENDING
                  ? APPROVAL_STAGES.VERIFIER_PENDING
                  : item.approval.stage,
              flowVersion: 2,
            },
          }
        : item;

    if (
      normalized.id === "i3" &&
      normalized.incentiveType === DAILY_INT_TYPE &&
      normalized.ratePct === 5 &&
      normalized.rewardAmount === 600 &&
      normalized.allocations?.[0]?.dailyInterest === 600 &&
      normalized.allocations?.[0]?.noOfDays === 20
    ) {
      return { ...normalized, ratePct: 7.5, rewardAmount: 900 };
    }
    return normalized;
  }

  const ts = item.disbursedDate ? `${item.disbursedDate}T10:00:00.000Z` : new Date().toISOString();
  const isPaid = item.state === "paid";

  return {
    ...item,
    approval: {
      flowVersion: 2,
      stage: isPaid ? APPROVAL_STAGES.MD_APPROVED : APPROVAL_STAGES.VERIFIER_PENDING,
      createdBy: { id: "u-admin-1", name: "Noah Castell", empCode: "EMP001" },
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

function wasCreatedByAdmin(item, workspaceUsers) {
  const creator = item?.approval?.createdBy;
  if (!creator) return false;
  if (creator.role === "Admin") return true;

  const admins = workspaceUsers.filter((user) => user?.role === "Admin");
  return admins.some((admin) => {
    const sameId = creator.id && admin.id && creator.id === admin.id;
    const creatorName = creator.name?.trim().toLowerCase();
    const adminName = admin.name?.trim().toLowerCase();
    return sameId || (creatorName && adminName && creatorName === adminName);
  });
}

export function loadIncentives(seedList, workspaceUsers = []) {
  const normalizedSeed = seedList.map(normalizeIncentiveRecord);
  if (typeof window === "undefined") return normalizedSeed;

  try {
    const raw = window.localStorage.getItem(INCENTIVES_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(INCENTIVES_STORAGE_KEY, JSON.stringify(normalizedSeed));
      window.localStorage.setItem(ADMIN_REQUESTS_CLEANUP_KEY, "done");
      return normalizedSeed;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return normalizedSeed;
    const savedIncentives = parsed.filter(
      (item) => !LEGACY_DEMO_INCENTIVE_IDS.has(item?.id)
    ).map(normalizeIncentiveRecord);

    if (window.localStorage.getItem(ADMIN_REQUESTS_CLEANUP_KEY) !== "done") {
      const removedIds = new Set(
        savedIncentives.filter((item) => wasCreatedByAdmin(item, workspaceUsers)).map((item) => item.id)
      );
      const remainingIncentives = savedIncentives.filter((item) => !removedIds.has(item.id));
      window.localStorage.setItem(INCENTIVES_STORAGE_KEY, JSON.stringify(remainingIncentives));
      const remainingNotifications = loadNotifications().filter(
        (notification) => !removedIds.has(notification.incentiveId)
      );
      saveNotifications(remainingNotifications);
      window.localStorage.setItem(ADMIN_REQUESTS_CLEANUP_KEY, "done");
      return remainingIncentives;
    }

    if (savedIncentives.length !== parsed.length) {
      window.localStorage.setItem(INCENTIVES_STORAGE_KEY, JSON.stringify(savedIncentives));
    }
    return savedIncentives;
  } catch {
    return normalizedSeed;
  }
}

export function saveIncentives(list) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(INCENTIVES_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage access errors in restricted contexts.
  }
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

export function loadNotifications() {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(NOTIFICATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isIncomingRequestNotification) : [];
  } catch {
    return [];
  }
}

export function saveNotifications(list) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage access errors in restricted contexts.
  }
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

/**
 * Returns the requests visible in My Requests for the signed-in user's role.
 */
export function getRequestsForUser(incentives, user) {
  if (!Array.isArray(incentives) || !user) return [];

  if (user.role === "Partner") {
    return incentives.filter((item) => isPartnerMatch(item, user));
  }

  if (user.role === "Verifier") {
    return incentives.filter(
      (item) =>
        item.approval?.flowVersion === 2 &&
        item.approval?.stage !== APPROVAL_STAGES.VERIFIER_SCHEDULED
    );
  }

  if (user.role === "MD") {
    return incentives.filter((item) => {
      const stage = item.approval?.stage;
      return (
        stage === APPROVAL_STAGES.MD_PENDING ||
        stage === APPROVAL_STAGES.MD_DECLINED ||
        stage === APPROVAL_STAGES.ACCOUNTS_PENDING ||
        stage === APPROVAL_STAGES.ACCOUNTS_DECLINED ||
        stage === APPROVAL_STAGES.ACCOUNTS_PAID ||
        stage === APPROVAL_STAGES.MD_APPROVED
      );
    });
  }

  if (user.role === "Accounts") {
    return incentives.filter((item) =>
      [
        APPROVAL_STAGES.ACCOUNTS_PENDING,
        APPROVAL_STAGES.ACCOUNTS_DECLINED,
        APPROVAL_STAGES.ACCOUNTS_PAID,
        APPROVAL_STAGES.MD_APPROVED,
      ].includes(item.approval?.stage)
    );
  }

  if (user.role === "User") {
    return incentives.filter(
      (item) => Boolean(item.approval) && isRecipientMatch(item, user)
    );
  }

  // Admin tracks all requests submitted into the approval flow (or all non-legacy requests plus seeded).
  return incentives.filter((item) => Boolean(item.approval));
}

const ACCOUNTS_INCENTIVE_STAGES = new Set([
  APPROVAL_STAGES.ACCOUNTS_PENDING,
  APPROVAL_STAGES.ACCOUNTS_DECLINED,
  APPROVAL_STAGES.ACCOUNTS_PAID,
  APPROVAL_STAGES.MD_APPROVED,
]);

/**
 * Returns the incentive records visible in the Incentive table for the signed-in user's role.
 * Admin and MD see all records; Partner sees records assigned to them;
 * Accounts sees MD-approved/Accounts-stage records; other roles only see records where they are the Recipient.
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
    return releasedIncentives;
  }
  if (role === "Partner") {
    return releasedIncentives.filter((item) => isPartnerMatch(item, user));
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
      label: scheduledLabel ? `Scheduled for ${scheduledLabel}` : "Scheduled for Verifier",
      shortLabel: "Scheduled",
      eyebrow: scheduledLabel
        ? `Scheduled · Sends to Verifier on ${scheduledLabel}`
        : "Scheduled for Verifier Dispatch",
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
};

/**
 * Filters the approval timeline for the Approval Status Workflow card by viewer role.
 * Admin, Accounts, and User see all steps; Verifier and Partner only see steps up to their own stage (excluding Queued/Stopped and downstream profiles); MD sees active/completed stages up to the current stage.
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
  const scheduledFor = computeVerifierReleaseAt(safeMode, createdAt, dispatchDay);
  const isScheduled = Boolean(scheduledFor);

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
