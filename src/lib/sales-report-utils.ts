import type { Order } from '../types';

export type SalesPeriod = 'TODAY' | 'WEEK' | 'MONTH' | 'ALL';

export interface PeriodSalesMetrics {
  period: SalesPeriod;
  label: string;
  revenue: number;
  subtotal: number;
  tax: number;
  discounts: number;
  orderCount: number;
  itemsCount: number;
}

export interface ProductSalesRow {
  name: string;
  qty: number;
  revenue: number;
  sharePercent: number;
}

export function isSettledSaleOrder(order: Pick<Order, 'status' | 'isPaid'>): boolean {
  if (order.status === 'CANCELLED') return false;
  return order.status === 'COMPLETED' || order.status === 'BILLED' || Boolean(order.isPaid);
}

export function getPeriodStart(period: SalesPeriod, now = new Date()): Date | null {
  if (period === 'ALL') return null;

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  if (period === 'TODAY') return startOfToday;

  if (period === 'WEEK') {
    const startOfWeekWindow = new Date(startOfToday);
    startOfWeekWindow.setDate(startOfWeekWindow.getDate() - 6);
    return startOfWeekWindow;
  }

  // MONTH: 1st of the current calendar month
  return new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
}

export function filterOrdersByPeriod<T extends Pick<Order, 'createdAt'>>(
  orders: T[],
  period: SalesPeriod,
  now = new Date()
): T[] {
  const start = getPeriodStart(period, now);
  if (!start) return orders;

  const startMs = start.getTime();
  return orders.filter((o) => {
    const ts = new Date(o.createdAt).getTime();
    return Number.isFinite(ts) && ts >= startMs;
  });
}

function summarizeOrders(orders: Order[], period: SalesPeriod, label: string): PeriodSalesMetrics {
  let revenue = 0;
  let subtotal = 0;
  let tax = 0;
  let discounts = 0;
  let itemsCount = 0;

  for (const ord of orders) {
    revenue += ord.finalTotal || 0;
    subtotal += ord.subtotal || 0;
    tax += ord.totalTax || 0;
    discounts += (ord.billDiscountAmount || 0) + (ord.itemDiscountTotal || 0);
    for (const it of ord.items || []) {
      itemsCount += it.quantity || 1;
    }
  }

  return {
    period,
    label,
    revenue,
    subtotal,
    tax,
    discounts,
    orderCount: orders.length,
    itemsCount,
  };
}

export function computePeriodSalesSummary(
  orders: Order[],
  now = new Date()
): Record<SalesPeriod, PeriodSalesMetrics> {
  const settled = orders.filter(isSettledSaleOrder);
  return {
    TODAY: summarizeOrders(filterOrdersByPeriod(settled, 'TODAY', now), 'TODAY', 'Today'),
    WEEK: summarizeOrders(filterOrdersByPeriod(settled, 'WEEK', now), 'WEEK', 'This Week (7d)'),
    MONTH: summarizeOrders(filterOrdersByPeriod(settled, 'MONTH', now), 'MONTH', 'This Month'),
    ALL: summarizeOrders(settled, 'ALL', 'All Time'),
  };
}

export function computeProductBreakdown(orders: Order[]): ProductSalesRow[] {
  const map: Record<string, { name: string; qty: number; revenue: number }> = {};
  let totalItemRevenue = 0;

  for (const ord of orders) {
    for (const it of ord.items || []) {
      const name = it.productName || 'Menu Item';
      if (!map[name]) {
        map[name] = { name, qty: 0, revenue: 0 };
      }
      const qty = it.quantity || 1;
      const rev = it.subtotal ?? (it.unitPrice || 0) * qty;
      map[name].qty += qty;
      map[name].revenue += rev;
      totalItemRevenue += rev;
    }
  }

  return Object.values(map)
    .sort((a, b) => b.revenue - a.revenue)
    .map((row) => ({
      ...row,
      sharePercent: totalItemRevenue > 0 ? (row.revenue / totalItemRevenue) * 100 : 0,
    }));
}

export function getTableBookingDetails(order: Pick<Order, 'tableId' | 'tableNumber' | 'customerName' | 'customerPhone' | 'orderType'>): {
  tableLabel: string;
  bookedByName: string;
  bookedByPhone: string;
} {
  const raw = (order.tableNumber || order.tableId || '').trim().toUpperCase();
  const match = raw.match(/^(?:TBL[-_\s]*|TABLE[-_\s]*|T[-_\s]*)?0*(\d+)$/i);
  const norm = match ? `T${Number.parseInt(match[1], 10)}` : '';
  const tableLabel = norm ? `Table ${norm}` : order.orderType.replace('_', ' ');
  const bookedByName = order.customerName?.trim() || 'Walk-in Guest';
  const bookedByPhone = order.customerPhone?.trim() || '';
  return { tableLabel, bookedByName, bookedByPhone };
}
