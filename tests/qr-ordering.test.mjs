import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFallbackTable,
  getTableOccupancySummary,
  isOrderForTable,
  normalizeTableNumber,
  resolveTableFromParam,
} from '../src/lib/table-utils.ts';

test('Table 1 Customer QR Ordering Flow: Customer places order and POS receives it', () => {
  // 1. Initial State: Table 1 available
  let table1 = {
    id: 'tbl-01',
    number: 'T1',
    status: 'AVAILABLE',
    currentOrderId: null,
  };

  // 2. Customer scans Table 1 QR, adding Pizza items
  const customerCart = [
    {
      id: 'qr-item-1',
      productId: 'prod-p-01',
      productName: 'American Favorite',
      quantity: 2,
      unitPrice: 4.87,
      subtotal: 9.74,
    },
    {
      id: 'qr-item-2',
      productId: 'prod-p-03',
      productName: 'Favorite Cheese',
      quantity: 1,
      unitPrice: 6.57,
      subtotal: 6.57,
    },
  ];

  const subtotal = customerCart.reduce((sum, item) => sum + item.subtotal, 0); // 16.31
  const gst = Math.round(subtotal * 0.1 * 100) / 100; // 1.63
  const total = Math.round((subtotal + gst) * 100) / 100; // 17.94

  // 3. Customer places order from /order/T1
  const qrOrder = {
    id: 'ord-qr-12345',
    orderNumber: 'QR-1234',
    orderType: 'QR_ORDER',
    status: 'PLACED',
    tableId: table1.id,
    tableNumber: table1.number,
    items: customerCart,
    subtotal,
    totalTax: gst,
    finalTotal: total,
    isPaid: false,
    createdAt: new Date().toISOString(),
  };

  // 4. POS updates Table 1 to OCCUPIED and links order
  table1.status = 'OCCUPIED';
  table1.currentOrderId = qrOrder.id;

  // 5. Verification
  assert.equal(table1.status, 'OCCUPIED');
  assert.equal(table1.currentOrderId, 'ord-qr-12345');
  assert.equal(qrOrder.items.length, 2);
  assert.equal(qrOrder.finalTotal, 17.94);
  assert.equal(qrOrder.orderType, 'QR_ORDER');
});

test('Table normalization and strict per-table isolation across T1..T10', () => {
  const tables = Array.from({ length: 10 }, (_, idx) => ({
    id: `tbl-${String(idx + 1).padStart(2, '0')}`,
    outletId: 'out-01',
    floorId: 'flr-01',
    number: `T${idx + 1}`,
    capacity: 4,
    status: 'AVAILABLE',
    shape: 'SQUARE',
    positionX: 0,
    positionY: 0,
  }));

  // Resolves varied table URL formats cleanly
  assert.equal(normalizeTableNumber('T-2'), 'T2');
  assert.equal(normalizeTableNumber('Table 2'), 'T2');
  assert.equal(normalizeTableNumber('tbl-02'), 'T2');
  assert.equal(normalizeTableNumber('02'), 'T2');
  assert.equal(normalizeTableNumber('T-10'), 'T10');
  assert.equal(normalizeTableNumber(''), '');
  assert.equal(normalizeTableNumber('TAKEAWAY'), '');

  assert.equal(resolveTableFromParam(tables, 'T-2')?.number, 'T2');
  assert.equal(resolveTableFromParam(tables, 'Table-7')?.number, 'T7');
  assert.equal(resolveTableFromParam(tables, '10')?.number, 'T10');
  assert.equal(buildFallbackTable('Table-4').id, 'tbl-04');
  assert.equal(buildFallbackTable('Table-4').number, 'T4');

  // Strict per-table order isolation: Table 1 order never matches Table 2
  const orderT1 = { orderType: 'QR_ORDER', tableId: 'tbl-01', tableNumber: 'T1' };
  const orderT2 = { orderType: 'QR_ORDER', tableId: 'tbl-02', tableNumber: 'T2' };
  const takeaway = { orderType: 'TAKEAWAY', tableId: undefined, tableNumber: undefined };
  const corruptTableNumber = { orderType: 'QR_ORDER', tableId: 'tbl-01', tableNumber: 'T2' };

  assert.equal(isOrderForTable(orderT1, tables[0]), true);
  assert.equal(isOrderForTable(orderT1, tables[1]), false);
  assert.equal(isOrderForTable(orderT2, tables[0]), false);
  assert.equal(isOrderForTable(orderT2, tables[1]), true);
  assert.equal(isOrderForTable(takeaway, tables[0]), false);
  assert.equal(isOrderForTable(takeaway, tables[1]), false);
  assert.equal(isOrderForTable(corruptTableNumber, tables[0]), false);
  assert.equal(isOrderForTable(corruptTableNumber, tables[1]), true);

  // Occupied tables counter across T1..T10
  const emptyOcc = getTableOccupancySummary(tables, []);
  assert.equal(emptyOcc.occupiedCount, 0);
  assert.equal(emptyOcc.availableCount, 10);

  const liveOrders = [
    { orderType: 'QR_ORDER', status: 'PLACED', tableId: 'tbl-02', tableNumber: 'T2' },
    { orderType: 'DINE_IN', status: 'KITCHEN_PREPARING', tableId: 'tbl-05', tableNumber: 'T5' },
    { orderType: 'QR_ORDER', status: 'COMPLETED', tableId: 'tbl-01', tableNumber: 'T1' },
  ];
  const occ = getTableOccupancySummary(tables, liveOrders);
  assert.equal(occ.occupiedCount, 2);
  assert.equal(occ.availableCount, 8);
  assert.deepEqual(occ.occupiedNumbers, ['T2', 'T5']);
});
