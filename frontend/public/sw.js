self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  event.waitUntil(
    (async () => {
      let data = {};
      if (event.data) {
        try {
          data = event.data.json();
        } catch {
          data = { body: event.data.text() };
        }
      }

      const title = data.title || "CredFlow Notification";
      const options = {
        body: data.body || "You have a new incentive workflow update.",
        icon: "/icon-192.png",
        badge: "/icon-badge-96.png",
        tag: data.tag || "credflow-alert",
        renotify: true,
        data: {
          url: data.url || "/?view=requests",
          incentiveId: data.incentiveId || null,
          requestCode: data.requestCode || null,
        },
      };

      await self.registration.showNotification(title, options);

      const badgeCount = Number(data.badgeCount);
      if (
        typeof self.navigator?.setAppBadge === "function" &&
        Number.isFinite(badgeCount) &&
        badgeCount > 0
      ) {
        try {
          await self.navigator.setAppBadge(badgeCount);
        } catch {
          // Ignore badging failures on platforms without support.
        }
      }

      const windowClients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of windowClients) {
        client.postMessage({ type: "CREDFLOW_PUSH_RECEIVED", payload: data });
      }
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const notifData = event.notification?.data || {};
  const targetUrl = notifData.url || "/?view=requests";

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of windowClients) {
        if ("focus" in client) {
          await client.focus();
          client.postMessage({ type: "CREDFLOW_NOTIFICATION_CLICK", data: notifData });
          return;
        }
      }
      if (self.clients.openWindow) {
        await self.clients.openWindow(targetUrl);
      }
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "CREDFLOW_CLEAR_NOTIFICATIONS") {
    event.waitUntil(
      (async () => {
        const list = await self.registration.getNotifications();
        for (const item of list) {
          item.close();
        }
      })(),
    );
  }
});
