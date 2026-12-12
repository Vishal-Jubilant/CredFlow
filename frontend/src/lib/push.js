import {
  fetchVapidPublicKey,
  getStoredAccessToken,
  removePushSubscriptionApi,
  savePushSubscriptionApi,
} from "@/lib/api";

let swRegistrationPromise = null;

export function isPushSupported() {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  return Boolean(
    window.isSecureContext &&
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window,
  );
}

export function getNotificationPermissionState() {
  if (!isPushSupported()) return "unsupported";
  return Notification.permission;
}

export async function registerCredFlowServiceWorker() {
  if (typeof window === "undefined" || typeof navigator === "undefined") return null;
  if (!("serviceWorker" in navigator) || !window.isSecureContext) return null;
  if (!swRegistrationPromise) {
    swRegistrationPromise = navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .catch(() => {
        swRegistrationPromise = null;
        return null;
      });
  }
  return swRegistrationPromise;
}

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function serializeSubscription(sub) {
  if (!sub) return null;
  const json = sub.toJSON ? sub.toJSON() : {};
  const endpoint = sub.endpoint || json.endpoint;
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!endpoint || !p256dh || !auth) return null;
  return { endpoint, keys: { p256dh, auth } };
}

function withTimeout(promise, timeoutMs, fallback = null) {
  const target = Promise.resolve(promise);
  target.catch(() => {});
  let timerId = null;
  const timeoutPromise = new Promise((resolve) => {
    timerId = setTimeout(() => resolve(fallback), timeoutMs);
  });
  return Promise.race([target, timeoutPromise]).finally(() => {
    if (timerId !== null) clearTimeout(timerId);
  });
}

async function getServiceWorkerRegistration({
  registerIfMissing = true,
  waitForReady = false,
  timeoutMs = 1500,
} = {}) {
  if (!isPushSupported()) return null;
  try {
    let reg = await withTimeout(
      navigator.serviceWorker.getRegistration("/").catch(() => null),
      timeoutMs,
      null,
    );
    if (!reg && registerIfMissing) {
      reg = await withTimeout(registerCredFlowServiceWorker(), timeoutMs, null);
    }
    if (!reg) return null;
    if (waitForReady && !reg.active) {
      const readyReg = await withTimeout(
        navigator.serviceWorker.ready.catch(() => null),
        timeoutMs,
        null,
      );
      if (readyReg) return readyReg;
    }
    return reg;
  } catch {
    return null;
  }
}

export async function getBrowserPushSubscription({ registerIfMissing = true, timeoutMs = 1500 } = {}) {
  const reg = await getServiceWorkerRegistration({ registerIfMissing, timeoutMs });
  if (!reg?.pushManager) return null;
  try {
    return await withTimeout(reg.pushManager.getSubscription(), timeoutMs, null);
  } catch {
    return null;
  }
}

export async function syncExistingPushSubscription() {
  if (!isPushSupported() || !getStoredAccessToken()) return false;
  if (Notification.permission !== "granted") return false;
  try {
    const reg = await getServiceWorkerRegistration({
      registerIfMissing: true,
      waitForReady: true,
      timeoutMs: 3000,
    });
    if (!reg?.pushManager) return false;

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const vapid = await fetchVapidPublicKey().catch(() => null);
      if (!vapid?.enabled || !vapid?.public_key) return false;
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapid.public_key),
      });
    }
    const serialized = serializeSubscription(sub);
    if (!serialized) return false;
    await savePushSubscriptionApi(serialized);
    return true;
  } catch {
    return false;
  }
}

export async function enablePushNotifications() {
  if (!isPushSupported()) {
    return { ok: false, reason: "unsupported", message: "Push notifications require HTTPS or installed PWA mode." };
  }

  let permission = Notification.permission;
  if (permission === "default") {
    permission = await Notification.requestPermission();
  }
  if (permission !== "granted") {
    return {
      ok: false,
      reason: permission,
      message: "Notifications permission was blocked. Allow notifications in browser site settings.",
    };
  }

  const vapid = await fetchVapidPublicKey();
  if (!vapid?.enabled || !vapid?.public_key) {
    return { ok: false, reason: "server_unconfigured", message: "Push server keys are not configured yet." };
  }

  const reg = await getServiceWorkerRegistration({
    registerIfMissing: true,
    waitForReady: true,
    timeoutMs: 4000,
  });
  if (!reg?.pushManager) {
    return { ok: false, reason: "no_sw", message: "Service Worker is not ready yet." };
  }

  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapid.public_key),
    });
  }

  const serialized = serializeSubscription(sub);
  if (!serialized) {
    return { ok: false, reason: "invalid_sub", message: "Could not read device push keys." };
  }

  await savePushSubscriptionApi(serialized);
  return { ok: true, reason: "granted", subscription: serialized };
}

export async function disablePushNotifications() {
  const sub = await getBrowserPushSubscription();
  if (!sub) return false;
  if (getStoredAccessToken()) {
    await removePushSubscriptionApi(sub.endpoint).catch(() => {});
  }
  await sub.unsubscribe().catch(() => false);
  await syncAppUnreadBadge(0);
  return true;
}

export async function detachPushOnLogout({ token = "", timeoutMs = 1500 } = {}) {
  const activeToken = token || getStoredAccessToken();
  try {
    const sub = await getBrowserPushSubscription({ registerIfMissing: false, timeoutMs });
    if (sub && activeToken) {
      await withTimeout(
        removePushSubscriptionApi(sub.endpoint, {
          token: activeToken,
          handleUnauthorized: false,
        }),
        timeoutMs,
      ).catch(() => {});
    }
  } catch {
    // Ignore push detachment errors so logout always succeeds immediately.
  }
  await withTimeout(syncAppUnreadBadge(0, { clearNotifications: true }), 500).catch(() => {});
}

export async function syncAppUnreadBadge(unreadCount, { clearNotifications = false } = {}) {
  if (typeof navigator === "undefined") return;
  const normalized = Number.isFinite(Number(unreadCount)) ? Math.max(0, Math.floor(Number(unreadCount))) : 0;

  try {
    if (normalized > 0 && typeof navigator.setAppBadge === "function") {
      await navigator.setAppBadge(normalized);
    } else if (normalized <= 0 && typeof navigator.clearAppBadge === "function") {
      await navigator.clearAppBadge();
    }
  } catch {
    // Ignore badging API failures on unsupported browsers.
  }

  if (clearNotifications && normalized <= 0 && "serviceWorker" in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      if (reg?.active) {
        reg.active.postMessage({ type: "CREDFLOW_CLEAR_NOTIFICATIONS" });
      }
    } catch {
      // Ignore postMessage failures cleanly.
    }
  }
}
