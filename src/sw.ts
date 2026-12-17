/// <reference lib="webworker" />
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { clientsClaim } from 'workbox-core';
import { ExpirationPlugin } from 'workbox-expiration';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';

declare const self: ServiceWorkerGlobalScope;

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

self.skipWaiting();
clientsClaim();

// Offline SPA fallback so the app opens immediately in airplane mode on iOS.
const navigationHandler = createHandlerBoundToURL('/index.html');
registerRoute(new NavigationRoute(navigationHandler, { denylist: [/^\/api\//] }));

// CacheFirst for static assets (JS, CSS, workers, images, fonts).
registerRoute(
  ({ request }) =>
    ['style', 'script', 'worker', 'image', 'font'].includes(request.destination),
  new CacheFirst({
    cacheName: 'static-assets-v1',
    plugins: [
      new CacheableResponsePlugin({
        statuses: [0, 200],
      }),
      new ExpirationPlugin({
        maxEntries: 120,
        maxAgeSeconds: 60 * 60 * 24 * 60,
      }),
    ],
  })
);

// --- V2 Hooks: Web Push Notifications & Click Handling ---
self.addEventListener('push', (event) => {
  if (!event.data) return;

  let payload: { title?: string; body?: string; url?: string; tag?: string } = {};
  try {
    payload = event.data.json() as { title?: string; body?: string; url?: string; tag?: string };
  } catch {
    payload = { body: event.data.text() };
  }

  const title = payload.title || 'Cadence';
  const options: NotificationOptions = {
    body: payload.body || 'Nouvelle notification Cadence',
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: payload.tag,
    data: { url: payload.url || '/' },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawTarget =
    (event.notification.data as { url?: string } | undefined)?.url || '/';
  const targetUrl = new URL(rawTarget, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(async (clientList) => {
        for (const client of clientList) {
          if ('focus' in client) {
            const win = client as WindowClient;
            if (win.url !== targetUrl && 'navigate' in win) {
              try {
                await win.navigate(targetUrl);
              } catch {
                // Ignore navigation restriction and just focus
              }
            }
            return win.focus();
          }
        }
        return self.clients.openWindow(targetUrl);
      })
  );
});
