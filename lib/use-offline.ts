"use client";

// ============================================================
// useOffline — React hook for offline awareness
// ============================================================
// Responsibilities:
//   1. Track navigator.onLine state
//   2. Pre-fetch and cache reference data when online
//   3. Expose queueRequest() to submit writes offline
//   4. Expose pendingCount so UI can show sync badge
// ============================================================

import { useState, useEffect, useCallback } from "react";
import {
  cacheSet, cacheGet, queueAdd, queuePendingCount,
  generateLocalId, generateTempInvoiceNo,
  type QueuedRequest, type CachedLocation,
  type CachedVoyage, type CachedPrice, type CachedEquipment,
  type CachedCustomCategory,
} from "./offline-db";

// ── Cache TTL: 30 minutes ─────────────────────────────────────
const CACHE_TTL_MS = 30 * 60 * 1000;

interface CacheEntry<T> {
  data: T;
  cachedAt: number;
}

function isFresh(entry: CacheEntry<unknown> | null): boolean {
  if (!entry) return false;
  return Date.now() - entry.cachedAt < CACHE_TTL_MS;
}

// ── Hook return shape ─────────────────────────────────────────
export interface UseOfflineReturn {
  isOnline: boolean;
  pendingCount: number;

  // Reference data (null while loading)
  cachedLocations: CachedLocation[] | null;
  cachedVoyages: CachedVoyage[] | null;
  cachedPrices: CachedPrice[] | null;
  cachedEquipment: CachedEquipment[] | null;
  cachedCustomCategories: CachedCustomCategory[] | null;
  cachedVat: number;

  // Queue a write request for offline replay
  queueRequest: (opts: {
    url: string;
    method: string;
    body: object;
    displayLabel: string;
    token: string;
    pendingImages?: import('./offline-db').OfflineImage[];
  }) => Promise<{ localInvoiceNo: string; localId: string }>;

  // Manually refresh the reference data cache
  refreshCache: (apiFetch: (url: string) => Promise<Response>) => Promise<void>;
}

