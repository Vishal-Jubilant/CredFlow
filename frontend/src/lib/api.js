import {
  computeDailyIntShareReward,
  getDefaultRatePctForType,
  normalizeIncentiveRecord,
} from "@/lib/workflow";

const ACCESS_TOKEN_KEY = "credflow.access_token.v1";
const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(message, status = 0, data = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

export function getStoredAccessToken() {
  if (typeof window === "undefined") return "";
  try {
    return (
      window.localStorage.getItem(ACCESS_TOKEN_KEY) ||
      window.sessionStorage.getItem(ACCESS_TOKEN_KEY) ||
      ""
    );
  } catch {
    return "";
  }
}

export function saveAccessToken(token, remember = true) {
  if (typeof window === "undefined" || !token) return;
  clearAccessToken();
  try {
    const storage = remember ? window.localStorage : window.sessionStorage;
    storage.setItem(ACCESS_TOKEN_KEY, token);
  } catch {
    // Ignore storage access errors in restricted contexts.
  }
}

export function clearAccessToken() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(ACCESS_TOKEN_KEY);
    window.sessionStorage.removeItem(ACCESS_TOKEN_KEY);
  } catch {
    // Ignore storage access errors in restricted contexts.
  }
}

function extractErrorMessage(data, fallback) {
  if (!data) return fallback;
  if (typeof data.detail === "string" && data.detail.trim()) {
    return data.detail;
  }
  if (Array.isArray(data.detail) && data.detail.length > 0) {
    const first = data.detail[0];
    if (typeof first === "string") return first;
    if (first?.msg) {
      const loc = Array.isArray(first.loc) ? first.loc[first.loc.length - 1] : "";
      return loc ? `${loc}: ${first.msg}` : first.msg;
    }
  }
  if (typeof data.message === "string" && data.message.trim()) {
    return data.message;
  }
  return fallback;
}

let unauthorizedHandler = null;
export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = typeof fn === "function" ? fn : null;
}

async function apiRequest(
  path,
  {
    method = "GET",
    body,
    auth = true,
    authToken = "",
    handleUnauthorized = true,
    signal,
    responseType = "json",
  } = {},
) {
  const headers = {};
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (auth) {
    const token = authToken || getStoredAccessToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    if (err?.name === "AbortError") throw err;
    throw new ApiError(
      "Cannot reach FastAPI backend at port 6501. Check that start.py is running.",
      0
    );
  }

  if (response.status === 204) {
    return null;
  }

  const contentType = response.headers.get("content-type") || "";
  if (!response.ok) {
    let data = null;
    if (contentType.includes("application/json")) {
      try {
        data = await response.json();
      } catch {
        data = null;
      }
    }
    if (response.status === 401 && auth && handleUnauthorized && unauthorizedHandler) {
      unauthorizedHandler();
    }
    throw new ApiError(
      extractErrorMessage(data, `Request failed (${response.status})`),
      response.status,
      data
    );
  }

  if (responseType === "blob") {
    const disp = response.headers.get("content-disposition") || "";
    const match = disp.match(/filename="?([^";]+)"?/i);
    return {
      blob: await response.blob(),
      filename: match?.[1] || "CredFlow_Report.xlsx",
    };
  }

  let data = null;
  if (contentType.includes("application/json")) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  }

  return data;
}

export function mapUserFromApi(user) {
  if (!user) return null;
  return {
    id: String(user.id),
    name: user.name || "",
    empCode: user.emp_code || "",
    email: user.email || "",
    role: user.role || "User",
    tint: user.tint || "#f4c9b4",
    state: user.state || "done",
    task: user.task || `${user.role || "User"} · ${user.emp_code || ""}`.trim(),
    isActive: user.is_active !== false,
    createdAt: user.created_at || null,
  };
}

function computeFallbackReward(allocations, incentiveType, ratePct) {
  const isDailyInt = incentiveType === "Daily Int";
  if (isDailyInt) {
    return allocations.reduce(
      (sum, alloc) =>
        sum + computeDailyIntShareReward(alloc?.dailyInterest, alloc?.noOfDays),
      0
    );
  }
  const effectiveRate = Number.isFinite(Number(ratePct))
    ? Number(ratePct)
    : getDefaultRatePctForType(incentiveType);
  const totalPrincipal = allocations.reduce(
    (sum, alloc) => sum + Number(alloc?.principal || 0),
    0
  );
  return Math.round(totalPrincipal * (effectiveRate / 100) * 100) / 100;
}

