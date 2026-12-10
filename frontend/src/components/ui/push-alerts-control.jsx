import { useCallback, useEffect, useState } from "react";
import { BellRing, BellOff, CheckCircle2, Send } from "lucide-react";
import { sendTestPushNotificationApi } from "@/lib/api";
import {
  disablePushNotifications,
  enablePushNotifications,
  getBrowserPushSubscription,
  getNotificationPermissionState,
  isPushSupported,
} from "@/lib/push";

export function PushAlertsControl() {
  const supported = isPushSupported();
  const [permission, setPermission] = useState(() => getNotificationPermissionState());
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");

  const refreshState = useCallback(async () => {
    if (!supported) return;
    setPermission(getNotificationPermissionState());
    const sub = await getBrowserPushSubscription();
    setSubscribed(Boolean(sub));
  }, [supported]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!supported) return;
      const sub = await getBrowserPushSubscription();
      if (!cancelled) {
        setPermission(getNotificationPermissionState());
        setSubscribed(Boolean(sub));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [supported]);

  const handleEnable = async () => {
    setBusy(true);
    setFeedback("");
    try {
      const res = await enablePushNotifications();
      await refreshState();
      if (res.ok) {
        setFeedback("Mobile alerts enabled on this device.");
      } else {
        setFeedback(res.message || "Could not enable mobile alerts.");
      }
    } catch (err) {
      setFeedback(err?.message || "Could not enable mobile alerts.");
    } finally {
      setBusy(false);
    }
  };

  const handleTest = async () => {
    setBusy(true);
    setFeedback("");
    try {
      const res = await sendTestPushNotificationApi();
      if (res?.sent > 0) {
        setFeedback("Test notification sent to this device.");
      } else {
        setFeedback("Tap Enable first on this device to register alerts.");
      }
    } catch (err) {
      setFeedback(err?.message || "Failed to send test alert.");
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async () => {
    setBusy(true);
    setFeedback("");
    try {
      await disablePushNotifications();
      await refreshState();
      setFeedback("Mobile alerts paused on this device.");
    } catch (err) {
      setFeedback(err?.message || "Could not disable mobile alerts.");
    } finally {
      setBusy(false);
    }
  };

  if (!supported) {
    return (
      <div className="border-b border-border/70 bg-muted/30 px-4 py-2.5 text-[11.5px] text-muted-foreground">
        Open the HTTPS mobile link or install the app to enable mobile push notifications.
      </div>
    );
  }

  return (
    <div className="border-b border-border/70 bg-muted/25 px-4 py-2.5">
      {permission === "granted" && subscribed ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[var(--fy-text)]">
            <CheckCircle2 className="size-3.5 shrink-0" strokeWidth={2} />
            Mobile alerts active
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={handleTest}
              className="inline-flex items-center gap-1 rounded-md border border-border/70 bg-background px-2 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
            >
              <Send className="size-3" strokeWidth={1.8} />
              Test
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleDisable}
              className="rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-[var(--fy-rose-bg)] hover:text-[var(--fy-rose)] disabled:opacity-50"
            >
              Turn off
            </button>
          </div>
        </div>
      ) : permission === "denied" ? (
        <div className="flex items-start gap-2 text-[11.5px] text-[var(--fy-rose)]">
          <BellOff className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.8} />
          <span>Notifications blocked in browser settings. Allow notifications for CredFlow to receive alerts.</span>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2.5">
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-foreground">Mobile &amp; App Icon Alerts</p>
            <p className="text-[11px] text-muted-foreground">Notify when incentive requests arrive</p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={handleEnable}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[var(--fy-accent)] px-2.5 py-1.5 text-[11.5px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <BellRing className="size-3.5" strokeWidth={1.9} />
            {busy ? "Enabling…" : "Enable"}
          </button>
        </div>
      )}
      {feedback ? <p className="mt-1.5 text-[11px] text-muted-foreground">{feedback}</p> : null}
    </div>
  );
}
