"use client";

// ============================================================
// SYNC ENGINE
// ============================================================
// Called when the app comes back online.
// For each PENDING queue item:
//   1. Upload any pending images to Supabase Storage first
//   2. Replay the API request with real image URLs
//   3. Handle success / conflict / failure
// ============================================================

import {
  queueGetPending, queueUpdate, queueDelete,
  imageGetAll, imageDelete,
  type QueuedRequest, type OfflineImage,
} from "./offline-db";

// ── Always use the freshest token from localStorage ───────────
// This ensures sync works even if user logged out and back in
// since the bookings were queued.
function getFreshToken(fallbackFromQueue: string): string {
  try {
    const stored = localStorage.getItem("token");
    return stored ?? fallbackFromQueue;
  } catch {
    return fallbackFromQueue;
  }
}

// ── Build fresh headers with current token ────────────────────
function buildHeaders(queuedHeaders: Record<string, string>): Record<string, string> {
  const fallback = queuedHeaders["Authorization"]?.replace("Bearer ", "") ?? "";
  const freshToken = getFreshToken(fallback);
  return {
    ...queuedHeaders,
    "Authorization": `Bearer ${freshToken}`,
  };
}

export type SyncResult = {
  succeeded: number;
  failed: number;
  errors: Array<{ label: string; reason: string }>;
};

// ── Upload a single offline image to Supabase via /api/upload ─
async function uploadOfflineImage(
  image: OfflineImage,
  bookingId: string,
  token: string
): Promise<string | null> {
  try {
    // Convert base64 data URL to blob
    const res = await fetch(image.base64);
    const blob = await res.blob();
    const file = new File([blob], image.fileName, { type: image.mimeType });

    const formData = new FormData();
    formData.append("file", file);
    formData.append("bookingId", bookingId);
    formData.append("bookingType", image.bookingType);
    formData.append("imageType", image.imageType);
    if (image.caption) formData.append("caption", image.caption);

    const uploadRes = await fetch("/api/upload", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });

    if (uploadRes.ok) {
      const data = await uploadRes.json();
      return data.url as string;
    }

    console.warn("[sync] Image upload failed:", await uploadRes.text());
    return null;
  } catch (err) {
    console.warn("[sync] Image upload error:", err);
    return null;
  }
}

// ── Main sync function ────────────────────────────────────────
export async function runSync(): Promise<SyncResult> {
  const pending = await queueGetPending();
  const result: SyncResult = { succeeded: 0, failed: 0, errors: [] };

  // Sort oldest first
  const sorted = [...pending].sort((a, b) => a.timestamp - b.timestamp);

  for (const item of sorted) {
    await queueUpdate({ ...item, status: "SYNCING" });

    try {
      // ── Step 1: Upload any pending images first ─────────────
      const queuedToken = item.headers?.["Authorization"]?.replace("Bearer ", "") ?? "";
      const token = getFreshToken(queuedToken);
      let bodyObj: any = {};

      try { bodyObj = JSON.parse(item.body); } catch { /* non-JSON body */ }

      if (item.pendingImages && item.pendingImages.length > 0) {
        // We need the real bookingId — submit booking first without images,
        // then upload images with the returned bookingId.
        // So images are uploaded in Step 2 after we get the booking response.
      }

      // ── Step 2: Submit the booking (with fresh token) ────
      const freshHeaders = buildHeaders(item.headers);
      const res = await fetch(item.url, {
        method: item.method,
        headers: freshHeaders,
        body: item.body,
      });

      if (res.ok) {
        const data = await res.json();

        const realInvoiceNo =
          data?.booking?.invoiceNo ??
          data?.invoiceNo ??
          data?.invoice?.invoiceNo ??
          undefined;

        const bookingId =
          data?.booking?.id ??
          data?.id ??
          undefined;

        // ── Step 3: Upload images now that we have bookingId ──
        if (bookingId && item.pendingImages && item.pendingImages.length > 0) {
          for (const img of item.pendingImages) {
            await uploadOfflineImage(img, bookingId, token);
            await imageDelete(img.id);
          }
        }

        await queueUpdate({ ...item, status: "DONE", realInvoiceNo });
        result.succeeded++;

        // Clean up after 5 seconds
        setTimeout(() => queueDelete(item.id), 5000);

      } else if (res.status === 409 || res.status === 422) {
        let reason = "Conflict";
        try {
          const data = await res.json();
          reason = data?.error ?? data?.message ?? `HTTP ${res.status}`;
        } catch { }
        await queueUpdate({ ...item, status: "FAILED", failReason: reason });
        result.failed++;
        result.errors.push({ label: item.displayLabel, reason });

      } else if (res.status === 401) {
        // Token expired — leave as PENDING
        await queueUpdate({ ...item, status: "PENDING" });

      } else {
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

export async function hasPendingItems(): Promise<boolean> {
  const pending = await queueGetPending();
  return pending.length > 0;
}