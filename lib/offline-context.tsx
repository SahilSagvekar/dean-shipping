"use client";

// ============================================================
// OFFLINE CONTEXT
// ============================================================
// Wraps the dashboard layout. All pages consume this context
// to know if they're online and to queue requests.
//
// iOS NOTE: Background sync is not supported on iOS (all
// browsers use WebKit). Instead, sync fires automatically
// the moment the agent opens the app with internet.
// ============================================================

import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from "react";
import { useAuth } from "./auth-context";
import { useOffline, type UseOfflineReturn } from "@/lib/use-offline";
import { OfflineBanner } from "@/components/OfflineBanner";
import { runSync } from "@/lib/sync-engine";
import { queuePendingCount } from "@/lib/offline-db";

type OfflineContextType = UseOfflineReturn;

const OfflineContext = createContext<OfflineContextType>({
  isOnline: true,
  pendingCount: 0,
  cachedLocations: null,
  cachedVoyages: null,
  cachedPrices: null,
  cachedEquipment: null,
  cachedCustomCategories: null,
  cachedVat: 12,
  queueRequest: async () => ({ localInvoiceNo: "", localId: "" }),
  refreshCache: async () => {},
});

export function useOfflineContext() {
  return useContext(OfflineContext);
}

export function OfflineProvider({ children }: { children: ReactNode }) {
  const { apiFetch } = useAuth();
  const offline = useOffline(apiFetch);
  const [count, setCount] = useState(offline.pendingCount);
  const [isSyncing, setIsSyncing] = useState(false);

  useEffect(() => {
    setCount(offline.pendingCount);
  }, [offline.pendingCount]);

  // ── iOS manual sync trigger ───────────────────────────────
  // Fires the moment the app is opened with internet.
  // This is the iOS replacement for Background Sync API.
  useEffect(() => {
    if (!offline.isOnline) return;

    const triggerSync = async () => {
      const pending = await queuePendingCount();
      if (pending === 0 || isSyncing) return;

      setIsSyncing(true);
      try {
        await runSync();
        const newCount = await queuePendingCount();
        setCount(newCount);
      } catch (err) {
        console.warn("[offline-context] Sync failed:", err);
      } finally {
        setIsSyncing(false);
      }
    };

    // Small delay so the banner has time to render first
    const timer = setTimeout(triggerSync, 1000);
    return () => clearTimeout(timer);
  }, [offline.isOnline]);

  return (
    <OfflineContext.Provider value={{ ...offline, pendingCount: count }}>
      <div className="flex flex-col h-full">
        <OfflineBanner
          isOnline={offline.isOnline}
          pendingCount={count}
          onCountChange={setCount}
        />
        <div className="flex-1 overflow-auto">
          {children}
        </div>
      </div>
    </OfflineContext.Provider>
  );
}