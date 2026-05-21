"use client";

import { useCallback } from "react";
import { useAuth } from "./auth-context";
import { imageGetAll, imageDelete } from "./offline-db";
import { useOfflineContext } from "./offline-context";
import { toast } from "sonner";

interface SubmitOptions {
  url: string;
  body: object;
  displayLabel: string;
  onSuccess?: (data: any) => void;
  onOfflineQueued?: (localInvoiceNo: string) => void;
}

export function useOfflineBooking() {
  const { apiFetch, token } = useAuth();
  const { isOnline, queueRequest } = useOfflineContext();

  const submit = useCallback(async (opts: SubmitOptions): Promise<void> => {
    if (isOnline) {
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
      if (!token) {
        toast.error("Session expired. Please log in again when you have internet.");
        throw new Error("No auth token");
      }

      // Grab any images stored in IndexedDB during this session
      const pendingImages = await imageGetAll();

      const { localInvoiceNo } = await queueRequest({
        url: opts.url,
        method: "POST",
        body: opts.body,
        displayLabel: opts.displayLabel,
        token,
        pendingImages,
      });

      // Clear image store — now attached to queue item
      for (const img of pendingImages) {
        await imageDelete(img.id);
      }

      opts.onOfflineQueued?.(localInvoiceNo);
    }
  }, [isOnline, apiFetch, token, queueRequest]);

  return { submit, isOnline };
}