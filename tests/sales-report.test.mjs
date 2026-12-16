import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePeriodSalesSummary,
  computeProductBreakdown,
  filterOrdersByPeriod,
  getTableBookingDetails,
} from '../src/lib/sales-report-utils.ts';

test('Day, Week, Month sales aggregation & table booking details work deterministically', () => {
  const refNow = new Date(2026, 11, 16, 18, 0, 0, 0); // Dec 16, 2026

  const orders = [
    // Today (Dec 16)
    {
      id: 'ord-1',
      orderNumber: 'QR-101',
      orderType: 'QR_ORDER',
      status: 'COMPLETED',
      isPaid: true,
      tableId: 'tbl-02',
      tableNumber: 'T2',
      customerName: 'Aarav Sharma',
      customerPhone: '9876543210',
      subtotal: 200,
      totalTax: 10,
      billDiscountAmount: 0,
      itemDiscountTotal: 0,
      finalTotal: 210,
      items: [
        { productName: 'Do Ghut Dum Tea', quantity: 2, subtotal: 120 },
        { productName: 'Artisanal Rabdi Bun', quantity: 1, subtotal: 80 },
      ],
      createdAt: new Date(2026, 11, 16, 11, 30, 0).toISOString(),
    },
    // Earlier this week (Dec 12 = 4 days ago)
    {
      id: 'ord-2',
      orderNumber: 'ORD-102',
      orderType: 'DINE_IN',
      status: 'COMPLETED',
      isPaid: true,
      tableId: 'tbl-05',
      tableNumber: 'T5',
      customerName: 'Neha Verma',
      customerPhone: '',
      subtotal: 400,
      totalTax: 20,
      billDiscountAmount: 20,
      itemDiscountTotal: 0,
      finalTotal: 400,
      items: [{ productName: 'Benne Dosa', quantity: 2, subtotal: 400 }],
      createdAt: new Date(2026, 11, 12, 15, 0, 0).toISOString(),
    },
    // Earlier this month but outside 7-day week (Dec 2)
    {
      id: 'ord-3',
      orderNumber: 'QR-103',
      orderType: 'QR_ORDER',
      status: 'COMPLETED',
      isPaid: true,
      tableId: 'tbl-01',
      tableNumber: 'T1',
      customerName: 'Rohan Gupta',
      customerPhone: '9123456789',
      subtotal: 300,
      totalTax: 15,
      billDiscountAmount: 0,
      itemDiscountTotal: 0,
      finalTotal: 315,
      items: [{ productName: 'Do Ghut Dum Tea', quantity: 5, subtotal: 300 }],
      createdAt: new Date(2026, 11, 2, 10, 0, 0).toISOString(),
    },
    // Cancelled order (must be excluded from sales)
    {
      id: 'ord-4',
      orderNumber: 'QR-104',
      orderType: 'QR_ORDER',
      status: 'CANCELLED',
      isPaid: false,
      tableId: 'tbl-03',
      tableNumber: 'T3',
      customerName: 'Cancelled Guest',
      subtotal: 500,
      totalTax: 25,
      billDiscountAmount: 0,
      itemDiscountTotal: 0,
      finalTotal: 525,
      items: [{ productName: 'Benne Dosa', quantity: 2, subtotal: 500 }],
      createdAt: new Date(2026, 11, 16, 12, 0, 0).toISOString(),
    },
  ];

  const summary = computePeriodSalesSummary(orders, refNow);
  assert.equal(summary.TODAY.orderCount, 1);
  assert.equal(summary.TODAY.revenue, 210);
  assert.equal(summary.TODAY.itemsCount, 3);

  assert.equal(summary.WEEK.orderCount, 2);
  assert.equal(summary.WEEK.revenue, 610);
  assert.equal(summary.WEEK.itemsCount, 5);

  assert.equal(summary.MONTH.orderCount, 3);
  assert.equal(summary.MONTH.revenue, 925);
  assert.equal(summary.MONTH.itemsCount, 10);

  assert.equal(summary.ALL.orderCount, 3);
  assert.equal(summary.ALL.revenue, 925);

  const todayOrders = filterOrdersByPeriod(orders.slice(0, 3), 'TODAY', refNow);
  assert.equal(todayOrders.length, 1);

  const items = computeProductBreakdown(orders.slice(0, 3));
  assert.equal(items[0].name, 'Do Ghut Dum Tea');
  assert.equal(items[0].qty, 7);
  assert.equal(items[0].revenue, 420);

  const booking = getTableBookingDetails(orders[0]);
  assert.equal(booking.tableLabel, 'Table T2');
  assert.equal(booking.bookedByName, 'Aarav Sharma');
  assert.equal(booking.bookedByPhone, '9876543210');
});
