"use client";

// ============================================================
// SYNC ENGINE — iOS Compatible
// ============================================================
// Fires when app comes back online.
// Flow per queue item:
//   1. Submit booking → get real bookingId
//   2. Fetch pending images from IndexedDB images store
//   3. Upload each image to Supabase via /api/upload
// ============================================================

import {
  queueGetPending, queueUpdate, queueDelete,
  imageGetAll, imageDelete,
  type QueuedRequest,
} from "./offline-db";

// ── Always use freshest token from localStorage ───────────────
function getFreshToken(fallback: string): string {
  try {
    return localStorage.getItem("token") ?? fallback;
  } catch {
    return fallback;
  }
}

function buildHeaders(queued: Record<string, string>): Record<string, string> {
  const fallback = queued["Authorization"]?.replace("Bearer ", "") ?? "";
  return { ...queued, "Authorization": `Bearer ${getFreshToken(fallback)}` };
}

export type SyncResult = {
  succeeded: number;
  failed: number;
  errors: Array<{ label: string; reason: string }>;
};

// ── Upload one offline image ──────────────────────────────────
async function uploadOfflineImage(
  image: import("./offline-db").OfflineImage,
  bookingId: string,
  token: string
): Promise<boolean> {
  try {
    console.log("[sync] Uploading image:", image.id, image.imageType, image.bookingType);

    // Convert base64 data URL to Blob without using fetch()
    // fetch() with data: URLs is unreliable on mobile
    let blob: Blob;
    try {
      const base64Data = image.base64.includes(",")
        ? image.base64.split(",")[1]
        : image.base64;
      const byteChars = atob(base64Data);
      const byteNumbers = new Array(byteChars.length);
      for (let i = 0; i < byteChars.length; i++) {
        byteNumbers[i] = byteChars.charCodeAt(i);
      }
      const byteArray = new Uint8Array(byteNumbers);
      blob = new Blob([byteArray], { type: image.mimeType });
    } catch (convErr) {
      console.warn("[sync] Base64 conversion failed:", convErr);
      return false;
    }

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
      console.log("[sync] Image uploaded successfully:", image.id);
      return true;
    }

    const errText = await uploadRes.text();
    console.warn("[sync] Image upload failed:", uploadRes.status, errText);
    return false;
  } catch (err) {
    console.warn("[sync] Image upload error:", err);
    return false;
  }
}

// ── Main sync ─────────────────────────────────────────────────
export async function runSync(): Promise<SyncResult> {
  const pending = await queueGetPending();
  const result: SyncResult = { succeeded: 0, failed: 0, errors: [] };

  console.log("[sync] Starting sync, pending items:", pending.length);

  const sorted = [...pending].sort((a, b) => a.timestamp - b.timestamp);

  // Load all offline images once — keyed by queueItemId
  let allOfflineImages: import("./offline-db").OfflineImage[] = [];
  try {
    allOfflineImages = await imageGetAll();
    console.log("[sync] Offline images in store:", allOfflineImages.length);
  } catch (err) {
    console.warn("[sync] Could not load offline images:", err);
  }

  for (const item of sorted) {
    await queueUpdate({ ...item, status: "SYNCING" });

    const queuedToken = item.headers?.["Authorization"]?.replace("Bearer ", "") ?? "";
    const token = getFreshToken(queuedToken);

    try {
      // ── Step 1: Submit booking ──────────────────────────────
      const freshHeaders = buildHeaders(item.headers);
      console.log("[sync] Submitting:", item.url, item.displayLabel);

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
          data?.invoice?.invoiceNo;

        const bookingId =
          data?.booking?.id ??
          data?.id;

        console.log("[sync] Booking created:", bookingId, realInvoiceNo);

        // ── Step 2: Upload images for this booking ────────────
        // Images stored in IndexedDB images store with bookingType matching
        // Try both: images attached to this queue item AND any in the store
        const itemImages = item.pendingImages ?? [];
        const storeImages = allOfflineImages.filter(
          img => !itemImages.find(i => i.id === img.id)
        );
        const imagesToUpload = [...itemImages, ...storeImages];

        console.log("[sync] Images to upload:", imagesToUpload.length);

        if (bookingId && imagesToUpload.length > 0) {
          for (const img of imagesToUpload) {
            const ok = await uploadOfflineImage(img, bookingId, token);
            if (ok) {
              try { await imageDelete(img.id); } catch { }
            }
          }
        }

        await queueUpdate({ ...item, status: "DONE", realInvoiceNo });
        result.succeeded++;
        setTimeout(() => queueDelete(item.id), 5000);

      } else if (res.status === 409 || res.status === 422) {
        let reason = "Conflict";
        try { const d = await res.json(); reason = d?.error ?? d?.message ?? reason; } catch { }
        await queueUpdate({ ...item, status: "FAILED", failReason: reason });
        result.failed++;
        result.errors.push({ label: item.displayLabel, reason });

      } else if (res.status === 401) {
        await queueUpdate({ ...item, status: "PENDING" });

      } else {
        let reason = `Server error ${res.status}`;
        try { const d = await res.json(); reason = d?.error ?? reason; } catch { }
        await queueUpdate({ ...item, status: "FAILED", failReason: reason });
        result.failed++;
        result.errors.push({ label: item.displayLabel, reason });
      }

    } catch (networkErr) {
      console.warn("[sync] Network error:", networkErr);
      await queueUpdate({ ...item, status: "PENDING" });
    }
  }

  console.log("[sync] Done:", result);
  return result;
}

export async function hasPendingItems(): Promise<boolean> {
  return (await queueGetPending()).length > 0;
}