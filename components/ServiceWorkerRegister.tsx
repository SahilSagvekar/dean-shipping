"use client";

// ============================================================
// SERVICE WORKER REGISTRATION
// ============================================================

import { useEffect } from "react";

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    // ── Chunk-load failure recovery ──────────────────────────
    // After a redeploy, a browser holding an old cached HTML page
    // may try to load JS chunks that no longer exist on the server.
    // This causes a blank/blink loop as React repeatedly fails to
    // hydrate. Detect that failure mode and force a clean reload.
    let reloadedOnce = false;
    const handleChunkError = (event: Event | PromiseRejectionEvent) => {
      const message =
        "reason" in event
          ? String((event as PromiseRejectionEvent).reason?.message || (event as PromiseRejectionEvent).reason)
          : String((event as ErrorEvent).message || "");

      const isChunkError =
        message.includes("ChunkLoadError") ||
        message.includes("Loading chunk") ||
        message.includes("Failed to fetch dynamically imported module");

      if (!isChunkError || reloadedOnce) return;
      reloadedOnce = true;

      console.warn("[SW] Chunk load failure detected — clearing caches and reloading.");

      const cleanup = async () => {
        try {
          if ("serviceWorker" in navigator) {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map((r) => r.unregister()));
          }
          if ("caches" in window) {
            const keys = await caches.keys();
            await Promise.all(keys.map((k) => caches.delete(k)));
          }
        } finally {
          window.location.reload();
        }
      };
      cleanup();
    };

    window.addEventListener("error", handleChunkError);
    window.addEventListener("unhandledrejection", handleChunkError);

    if (!("serviceWorker" in navigator)) {
      return () => {
        window.removeEventListener("error", handleChunkError);
        window.removeEventListener("unhandledrejection", handleChunkError);
      };
    }
    // Skip in dev — SW intercepts HMR/Fast Refresh and causes white-screen crashes
    if (process.env.NODE_ENV !== "production") {
      return () => {
        window.removeEventListener("error", handleChunkError);
        window.removeEventListener("unhandledrejection", handleChunkError);
      };
    }

    navigator.serviceWorker
      .register("/sw-custom.js")
      .then((reg) => {
        console.log("[SW] Registered:", reg.scope);

        // Force new SW to activate immediately
        if (reg.waiting) {
          reg.waiting.postMessage("SKIP_WAITING");
        }

        reg.addEventListener("updatefound", () => {
          const newWorker = reg.installing;
          if (!newWorker) return;
          newWorker.addEventListener("statechange", () => {
            if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
              newWorker.postMessage("SKIP_WAITING");
            }
          });
        });

        // Pre-warm cache by visiting key pages silently
        // Only in production — in dev this races with compilation and causes crashes
        if (reg.active && process.env.NODE_ENV === "production") {
          const pagesToWarm = [
            "/passenger-booking",
            "/cargo-booking", 
            "/vehicle-booking",
          ];
          pagesToWarm.forEach((path) => {
            fetch(path, { method: "GET", credentials: "same-origin" })
              .then(() => console.log("[SW] Warmed cache:", path))
              .catch(() => {});
          });
        }
      })
      .catch((err) => {
        console.warn("[SW] Registration failed:", err);
      });
  }, []);

  return null;
}