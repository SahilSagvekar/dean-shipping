"use client";

// ============================================================
// OFFLINE BANNER
// ============================================================
// Shows at the top of every dashboard page when offline.
// When back online, auto-triggers the sync engine and shows
// success/failure results.
// ============================================================

import { useState, useEffect, useCallback } from "react";
import { WifiOff, Wifi, RefreshCw, AlertTriangle, Check, X, Clock } from "lucide-react";
import { queueGetAll, queuePendingCount } from "@/lib/offline-db";
import { runSync, type SyncResult } from "@/lib/sync-engine";
import type { QueuedRequest } from "@/lib/offline-db";

interface OfflineBannerProps {
  isOnline: boolean;
  pendingCount: number;
  onCountChange: (count: number) => void;
}

export function OfflineBanner({ isOnline, pendingCount, onCountChange }: OfflineBannerProps) {
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<SyncResult | null>(null);
  const [showQueue, setShowQueue] = useState(false);
  const [queueItems, setQueueItems] = useState<QueuedRequest[]>([]);
  const [justCameOnline, setJustCameOnline] = useState(false);

  // Auto-sync when we come back online
  useEffect(() => {
    if (isOnline && pendingCount > 0) {
      setJustCameOnline(true);
      const timer = setTimeout(() => {
        handleSync();
        setJustCameOnline(false);
      }, 1500); // Small delay so the banner has time to show
      return () => clearTimeout(timer);
    }
  }, [isOnline]);

  const handleSync = useCallback(async () => {
    setIsSyncing(true);
    setSyncResult(null);
    try {
      const result = await runSync();
      setSyncResult(result);
      const newCount = await queuePendingCount();
      onCountChange(newCount);
    } catch (err) {
      console.error("[sync] Failed:", err);
    } finally {
      setIsSyncing(false);
    }
  }, [onCountChange]);

  const loadQueue = useCallback(async () => {
    const items = await queueGetAll();
    setQueueItems(items.sort((a, b) => a.timestamp - b.timestamp));
  }, []);

  const toggleQueue = () => {
    if (!showQueue) loadQueue();
    setShowQueue(!showQueue);
  };

  // Nothing to show when online and no pending items and no sync result
  if (isOnline && pendingCount === 0 && !syncResult) return null;

  return (
    <div className="w-full z-40">
      {/* Main banner */}
      <div className={`px-4 py-3 flex items-center gap-3 text-white text-[13px] font-semibold transition-all ${
        !isOnline
          ? "bg-gray-800"
          : isSyncing
          ? "bg-[#132540]"
          : syncResult && syncResult.failed > 0
          ? "bg-amber-600"
          : syncResult && syncResult.succeeded > 0
          ? "bg-[#296341]"
          : "bg-[#132540]"
      }`}>
        {/* Icon */}
        <div className="flex-shrink-0">
          {!isOnline ? (
            <WifiOff className="w-4 h-4" />
          ) : isSyncing ? (
            <RefreshCw className="w-4 h-4 animate-spin" />
          ) : syncResult?.failed ? (
            <AlertTriangle className="w-4 h-4" />
          ) : (
            <Wifi className="w-4 h-4" />
          )}
        </div>

        {/* Message */}
        <span className="flex-1">
          {!isOnline ? (
            pendingCount > 0
              ? `You're offline — ${pendingCount} booking${pendingCount > 1 ? "s" : ""} queued, will sync when connected`
              : "You're offline — bookings will be queued until you reconnect"
          ) : isSyncing ? (
            "Syncing your offline bookings..."
          ) : syncResult ? (
            syncResult.failed > 0
              ? `Sync complete — ${syncResult.succeeded} succeeded, ${syncResult.failed} need attention`
              : `All ${syncResult.succeeded} booking${syncResult.succeeded > 1 ? "s" : ""} synced successfully`
          ) : justCameOnline ? (
            `Back online — syncing ${pendingCount} pending booking${pendingCount > 1 ? "s" : ""}...`
          ) : pendingCount > 0 ? (
            `${pendingCount} booking${pendingCount > 1 ? "s" : ""} waiting to sync`
          ) : null}
        </span>

        {/* Actions */}
        <div className="flex items-center gap-2 flex-shrink-0">
          {/* View queue button */}
          {(pendingCount > 0 || syncResult) && (
            <button
              onClick={toggleQueue}
              className="text-white/70 hover:text-white text-[12px] underline underline-offset-2 transition-colors"
            >
              {showQueue ? "Hide" : "View"} queue
            </button>
          )}

          {/* Manual sync button (online + pending) */}
          {isOnline && pendingCount > 0 && !isSyncing && (
            <button
              onClick={handleSync}
              className="flex items-center gap-1.5 bg-white/20 hover:bg-white/30 px-3 py-1 rounded-full text-[12px] transition-colors"
            >
              <RefreshCw className="w-3 h-3" />
              Sync now
            </button>
          )}

          {/* Dismiss sync result */}
          {syncResult && !isSyncing && (
            <button onClick={() => setSyncResult(null)} className="text-white/60 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Expandable queue list */}
      {showQueue && (
        <div className="bg-[#0d1a2e] border-b border-white/10 px-4 py-3 max-h-64 overflow-y-auto">
          {queueItems.length === 0 ? (
            <p className="text-white/50 text-[12px] text-center py-4">Queue is empty</p>
          ) : (
            <div className="space-y-2">
              {queueItems.map((item) => (
                <div key={item.id} className="flex items-start gap-3 text-[12px]">
                  {/* Status icon */}
                  <div className="mt-0.5 flex-shrink-0">
                    {item.status === "PENDING" && <Clock className="w-3.5 h-3.5 text-amber-400" />}
                    {item.status === "SYNCING" && <RefreshCw className="w-3.5 h-3.5 text-blue-400 animate-spin" />}
                    {item.status === "DONE" && <Check className="w-3.5 h-3.5 text-green-400" />}
                    {item.status === "FAILED" && <AlertTriangle className="w-3.5 h-3.5 text-red-400" />}
                  </div>

                  {/* Label + details */}
                  <div className="flex-1 min-w-0">
                    <p className="text-white font-medium truncate">{item.displayLabel}</p>
                    <div className="flex items-center gap-2 text-white/40 mt-0.5">
                      <span>
                        {item.realInvoiceNo
                          ? `Invoice: ${item.realInvoiceNo}`
                          : item.localInvoiceNo
                          ? `Ref: ${item.localInvoiceNo}`
                          : null}
                      </span>
                      {item.failReason && (
                        <span className="text-red-400">{item.failReason}</span>
                      )}
                      <span>{new Date(item.timestamp).toLocaleTimeString()}</span>
                    </div>
                  </div>

                  {/* Status badge */}
                  <span className={`flex-shrink-0 px-2 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wide ${
                    item.status === "PENDING" ? "bg-amber-400/20 text-amber-300"
                    : item.status === "SYNCING" ? "bg-blue-400/20 text-blue-300"
                    : item.status === "DONE" ? "bg-green-400/20 text-green-300"
                    : "bg-red-400/20 text-red-300"
                  }`}>
                    {item.status === "DONE" && item.realInvoiceNo ? "Synced" : item.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}