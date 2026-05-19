"use client";

// ============================================================
// SYNC ENGINE
// ============================================================
// Called when the app comes back online.
// Replays all PENDING queue items against the real API in order.
// Handles:
//   - Success → marks DONE, extracts real invoice number
//   - 409 conflict (overbooking etc) → marks FAILED with reason
//   - Network error → leaves as PENDING for next attempt
// ============================================================

import {
  queueGetPending, queueUpdate, queueDelete,
  type QueuedRequest,
} from "./offline-db";

export type SyncResult = {
  succeeded: number;
  failed: number;
  errors: Array<{ label: string; reason: string }>;
};

export async function runSync(): Promise<SyncResult> {
  const pending = await queueGetPending();

  const result: SyncResult = { succeeded: 0, failed: 0, errors: [] };

  // Sort by timestamp so older items go first
  const sorted = [...pending].sort((a, b) => a.timestamp - b.timestamp);

  for (const item of sorted) {
    // Mark as syncing
    await queueUpdate({ ...item, status: "SYNCING" });

    try {
      const res = await fetch(item.url, {
        method: item.method,
        headers: item.headers,
        body: item.body,
      });

      if (res.ok) {
        // Try to extract real invoice number from response
        let realInvoiceNo: string | undefined;
        try {
          const data = await res.json();
          realInvoiceNo =
            data?.booking?.invoiceNo ??
            data?.invoiceNo ??
            data?.invoice?.invoiceNo ??
            undefined;
        } catch { /* response not JSON */ }

        await queueUpdate({
          ...item,
          status: "DONE",
          realInvoiceNo,
        });

        result.succeeded++;

        // Clean up DONE items after a short delay (keep for UI display)
        setTimeout(() => queueDelete(item.id), 5000);

      } else if (res.status === 409 || res.status === 422) {
        // Conflict — e.g. voyage full, duplicate booking
        let reason = "Conflict";
        try {
          const data = await res.json();
          reason = data?.error ?? data?.message ?? `HTTP ${res.status}`;
        } catch { }

        await queueUpdate({ ...item, status: "FAILED", failReason: reason });
        result.failed++;
        result.errors.push({ label: item.displayLabel, reason });

      } else if (res.status === 401) {
        // Token expired — leave PENDING, user needs to re-login
        await queueUpdate({ ...item, status: "PENDING" });

      } else {
        // Other server error — mark failed
        let reason = `Server error ${res.status}`;
        try {
          const data = await res.json();
          reason = data?.error ?? reason;
        } catch { }

        await queueUpdate({ ...item, status: "FAILED", failReason: reason });
        result.failed++;
        result.errors.push({ label: item.displayLabel, reason });
      }

    } catch (networkErr) {
      // Network error — leave as PENDING for next attempt
      await queueUpdate({ ...item, status: "PENDING" });
    }
  }

  return result;
}

// ── Lightweight check: any pending items? ─────────────────────
export async function hasPendingItems(): Promise<boolean> {
  const pending = await queueGetPending();
  return pending.length > 0;
}