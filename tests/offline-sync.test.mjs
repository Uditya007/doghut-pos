import test from 'node:test';
import assert from 'node:assert/strict';
import {
  enqueueOfflineOrder,
  reconcileSyncedQueue,
  uploadOfflineQueue,
} from '../src/lib/offline-sync.ts';

function makeOfflineOrder(id, status = 'PLACED', finalTotal = 120) {
  return {
    id,
    outletId: 'out-indiranagar-01',
    orderNumber: id.toUpperCase(),
    orderType: 'COUNTER',
    status,
    items: [],
    subtotal: finalTotal,
    itemDiscountTotal: 0,
    billDiscountAmount: 0,
    netAmount: finalTotal,
    cgst: 0,
    sgst: 0,
    igst: 0,
    totalTax: 0,
    serviceCharge: 0,
    packagingCharge: 0,
    deliveryCharge: 0,
    roundOff: 0,
    finalTotal,
    payments: [],
    isPaid: status === 'COMPLETED',
    kots: [],
    createdAt: '2026-12-17T12:00:00.000Z',
    updatedAt: '2026-12-17T12:00:00.000Z',
  };
}

test('Offline queue deduplicates edits, retains unacked orders on network outage, and syncs on reconnect', async () => {
  // 1. Place order offline, then settle it offline -> queue holds only latest settled snapshot
  let queue = enqueueOfflineOrder([], makeOfflineOrder('ord-off-1', 'PLACED', 120));
  queue = enqueueOfflineOrder(queue, makeOfflineOrder('ord-off-1', 'COMPLETED', 120));
  queue = enqueueOfflineOrder(queue, makeOfflineOrder('ord-off-2', 'COMPLETED', 240));

  assert.equal(queue.length, 2);
  assert.equal(queue.find((o) => o.id === 'ord-off-1')?.status, 'COMPLETED');
  assert.equal(queue.every((o) => o.syncedWithServer === false), true);

  // 2. Network still unreachable -> queue stays intact (zero data loss)
  const failedSync = await uploadOfflineQueue(queue, async () => {
    throw new Error('Failed to fetch');
  });
  assert.equal(failedSync.networkReachable, false);
  assert.equal(failedSync.syncedIds.length, 0);
  queue = reconcileSyncedQueue(queue, new Set(failedSync.syncedIds));
  assert.equal(queue.length, 2);

  // 3. Partial ACK on reconnect -> only ACKed order removed, remaining order retained
  const partialSync = await uploadOfflineQueue(queue, async () => ({
    ok: true,
    syncedIds: ['ord-off-1'],
  }));
  assert.equal(partialSync.networkReachable, true);
  assert.deepEqual(partialSync.syncedIds, ['ord-off-1']);
  queue = reconcileSyncedQueue(queue, new Set(partialSync.syncedIds));
  assert.deepEqual(
    queue.map((o) => o.id),
    ['ord-off-2']
  );

  // 4. Final ACK -> queue completely drained
  const finalSync = await uploadOfflineQueue(queue, async (batch) => ({
    ok: true,
    syncedIds: batch.map((o) => o.id),
  }));
  queue = reconcileSyncedQueue(queue, new Set(finalSync.syncedIds));
  assert.equal(queue.length, 0);
});
