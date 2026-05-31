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

export const STORE_CACHE = "cache";
export const STORE_QUEUE = "queue";
export const STORE_IMAGES = "images";

export type QueueStatus = "PENDING" | "SYNCING" | "DONE" | "FAILED";

export interface OfflineImage {
  id: string; imageType: string; bookingType: string; caption?: string;
  mimeType: string; fileName: string; base64: string; uploadedUrl?: string;
}

export interface QueuedRequest {
  id: string; timestamp: number; status: QueueStatus; failReason?: string;
  url: string; method: string; headers: Record<string, string>; body: string;
  displayLabel: string; localInvoiceNo?: string; realInvoiceNo?: string;
  pendingImages?: OfflineImage[];
}

export interface CachedLocation { id: string; code: string; name: string; }
export interface CachedVoyage {
  id: string; voyageNo: number; shipName: string; date: string; status: string;
  stops: Array<{ stopOrder: number; location: { id: string; code: string; name: string }; arrivalTime: string | null; departureTime: string | null; }>;
}
export interface CachedPrice {
  id: string; category: string; size: string; type: string | null; value: number;
  from: { code: string }; to: { code: string };
}
export interface CachedCustomCategory { id: string; name: string; icon?: string | null; }

export interface CachedEquipment {
  id: string; type: string; name: string; identifier?: string; status: string;
  location: { code: string; name: string };
}

// ── Vehicle waitlist item cached for offline use ──────────────
export interface CacheEntry<T> {
  data: T;
  cachedAt: number;
}

export interface CachedVehicle {
  id: string; invoiceNo?: string; registrationNo: string; ownerName: string;
  ownerEmail?: string; contactNo: string; vehicleType: string;
  fromLocation: string; toLocation: string; bookingDate: string;
  status: "PENDING" | "IN_DOCK" | "IN_TRANSIT" | "DELIVERED" | "CANCELLED";
  paymentStatus: "PAID" | "UNPAID" | "PARTIAL";
  totalAmount: number; notes?: string; createdAt: string;
  pickupSignature?: string; possessionPhotoUrl?: string; pickedUpAt?: string;
  isTrashed?: boolean; trashedAt?: string;
  _pendingAdd?: boolean; _pendingUpdate?: boolean;
}

// ── Delivery item cached for offline use ──────────────────────
export interface CachedDeliveryItem {
  id: string; type: "CARGO" | "PASSENGER"; invoiceNo: string; customerName: string;
  fromLocation: string; toLocation: string; service: string; summary: string;
  paymentStatus: string; totalAmount: number; voyageNo: number | null;
  voyageDate: string | null; voyageStatus: string | null; voyageId: string | null;
  deliverySignature: string | null; deliveryPhotoUrl: string | null;
  deliveredAt: string | null; deliveredById: string | null; createdAt: string;
  _pendingDelivery?: boolean;
}

// ── DB singleton ──────────────────────────────────────────────
let _db: IDBDatabase | null = null;

function openDB(): Promise<IDBDatabase> {
  if (_db) return Promise.resolve(_db);
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = (e.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_CACHE)) db.createObjectStore(STORE_CACHE);
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        const qs = db.createObjectStore(STORE_QUEUE, { keyPath: "id" });
        qs.createIndex("status", "status", { unique: false });
        qs.createIndex("timestamp", "timestamp", { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_IMAGES)) db.createObjectStore(STORE_IMAGES, { keyPath: "id" });
    };
    req.onsuccess = (e) => { _db = (e.target as IDBOpenDBRequest).result; resolve(_db!); };
    req.onerror = () => reject(req.error);
  });
}

function tx(store: string, mode: IDBTransactionMode) {
  return openDB().then((db) => { const t = db.transaction(store, mode); return t.objectStore(store); });
}

function promisify<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
}

export async function cacheSet(key: string, value: unknown): Promise<void> {
  const store = await tx(STORE_CACHE, "readwrite"); await promisify(store.put(value, key));
}
export async function cacheGet<T>(key: string): Promise<T | null> {
  const store = await tx(STORE_CACHE, "readonly"); const result = await promisify(store.get(key)); return (result as T) ?? null;
}

export async function queueAdd(item: QueuedRequest): Promise<void> {
  const store = await tx(STORE_QUEUE, "readwrite"); await promisify(store.add(item));
}
export async function queueGetAll(): Promise<QueuedRequest[]> {
  const store = await tx(STORE_QUEUE, "readonly"); return promisify(store.getAll());
}
export async function queueGetPending(): Promise<QueuedRequest[]> {
  const store = await tx(STORE_QUEUE, "readonly"); const index = store.index("status"); return promisify(index.getAll("PENDING"));
}
export async function queueUpdate(item: QueuedRequest): Promise<void> {
  const store = await tx(STORE_QUEUE, "readwrite"); await promisify(store.put(item));
}
export async function queueDelete(id: string): Promise<void> {
  const store = await tx(STORE_QUEUE, "readwrite"); await promisify(store.delete(id));
}
export async function queueClear(): Promise<void> {
  const store = await tx(STORE_QUEUE, "readwrite"); await promisify(store.clear());
}
export async function queuePendingCount(): Promise<number> {
  const pending = await queueGetPending(); return pending.length;
}

export async function imageAdd(image: OfflineImage): Promise<void> {
  const store = await tx(STORE_IMAGES, "readwrite"); await promisify(store.put(image));
}
export async function imageGetAll(): Promise<OfflineImage[]> {
  const store = await tx(STORE_IMAGES, "readonly"); return promisify(store.getAll());
}
export async function imageDelete(id: string): Promise<void> {
  const store = await tx(STORE_IMAGES, "readwrite"); await promisify(store.delete(id));
}

export function generateTempInvoiceNo(): string {
  return `TMP-${Math.floor(1000 + Math.random() * 9000)}`;
}
export function generateLocalId(): string {
  return `local-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}
