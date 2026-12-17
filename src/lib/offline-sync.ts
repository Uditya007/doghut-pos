import type { Order } from '../types';

/**
 * Adds or updates an offline order inside the pending sync queue,
 * deduplicating by `order.id` so subsequent edits or settlement replace older queued copies.
 */
export function enqueueOfflineOrder(queue: Order[], order: Order): Order[] {
  const offlineCopy: Order = {
    ...order,
    syncedWithServer: false,
    isOfflineCreated: order.isOfflineCreated ?? true,
  };
  const rest = queue.filter((q) => q.id !== offlineCopy.id);
  return [offlineCopy, ...rest];
}

/**
 * Removes only server-acknowledged order IDs from the pending offline queue.
 * Any order whose upload did not succeed stays safely in the queue for the next retry.
 */
export function reconcileSyncedQueue(queue: Order[], syncedIds: ReadonlySet<string>): Order[] {
  if (syncedIds.size === 0) return queue;
  return queue.filter((q) => !syncedIds.has(q.id));
}

export interface OfflineBatchSyncResult {
  syncedIds: string[];
  failedIds: string[];
  networkReachable: boolean;
}

/**
 * Uploads queued offline orders to the server endpoint and reports exact ACKs.
 */
export async function uploadOfflineQueue(
  queue: Order[],
  postFn: (orders: Order[]) => Promise<{ ok: boolean; syncedIds?: string[] }>
): Promise<OfflineBatchSyncResult> {
  if (queue.length === 0) {
    return { syncedIds: [], failedIds: [], networkReachable: true };
  }

  try {
    const res = await postFn(queue);
    if (!res.ok) {
      return {
        syncedIds: [],
        failedIds: queue.map((o) => o.id),
        networkReachable: false,
      };
    }

    const acked = new Set(res.syncedIds && res.syncedIds.length > 0 ? res.syncedIds : queue.map((o) => o.id));
    const syncedIds = queue.filter((o) => acked.has(o.id)).map((o) => o.id);
    const failedIds = queue.filter((o) => !acked.has(o.id)).map((o) => o.id);
    return { syncedIds, failedIds, networkReachable: true };
  } catch {
    return {
      syncedIds: [],
      failedIds: queue.map((o) => o.id),
      networkReachable: false,
    };
  }
}

const IDB_NAME = 'doghut_pos_offline_db';
const IDB_STORE = 'state_snapshots';
const IDB_KEY = 'primary_pos_state';

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/**
 * Mirrors the serialized POS state snapshot into IndexedDB on the PC/device
 * as durable backup storage alongside localStorage.
 */
export async function saveSnapshotToIndexedDB(rawJson: string): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put({ rawJson, savedAt: Date.now() }, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
  } finally {
    db.close();
  }
}

/**
 * Reads the persisted POS state snapshot from IndexedDB when available.
 */
export async function loadSnapshotFromIndexedDB(): Promise<string | null> {
  const db = await openOfflineDb();
  if (!db) return null;
  try {
    return await new Promise<string | null>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => {
        const record = req.result as { rawJson?: string } | undefined;
        resolve(typeof record?.rawJson === 'string' ? record.rawJson : null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  } finally {
    db.close();
  }
}
