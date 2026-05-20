"use client";

// ============================================================
// IMAGE HELPERS — client side
// ============================================================
// Converts File objects to base64 for offline storage.
// Compresses images in the browser before storing to keep
// IndexedDB usage low (phone photos can be 5-10MB).
// ============================================================

const MAX_DIMENSION = 1400;
const JPEG_QUALITY = 0.8;

/**
 * Compress an image File using canvas and return as base64 data URL.
 * Falls back to raw base64 if compression fails.
 */
export async function fileToBase64(file: File): Promise<string> {
  // PDFs — no compression, just base64
  if (file.type === "application/pdf") {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  // Images — compress via canvas
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);

      // Calculate dimensions
      let { width, height } = img;
      if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
        if (width > height) {
          height = Math.round((height * MAX_DIMENSION) / width);
          width = MAX_DIMENSION;
        } else {
          width = Math.round((width * MAX_DIMENSION) / height);
          height = MAX_DIMENSION;
        }
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        // Fallback to raw base64
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
        return;
      }

      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL("image/jpeg", JPEG_QUALITY));
    };

    img.onerror = () => {
      // Fallback to raw base64
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    };

    img.src = objectUrl;
  });
}

/**
 * Estimate the size of a base64 string in bytes.
 */
export function base64SizeBytes(base64: string): number {
  const base64Data = base64.split(",")[1] || base64;
  return Math.round((base64Data.length * 3) / 4);
}

/**
 * Format bytes as human readable string.
 */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}