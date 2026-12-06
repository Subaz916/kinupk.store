/* KINU admin push service worker. Scope: site root so admin PWA can receive push. */
"use strict";

const CACHE_NAME = "kinu-admin-shell-v4";
const ADMIN_URL = "/pages/admin.html";
const OFFLINE_URL = "/pages/admin.html";
const PRECACHE = [
  "/pages/admin.html",
  "/admin-manifest.webmanifest",
  "/css/styles.css",
  "/js/supabase-config.js",
  "/js/script.js",
  "/js/admin.js",
  "/js/admin-notifications.js",
  "/assets/favicons/favicon-v2-32x32.png",
  "/assets/favicons/favicon-v2-192x192.png",
  "/assets/favicons/admin-icon-512.png",
  "/assets/images/admin-notify-icon.svg",
  "/shopify_sale_sound.mp3"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).then((response) => {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
        return response;
      }).catch(async () => {
        const cached = await caches.match(request);
        return cached || caches.match(OFFLINE_URL);
      })
    );
    return;
  }

  const path = url.pathname;
  const networkFirst = request.destination === "script" || request.destination === "style" || /\.(?:js|css|webmanifest)$/.test(path);

  if (networkFirst) {
    event.respondWith(
      fetch(request).then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      }).catch(() => caches.match(request))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request).then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      }).catch(() => cached);
      return cached || network;
    })
  );
});

function parsePushData(event) {
  if (!event.data) return {};
  try {
    return event.data.json();
  } catch (error) {
    try {
      return { body: event.data.text() };
    } catch (_error) {
      return {};
    }
  }
}

self.addEventListener("push", (event) => {
  const data = parsePushData(event);
  const title = data.title || "NEW ORDER RECEIVED!";
  const orderId = data.orderId ? String(data.orderId) : "";
  const body = data.body || "You have received a new order on KINU.";
  const tag = data.tag || (orderId ? `kinu-order-${orderId}` : "kinu-order");
  const targetUrl = data.url || ADMIN_URL;
  const options = {
    body,
    tag,
    renotify: true,
    requireInteraction: false,
    icon: data.icon || "/assets/favicons/favicon-v2-192x192.png",
    badge: data.badge || "/assets/images/admin-notify-icon.svg",
    timestamp: data.timestamp ? Number(data.timestamp) : Date.now(),
    vibrate: [120, 60, 120, 60, 220],
    silent: data.silent === true,
    data: {
      url: targetUrl,
      orderId,
      type: data.type || "new-order",
      sound: data.sound !== false
    },
    actions: [
      { action: "open-admin", title: "Open Admin" },
      { action: "dismiss", title: "Dismiss" }
    ]
  };

  event.waitUntil((async () => {
    await self.registration.showNotification(title, options);
    const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of clients) {
      client.postMessage({
        type: "KINU_PUSH_RECEIVED",
        orderId,
        title,
        body,
        silent: options.silent,
        timestamp: options.timestamp
      });
    }
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  if (event.action === "dismiss") return;
  const target = (event.notification.data && event.notification.data.url) || ADMIN_URL;
  event.waitUntil((async () => {
    const allClients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of allClients) {
      const clientUrl = new URL(client.url);
      if (clientUrl.pathname.endsWith("/pages/admin.html")) {
        await client.focus();
        client.postMessage({ type: "KINU_NOTIFICATION_CLICK", orderId: event.notification.data && event.notification.data.orderId });
        return;
      }
    }
    if (self.clients.openWindow) {
      await self.clients.openWindow(target);
    }
  })());
});

self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil((async () => {
    try {
      const oldEndpoint = event.oldSubscription ? event.oldSubscription.endpoint : "";
      const newSubscription = event.newSubscription || await self.registration.pushManager.subscribe(event.oldSubscription ? event.oldSubscription.options : { userVisibleOnly: true });
      const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of clients) {
        client.postMessage({ type: "KINU_PUSH_SUBSCRIPTION_CHANGED", oldEndpoint, subscription: newSubscription.toJSON() });
      }
    } catch (error) {
      // Browser will retry on next opportunity; admin can re-enable manually.
    }
  })());
});
