// ============================================================
// OFFLINE DATABASE (IndexedDB)
// ============================================================
// Two stores:
//   "cache"  → read-only reference data (prices, locations,
//               voyages, equipment) fetched while online
//   "queue"  → pending write requests to replay when online
// ============================================================

export const DB_NAME = "deans-shipping-offline";
export const DB_VERSION = 2;

// ── Store names ──────────────────────────────────────────────
export const STORE_CACHE = "cache";
export const STORE_QUEUE = "queue";
export const STORE_IMAGES = "images";

// ── Queue item status ─────────────────────────────────────────
export type QueueStatus = "PENDING" | "SYNCING" | "DONE" | "FAILED";

// ── A stored image waiting to be uploaded ────────────────────
export interface OfflineImage {
  id: string;               // matches the local queue item id
  imageType: string;        // "CONTAINER" | "USER_DOCUMENT" etc
  bookingType: string;      // "cargo" | "passenger"
  caption?: string;
  mimeType: string;         // "image/jpeg" etc
  fileName: string;
  base64: string;           // full base64 data URL e.g. "data:image/jpeg;base64,..."
  uploadedUrl?: string;     // set after successful upload during sync
}

// ── A single queued request ───────────────────────────────────
export interface QueuedRequest {
  id: string;               // local UUID
  timestamp: number;
  status: QueueStatus;
  failReason?: string;

  // The HTTP request to replay
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string;             // JSON string

  // Human-readable label shown in the sync UI
  displayLabel: string;

  // Temporary invoice number shown to agent while offline
  localInvoiceNo?: string;

  // After successful sync, server assigns real invoice no
  realInvoiceNo?: string;

  // Images to upload during sync (stored as base64 offline)
  pendingImages?: OfflineImage[];
}

// ── Reference data shapes (what we cache) ────────────────────
export interface CachedLocation { id: string; code: string; name: string; }
export interface CachedVoyage {
  id: string; voyageNo: number; shipName: string;
  date: string; status: string;
  stops: Array<{ stopOrder: number; location: { id: string; code: string; name: string }; arrivalTime: string | null; departureTime: string | null; }>;
}
export interface CachedPrice {
  id: string; category: string; size: string;
  type: string | null; value: number;
  from: { code: string }; to: { code: string };
}
export interface CachedCustomCategory {
  id: string; name: string; icon?: string | null;
}

export interface CachedEquipment {
  id: string; type: string; name: string;
  identifier?: string; status: string;
  location: { code: string; name: string };
}

// ── DB singleton ──────────────────────────────────────────────
let _db: IDBDatabase | null = null;

function openDB(): Promise<IDBDatabase> {
  if (_db) return Promise.resolve(_db);

  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (e) => {
      const db = (e.target as IDBOpenDBRequest).result;

      // Cache store — keyed by arbitrary string (e.g. "locations", "voyages")
      if (!db.objectStoreNames.contains(STORE_CACHE)) {
        db.createObjectStore(STORE_CACHE);
      }

      // Queue store — keyed by QueuedRequest.id
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        const qs = db.createObjectStore(STORE_QUEUE, { keyPath: "id" });
        qs.createIndex("status", "status", { unique: false });
        qs.createIndex("timestamp", "timestamp", { unique: false });
      }

      // Images store — keyed by OfflineImage.id (matches queue item id)
      if (!db.objectStoreNames.contains(STORE_IMAGES)) {
        db.createObjectStore(STORE_IMAGES, { keyPath: "id" });
      }
    };

    req.onsuccess = (e) => {
      _db = (e.target as IDBOpenDBRequest).result;
      resolve(_db!);
    };

    req.onerror = () => reject(req.error);
  });
}

// ── Generic helpers ───────────────────────────────────────────

function tx(store: string, mode: IDBTransactionMode) {
  return openDB().then((db) => {
    const t = db.transaction(store, mode);
    return t.objectStore(store);
  });
}

function promisify<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((res, rej) => {
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}

// ── CACHE store API ───────────────────────────────────────────

export async function cacheSet(key: string, value: unknown): Promise<void> {
  const store = await tx(STORE_CACHE, "readwrite");
  await promisify(store.put(value, key));
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  const store = await tx(STORE_CACHE, "readonly");
  const result = await promisify(store.get(key));
  return (result as T) ?? null;
}

// ── QUEUE store API ───────────────────────────────────────────

export async function queueAdd(item: QueuedRequest): Promise<void> {
  const store = await tx(STORE_QUEUE, "readwrite");
  await promisify(store.add(item));
}

export async function queueGetAll(): Promise<QueuedRequest[]> {
  const store = await tx(STORE_QUEUE, "readonly");
  return promisify(store.getAll());
}

export async function queueGetPending(): Promise<QueuedRequest[]> {
  const store = await tx(STORE_QUEUE, "readonly");
  const index = store.index("status");
  return promisify(index.getAll("PENDING"));
}

export async function queueUpdate(item: QueuedRequest): Promise<void> {
  const store = await tx(STORE_QUEUE, "readwrite");
  await promisify(store.put(item));
}

export async function queueDelete(id: string): Promise<void> {
  const store = await tx(STORE_QUEUE, "readwrite");
  await promisify(store.delete(id));
}

export async function queueClear(): Promise<void> {
  const store = await tx(STORE_QUEUE, "readwrite");
  await promisify(store.clear());
}

// ── Convenience: count pending items ─────────────────────────
export async function queuePendingCount(): Promise<number> {
  const pending = await queueGetPending();
  return pending.length;
}

// ── IMAGE store API ─────────────────────────────────────────────

export async function imageAdd(image: OfflineImage): Promise<void> {
  const store = await tx(STORE_IMAGES, "readwrite");
  await promisify(store.put(image));
}

export async function imageGetAll(): Promise<OfflineImage[]> {
  const store = await tx(STORE_IMAGES, "readonly");
  return promisify(store.getAll());
}

export async function imageDelete(id: string): Promise<void> {
  const store = await tx(STORE_IMAGES, "readwrite");
  await promisify(store.delete(id));
}

// ── Generate a local temporary invoice number ─────────────────
export function generateTempInvoiceNo(): string {
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `TMP-${rand}`;
}

// ── Generate a local UUID for queue items ─────────────────────
export function generateLocalId(): string {
  return `local-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}