export function mapIncentiveFromApi(item) {
  const approval = item?.approval && typeof item.approval === "object" ? item.approval : {};
  const allocations = Array.isArray(item?.allocations) ? item.allocations : [];
  const incentiveType = item?.incentive_type || "Fresh - Own";
  const ratePct = Number.isFinite(Number(approval.ratePct))
    ? Number(approval.ratePct)
    : getDefaultRatePctForType(incentiveType);
  const principalSum = allocations.reduce(
    (sum, alloc) => sum + Number(alloc?.principal || 0),
    0
  );
  const disbursedAmount = Number.isFinite(Number(item?.amount))
    ? Number(item.amount)
    : principalSum;
  const rewardAmount = Number.isFinite(Number(approval.rewardAmount))
    ? Number(approval.rewardAmount)
    : computeFallbackReward(allocations, incentiveType, ratePct);

  return normalizeIncentiveRecord({
    id: String(item.id),
    requestCode: item.request_code || approval.requestCode || "",
    clientName: item.client_name || "",
    recipient: item.recipient || "",
    recipientId: item.recipient_id ? String(item.recipient_id) : approval.recipientTarget?.id ?? null,
    partner: item.partner || "",
    partnerId: item.partner_id ? String(item.partner_id) : approval.partnerTarget?.id ?? null,
    incentiveType,
    disbursedAmount,
    rewardAmount,
    disbursedDate: item.disbursed_date || "",
    state: item.state || "pending",
    stage: item.stage,
    allocations,
    approval: {
      ...approval,
      stage: item.stage || approval.stage,
      requestCode: item.request_code || approval.requestCode || "",
    },
    ratePct,
    ...(approval.dailyIntMonth ? { dailyIntMonth: approval.dailyIntMonth } : {}),
    ...(approval.tint ? { tint: approval.tint } : {}),
    createdAt: item.created_at || approval.createdAt || null,
    updatedAt: item.updated_at || null,
  });
}

function mapIncentiveToApiPayload(record) {
  return {
    client_name: record.clientName,
    recipient: record.recipient,
    partner: record.partner,
    incentive_type: record.incentiveType,
    amount: Number(record.disbursedAmount ?? 0),
    disbursed_date: record.disbursedDate || "",
    allocations: Array.isArray(record.allocations) ? record.allocations : [],
    recipient_id: record.recipientId || null,
    partner_id: record.partnerId || null,
    reward_amount: Number(record.rewardAmount ?? 0),
    rate_pct: Number.isFinite(Number(record.ratePct)) ? Number(record.ratePct) : null,
    daily_int_month: record.dailyIntMonth || null,
    tint: record.tint || null,
  };
}

export function mapNotificationFromApi(note) {
  return {
    id: String(note.id),
    targetRole: note.target_role,
    targetUserId: note.target_user_id ? String(note.target_user_id) : null,
    incentiveId: note.incentive_id ? String(note.incentive_id) : null,
    requestCode: note.request_code || "",
    actor: note.actor || {},
    verb: note.verb || "",
    what: note.what || "",
    tail: note.tail || "",
    view: note.view || "request",
    readBy: Array.isArray(note.read_by) ? note.read_by.map(String) : [],
    createdAt: note.created_at || null,
  };
}

function normalizeSettingsDispatchMode(mode) {
  return mode === "monthwise" ? "monthwise" : "immediately";
}

export function mapSettingsFromApi(settings) {
  return {
    workspaceName: settings.workspace_name || "CredFlow",
    accent: settings.accent || "#1d7347",
    userName: settings.user_name || "Noah Castell",
    verifierDispatchMode: normalizeSettingsDispatchMode(settings.verifier_dispatch_mode),
    verifierDispatchDay: Number(settings.verifier_dispatch_day || 1),
    verifierDispatchDate: settings.verifier_dispatch_date || "",
  };
}

export function mapSettingsToApi(settings) {
  return {
    workspace_name: settings.workspaceName || "CredFlow",
    accent: settings.accent || "#1d7347",
    user_name: settings.userName || "Noah Castell",
    verifier_dispatch_mode: normalizeSettingsDispatchMode(settings.verifierDispatchMode),
    verifier_dispatch_day: Number(settings.verifierDispatchDay || 1),
    verifier_dispatch_date: settings.verifierDispatchDate || "",
  };
}

export async function loginWithPassword(identifier, password, remember = true) {
  const tokenRes = await apiRequest("/api/auth/login", {
    method: "POST",
    body: { identifier, password },
    auth: false,
  });
  saveAccessToken(tokenRes.access_token, remember);
  try {
    const me = await fetchCurrentUser();
    return me;
  } catch (err) {
    clearAccessToken();
    throw err;
  }
}

export async function fetchCurrentUser() {
  const me = await apiRequest("/api/auth/me");
  return mapUserFromApi(me);
}

export async function logoutSession({ token = "", clearStorage = true, signal } = {}) {
  try {
    await apiRequest("/api/auth/logout", {
      method: "POST",
      authToken: token,
      handleUnauthorized: false,
      signal,
    });
  } catch {
    // Ignore logout endpoint failures and still clear local token.
  } finally {
    if (clearStorage) {
      clearAccessToken();
    }
  }
}

export async function fetchWorkspaceUsers(isAdmin = false) {
  const path = isAdmin ? "/api/users" : "/api/users/directory";
  const rows = await apiRequest(path);
  return Array.isArray(rows) ? rows.map(mapUserFromApi) : [];
}

