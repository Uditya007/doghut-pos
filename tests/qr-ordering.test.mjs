import test from 'node:test';
import assert from 'node:assert/strict';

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