export function useOffline(
  apiFetch?: (url: string, opts?: RequestInit) => Promise<Response>
): UseOfflineReturn {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [pendingCount, setPendingCount] = useState(0);
  const [cachedLocations, setCachedLocations] = useState<CachedLocation[] | null>(null);
  const [cachedVoyages, setCachedVoyages] = useState<CachedVoyage[] | null>(null);
  const [cachedPrices, setCachedPrices] = useState<CachedPrice[] | null>(null);
  const [cachedEquipment, setCachedEquipment] = useState<CachedEquipment[] | null>(null);
  const [cachedCustomCategories, setCachedCustomCategories] = useState<CachedCustomCategory[] | null>(null);
  const [cachedVat, setCachedVat] = useState<number>(12);

  // ── Online/offline event listeners ───────────────────────────
  useEffect(() => {
    let offlineTimer: ReturnType<typeof setTimeout> | null = null;

    const goOnline = () => {
      // Cancel any pending "go offline" — browser fires spurious offline
      // events on tab switch, mobile radio sleep, etc.
      if (offlineTimer) {
        clearTimeout(offlineTimer);
        offlineTimer = null;
      }
      setIsOnline(true);
    };

    const goOffline = () => {
      // Debounce: only mark offline after 2 s of sustained disconnection.
      // This prevents tab-switching flickers from triggering cache refreshes
      // or (indirectly) auto-logout via stale apiFetch calls.
      offlineTimer = setTimeout(() => {
        // Double-check the real state before committing
        if (!navigator.onLine) {
          setIsOnline(false);
        }
        offlineTimer = null;
      }, 2000);
    };

    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
      if (offlineTimer) clearTimeout(offlineTimer);
    };
  }, []);

  // ── Poll pending count every 5s ───────────────────────────────
  useEffect(() => {
    const refresh = async () => {
      try {
        const count = await queuePendingCount();
        setPendingCount(count);
      } catch { /* IndexedDB not available */ }
    };
    refresh();
    const interval = setInterval(refresh, 5000);
    return () => clearInterval(interval);
  }, []);

  // ── Load cached data from IndexedDB on mount ──────────────────
  useEffect(() => {
    (async () => {
      try {
        const [locs, voyages, prices, equip, cats, vatEntry] = await Promise.all([
          cacheGet<CacheEntry<CachedLocation[]>>("locations"),
          cacheGet<CacheEntry<CachedVoyage[]>>("voyages"),
          cacheGet<CacheEntry<CachedPrice[]>>("prices"),
          cacheGet<CacheEntry<CachedEquipment[]>>("equipment"),
          cacheGet<CacheEntry<CachedCustomCategory[]>>("customCategories"),
          cacheGet<CacheEntry<number>>("globalVat"),
        ]);
        if (locs?.data) setCachedLocations(locs.data);
        if (voyages?.data) setCachedVoyages(voyages.data);
        if (prices?.data) setCachedPrices(prices.data);
        if (equip?.data) setCachedEquipment(equip.data);
        if (cats?.data) setCachedCustomCategories(cats.data);
        if (vatEntry?.data !== undefined) setCachedVat(vatEntry.data);
      } catch { /* IndexedDB not available in SSR */ }
    })();
  }, []);

  // ── Fetch and cache reference data ───────────────────────────
  const refreshCache = useCallback(async (
    fetch: (url: string) => Promise<Response>
  ) => {
    if (typeof window === "undefined") return;

    try {
      const [locsEntry, voyagesEntry, pricesEntry, equipEntry] = await Promise.all([
        cacheGet<CacheEntry<CachedLocation[]>>("locations"),
        cacheGet<CacheEntry<CachedVoyage[]>>("voyages"),
        cacheGet<CacheEntry<CachedPrice[]>>("prices"),
        cacheGet<CacheEntry<CachedEquipment[]>>("equipment"),
      ]);

      // Fetch locations if stale
      if (!isFresh(locsEntry)) {
        const res = await fetch("/api/locations");
        if (res.ok) {
          const { locations } = await res.json();
          const entry: CacheEntry<CachedLocation[]> = { data: locations, cachedAt: Date.now() };
          await cacheSet("locations", entry);
          setCachedLocations(locations);
        }
      } else {
        setCachedLocations(locsEntry!.data);
      }

      // Fetch upcoming voyages if stale
      if (!isFresh(voyagesEntry)) {
        const res = await fetch("/api/voyages?status=SCHEDULED&limit=50");
        if (res.ok) {
          const { voyages } = await res.json();
          const entry: CacheEntry<CachedVoyage[]> = { data: voyages, cachedAt: Date.now() };
          await cacheSet("voyages", entry);
          setCachedVoyages(voyages);
        }
      } else {
        setCachedVoyages(voyagesEntry!.data);
      }

      // Fetch prices if stale (all active prices, no pagination)
      if (!isFresh(pricesEntry)) {
        const res = await fetch("/api/prices?limit=500");
        if (res.ok) {
          const { prices } = await res.json();
          const entry: CacheEntry<CachedPrice[]> = { data: prices, cachedAt: Date.now() };
          await cacheSet("prices", entry);
          setCachedPrices(prices);
        }
      } else {
        setCachedPrices(pricesEntry!.data);
      }

      // Fetch equipment if stale
      if (!isFresh(equipEntry)) {
        const res = await fetch("/api/equipment?limit=200");
        if (res.ok) {
          const { equipment } = await res.json();
          const entry: CacheEntry<CachedEquipment[]> = { data: equipment, cachedAt: Date.now() };
          await cacheSet("equipment", entry);
          setCachedEquipment(equipment);
        }
      } else {
        setCachedEquipment(equipEntry!.data);
      }

      // Fetch custom categories
      const catsEntry = await cacheGet<CacheEntry<CachedCustomCategory[]>>("customCategories");
      if (!isFresh(catsEntry)) {
        const res = await fetch("/api/custom-categories");
        if (res.ok) {
          const { categories } = await res.json();
          const entry: CacheEntry<CachedCustomCategory[]> = { data: categories, cachedAt: Date.now() };
          await cacheSet("customCategories", entry);
          setCachedCustomCategories(categories);
        }
      } else {
        setCachedCustomCategories(catsEntry!.data);
      }

      // Fetch global VAT
      const vatCacheEntry = await cacheGet<CacheEntry<number>>("globalVat");
      if (!isFresh(vatCacheEntry)) {
        const res = await fetch("/api/vat");
        if (res.ok) {
          const { vat } = await res.json();
          const entry: CacheEntry<number> = { data: vat, cachedAt: Date.now() };
          await cacheSet("globalVat", entry);
          setCachedVat(vat);
        }
      } else {
        setCachedVat(vatCacheEntry!.data);
      }
    } catch (err) {
      console.warn("[offline] Cache refresh failed:", err);
    }
  }, []);

  // ── Auto-refresh cache when we come online ────────────────────
  useEffect(() => {
    if (isOnline && apiFetch) {
      refreshCache(apiFetch).catch(console.warn);
    }
  }, [isOnline, apiFetch, refreshCache]);

  // ── Queue a write request ─────────────────────────────────────
  const queueRequest = useCallback(async (opts: {
    url: string;
    method: string;
    body: object;
    displayLabel: string;
    token: string;
    pendingImages?: import('./offline-db').OfflineImage[];
  }): Promise<{ localInvoiceNo: string; localId: string }> => {
    const localId = generateLocalId();
    const localInvoiceNo = generateTempInvoiceNo();

    const item: QueuedRequest = {
      id: localId,
      timestamp: Date.now(),
      status: "PENDING",
      url: opts.url,
      method: opts.method,
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${opts.token}`,
      },
      body: JSON.stringify(opts.body),
      displayLabel: opts.displayLabel,
      localInvoiceNo,
      pendingImages: opts.pendingImages ?? [],
    };

    await queueAdd(item);

    // Update count immediately
    const count = await queuePendingCount();
    setPendingCount(count);

    // Register background sync if supported (Chrome)
    if ("serviceWorker" in navigator && "SyncManager" in window) {
      const reg = await navigator.serviceWorker.ready;
      try {
        await (reg as any).sync.register("offline-queue-sync");
      } catch {
        // Background sync not available, sync will happen on next page load
      }
    }

    return { localInvoiceNo, localId };
  }, []);

  return {
    isOnline,
    pendingCount,
    cachedLocations,
    cachedVoyages,
    cachedPrices,
    cachedEquipment,
    cachedCustomCategories,
    cachedVat,
    queueRequest,
    refreshCache,
  };
}