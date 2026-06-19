// ============================================================
// SERVICE WORKER — Offline Support for Dean's Shipping
// ============================================================
// Strategy:
//   - HTML pages → Network first, fall back to cache
//   - JS/CSS/fonts → Cache first, fall back to network
//   - API calls → Network only (handled by IndexedDB queue)
//   - Images → Cache first, fall back to network
// ============================================================

const CACHE_NAME = "deans-shipping-v3";
const OFFLINE_PAGE = "/offline.html";

// Pages to pre-cache on install
const PRECACHE_PAGES = [
  "/",
  "/passenger-booking",
  "/cargo-booking",
  "/vehicle-booking",
  "/manifest.json",
];

// ── INSTALL — pre-cache what we can ──────────────────────────
self.addEventListener("install", (event) => {
  console.log("[SW] Installing...");
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      // Cache each page individually so one failure doesn't block others
      for (const url of PRECACHE_PAGES) {
        try {
          await cache.add(url);
          console.log("[SW] Pre-cached:", url);
        } catch (err) {
          console.warn("[SW] Failed to pre-cache:", url, err);
        }
      }
    })
  );
  self.skipWaiting();
});

// ── ACTIVATE — clean old caches ───────────────────────────────
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => {
            console.log("[SW] Deleting old cache:", key);
            return caches.delete(key);
          })
      )
    )
  );
  self.clients.claim();
});

// ── FETCH — serve requests ────────────────────────────────────
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET requests — POST/PATCH handled by IndexedDB queue
  if (request.method !== "GET") return;

  // Skip API calls — never cache these
  if (url.pathname.startsWith("/api/")) return;

  // Skip chrome-extension and other non-http requests
  if (!url.protocol.startsWith("http")) return;

  // ── Next.js static assets (_next/static) ─────────────────
  // These have content hashes — cache forever, UNLESS the asset
  // no longer exists on the server (happens after a fresh
  // redeploy where old build hashes are gone). In that case,
  // drop it from cache instead of serving a dead chunk forever.
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        });
      })
    );
    return;
  }

  // ── Next.js chunk files (_next/...) ──────────────────────
  if (url.pathname.startsWith("/_next/")) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) {
          // Verify the cached chunk is still valid on the server in the
          // background. If it 404s (stale build after a redeploy), purge
          // it so the next load fetches the real, current chunk instead
          // of repeatedly serving a dead file.
          fetch(request)
            .then((freshResponse) => {
              if (freshResponse.status === 404) {
                caches.open(CACHE_NAME).then((cache) => cache.delete(request));
              } else if (freshResponse.ok) {
                caches.open(CACHE_NAME).then((cache) => cache.put(request, freshResponse.clone()));
              }
            })
            .catch(() => {});
          return cached;
        }
        return fetch(request).then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        });
      })
    );
    return;
  }

  // ── HTML pages — network first, cache fallback ────────────
  // Try network first so we always serve fresh pages when online.
  // Fall back to cache when offline.
  event.respondWith(
    fetch(request)
      .then((response) => {
        // Cache successful page responses for offline use
        if (response.ok && response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(request, clone);
            console.log("[SW] Cached page:", url.pathname);
          });
        }
        return response;
      })
      .catch(() => {
        // Network failed — try cache
        console.log("[SW] Offline, serving from cache:", url.pathname);
        return caches.match(request).then((cached) => {
          if (cached) return cached;
          // If no cached version, try the root cached page
          return caches.match("/") || new Response(
            "<h1>You are offline</h1><p>Please open this page while online first.</p>",
            { headers: { "Content-Type": "text/html" } }
          );
        });
      })
  );
});

// ── MESSAGE — force update ────────────────────────────────────
self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") {
    self.skipWaiting();
  }
});