export async function createWorkspaceUser(payload) {
  const created = await apiRequest("/api/users", {
    method: "POST",
    body: {
      name: payload.name,
      emp_code: payload.empCode,
      email: payload.email,
      role: payload.role,
      tint: payload.tint,
      state: payload.state || "done",
      task: payload.task,
      password: payload.password,
    },
  });
  return mapUserFromApi(created);
}

export async function updateWorkspaceUser(userId, payload) {
  const body = {
    name: payload.name,
    emp_code: payload.empCode,
    email: payload.email,
    role: payload.role,
    task: payload.task,
  };
  if (payload.password) {
    body.password = payload.password;
  }
  const updated = await apiRequest(`/api/users/${userId}`, {
    method: "PATCH",
    body,
  });
  return mapUserFromApi(updated);
}

export async function deleteWorkspaceUser(userId) {
  await apiRequest(`/api/users/${userId}`, { method: "DELETE" });
}

export async function fetchIncentivesList() {
  const rows = await apiRequest("/api/incentives");
  return Array.isArray(rows) ? rows.map(mapIncentiveFromApi) : [];
}

export async function createIncentiveRecord(record) {
  const created = await apiRequest("/api/incentives", {
    method: "POST",
    body: mapIncentiveToApiPayload(record),
  });
  return mapIncentiveFromApi(created);
}

export async function updateIncentiveRecord(incentiveId, record) {
  const updated = await apiRequest(`/api/incentives/${incentiveId}`, {
    method: "PATCH",
    body: mapIncentiveToApiPayload(record),
  });
  return mapIncentiveFromApi(updated);
}

export async function dispatchScheduledIncentivesNow(incentiveIds) {
  const rows = await apiRequest("/api/incentives/dispatch-now", {
    method: "POST",
    body: { incentive_ids: incentiveIds },
  });
  return Array.isArray(rows) ? rows.map(mapIncentiveFromApi) : [];
}

export async function exportIncentivesReportApi({ reportType, incentiveIds } = {}) {
  const body = { report_type: reportType };
  if (Array.isArray(incentiveIds)) {
    body.incentive_ids = incentiveIds;
  }
  return apiRequest("/api/incentives/export", {
    method: "POST",
    body,
    responseType: "blob",
  });
}

export async function deleteIncentiveRecord(incentiveId) {
  await apiRequest(`/api/incentives/${incentiveId}`, { method: "DELETE" });
}

export async function submitIncentiveDecision(incentiveId, decision, note = "") {
  const updated = await apiRequest(`/api/incentives/${incentiveId}/decision`, {
    method: "POST",
    body: { decision, note },
  });
  return mapIncentiveFromApi(updated);
}

export async function verifierUpdateIncentiveAllocations(incentiveId, { allocations, approve = false, note = "" }) {
  const updated = await apiRequest(`/api/incentives/${incentiveId}/verifier-edit`, {
    method: "PATCH",
    body: {
      allocations: Array.isArray(allocations) ? allocations : [],
      approve: Boolean(approve),
      note: note || "",
    },
  });
  return mapIncentiveFromApi(updated);
}

export async function fetchNotificationsList() {
  const rows = await apiRequest("/api/incentives/notifications");
  return Array.isArray(rows) ? rows.map(mapNotificationFromApi) : [];
}

export async function markNotificationReadApi(notificationId) {
  await apiRequest(`/api/incentives/notifications/${notificationId}/read`, {
    method: "POST",
  });
}

export async function markAllNotificationsReadApi() {
  await apiRequest("/api/incentives/notifications/read-all", {
    method: "POST",
  });
}

export async function fetchWorkspaceSettings() {
  const res = await apiRequest("/api/settings");
  return mapSettingsFromApi(res);
}

export async function updateWorkspaceSettings(settings) {
  const res = await apiRequest("/api/settings", {
    method: "PUT",
    body: mapSettingsToApi(settings),
  });
  return mapSettingsFromApi(res);
}

export async function fetchVapidPublicKey() {
  return apiRequest("/api/push/vapid-public-key", { auth: false });
}

export async function fetchPushSubscriptionStatus() {
  return apiRequest("/api/push/status");
}

export async function savePushSubscriptionApi(subscription) {
  return apiRequest("/api/push/subscribe", {
    method: "POST",
    body: {
      endpoint: subscription.endpoint,
      keys: subscription.keys,
      user_agent: typeof navigator !== "undefined" ? navigator.userAgent : "",
    },
  });
}

export async function removePushSubscriptionApi(
  endpoint,
  { token = "", handleUnauthorized = true, signal } = {},
) {
  return apiRequest("/api/push/unsubscribe", {
    method: "POST",
    body: { endpoint },
    authToken: token,
    handleUnauthorized,
    signal,
  });
}

export async function sendTestPushNotificationApi() {
  return apiRequest("/api/push/test", {
    method: "POST",
  });
}
