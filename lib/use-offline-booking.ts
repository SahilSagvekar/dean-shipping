"use client";

// ============================================================
// useOfflineBooking
// ============================================================
// Drop-in hook for passenger, cargo, and vehicle booking forms.
// When online  → calls the real API as normal
// When offline → queues the request in IndexedDB, returns
//                a temporary invoice number to show the agent
// ============================================================

import { useCallback } from "react";
import { useAuth } from "./auth-context";
import { imageGetAll, imageDelete } from "./offline-db";
import { useOfflineContext } from "./offline-context";
import { toast } from "sonner";

interface SubmitOptions {
  url: string;
  body: object;
  displayLabel: string;  // shown in the sync queue UI e.g. "Passenger — John Smith"
  onSuccess?: (data: any) => void;
  onOfflineQueued?: (localInvoiceNo: string) => void;
}

export function useOfflineBooking() {
  const { apiFetch, token } = useAuth();
  const { isOnline, queueRequest } = useOfflineContext();

  const submit = useCallback(async (opts: SubmitOptions): Promise<void> => {
    if (isOnline) {
      // ── Normal online path ─────────────────────────────────
      const res = await apiFetch(opts.url, {
        method: "POST",
        body: JSON.stringify(opts.body),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error ?? `Request failed: ${res.status}`);
      }

      opts.onSuccess?.(data);

    } else {
      // ── Offline path — queue the request ──────────────────
      if (!token) {
        toast.error("Session expired. Please log in again when you have internet.");
        throw new Error("No auth token");
      }

      const { localInvoiceNo } = await queueRequest({
        url: opts.url,
        method: "POST",
        body: opts.body,
        displayLabel: opts.displayLabel,
        token,
      });

      opts.onOfflineQueued?.(localInvoiceNo);
    }
  }, [isOnline, apiFetch, token, queueRequest]);

  return { submit, isOnline };
}