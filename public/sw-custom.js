// ============================================================
// CUSTOM SERVICE WORKER — iOS Compatible
// ============================================================
// Background Sync API is NOT supported on iOS (all browsers
// use WebKit which doesn't implement it).
//
// Sync is handled in offline-context.tsx instead — it fires
// automatically when the agent opens the app with internet.
//
// This file handles basic app shell caching only.
// ============================================================

const CACHE_NAME = "deans-shipping-v1";

const APP_SHELL = [
  "/",
  "/passenger-booking",
  "/cargo-booking",
  "/vehicle-booking",
  "/manifest.json",
];

// Cache app shell on install
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(APP_SHELL).catch((err) => {
        // Don't fail install if some URLs aren't available
        console.warn("[SW] App shell cache partial failure:", err);
      });
    })
  );
  self.skipWaiting();
});

// Clean up old caches on activate
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// Serve from cache, fall back to network
self.addEventListener("fetch", (event) => {
  // Only handle GET requests — POST/PATCH go straight to network
  if (event.request.method !== "GET") return;

  // Don't intercept API calls — those go through IndexedDB queue
  if (event.request.url.includes("/api/")) return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      return cached || fetch(event.request);
    })
  );
});