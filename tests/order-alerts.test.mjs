import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAcceptedOrderUpdate,
  getPendingAcceptOrders,
  getPendingOrdersKey,
  isOrderPendingAcceptance,
  shouldPosTerminalRingForOrder,
} from '../src/lib/order-alerts.ts';

function makeOrder(id, status, orderType = 'QR_ORDER', createdAt = '2026-12-17T10:00:00.000Z') {
  return {
    id,
    outletId: 'out-indiranagar-01',
    orderNumber: id.toUpperCase(),
    orderType,
    status,
    items: [
      { id: `${id}-it1`, productId: 'p1', productName: 'Do Ghut Dum Tea', quantity: 1, unitPrice: 40, selectedModifiers: [], itemDiscount: 0, itemTotal: 40, status: 'PENDING', kitchenStation: 'BEVERAGE' },
    ],
    subtotal: 40,
    itemDiscountTotal: 0,
    billDiscountAmount: 0,
    netAmount: 40,
    cgst: 1,
    sgst: 1,
    igst: 0,
    totalTax: 2,
    serviceCharge: 0,
    packagingCharge: 0,
    deliveryCharge: 0,
    roundOff: 0,
    finalTotal: 42,
    payments: [],
    isPaid: false,
    kots: [],
    createdAt,
    updatedAt: createdAt,
  };
}

test('Subsequent and simultaneous orders all remain pending bell alert until accepted', () => {
  const firstOrder = makeOrder('ord-1', 'PLACED', 'QR_ORDER', '2026-12-17T10:00:00.000Z');
  assert.equal(isOrderPendingAcceptance(firstOrder), true);
  assert.equal(shouldPosTerminalRingForOrder(firstOrder), true);

  // Accept first order -> stops ringing for first order
  const acceptedFirst = buildAcceptedOrderUpdate(firstOrder, '2026-12-17T10:01:00.000Z');
  assert.equal(acceptedFirst.status, 'KITCHEN_PREPARING');
  assert.equal(acceptedFirst.items[0].status, 'PREPARING');
  assert.equal(getPendingAcceptOrders([acceptedFirst]).length, 0);
  assert.equal(getPendingOrdersKey(getPendingAcceptOrders([acceptedFirst])), '');

  // Second and third orders arrive later -> BOTH ring until each is accepted
  const secondOrder = makeOrder('ord-2', 'PLACED', 'QR_ORDER', '2026-12-17T10:02:00.000Z');
  const thirdOrder = makeOrder('ord-3', 'CONFIRMED', 'ONLINE_AGGREGATOR', '2026-12-17T10:02:05.000Z');

  const pendingBoth = getPendingAcceptOrders([acceptedFirst, thirdOrder, secondOrder]);
  assert.deepEqual(
    pendingBoth.map((o) => o.id),
    ['ord-2', 'ord-3']
  );
  assert.equal(getPendingOrdersKey(pendingBoth), 'ord-2,ord-3');

  // Accept second order -> third order MUST keep ringing (key still changes cleanly)
  const acceptedSecond = buildAcceptedOrderUpdate(secondOrder);
  const pendingRemaining = getPendingAcceptOrders([acceptedFirst, acceptedSecond, thirdOrder]);
  assert.deepEqual(
    pendingRemaining.map((o) => o.id),
    ['ord-3']
  );
  assert.equal(getPendingOrdersKey(pendingRemaining), 'ord-3');

  // POS terminal also rings for remote counter orders, not locally created counter drafts unless remote
  const counterOrder = makeOrder('ord-ctr', 'PLACED', 'COUNTER', '2026-12-17T10:03:00.000Z');
  assert.equal(shouldPosTerminalRingForOrder(counterOrder), false);
  assert.equal(shouldPosTerminalRingForOrder(counterOrder, new Set()), true);
  assert.equal(shouldPosTerminalRingForOrder(counterOrder, new Set(['ord-ctr'])), false);
});
