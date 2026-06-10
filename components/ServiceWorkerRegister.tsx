"use client";

// ============================================================
// SERVICE WORKER REGISTRATION
// ============================================================

import { useEffect } from "react";

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;
    // Skip in dev — SW intercepts HMR/Fast Refresh and causes white-screen crashes
    if (process.env.NODE_ENV !== "production") return;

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