import type { Order } from '../types';

/**
 * Returns true while an order is newly placed/confirmed and still waiting for staff acceptance.
 */
export function isOrderPendingAcceptance(order: Pick<Order, 'status'>): boolean {
  return order.status === 'PLACED' || order.status === 'CONFIRMED';
}

/**
 * Returns all unaccepted orders sorted oldest-first so staff see and accept orders in arrival order.
 */
export function getPendingAcceptOrders(orders: Order[]): Order[] {
  return orders
    .filter(isOrderPendingAcceptance)
    .sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime());
}

/**
 * Returns true if the POS terminal should continuously ring for this unaccepted order
 * (customer QR orders, online orders, or orders received from another terminal).
 */
export function shouldPosTerminalRingForOrder(
  order: Order,
  locallyPlacedOrderIds?: ReadonlySet<string>
): boolean {
  if (!isOrderPendingAcceptance(order)) return false;
  if (order.orderType === 'QR_ORDER' || order.orderType === 'ONLINE_AGGREGATOR') {
    return true;
  }
  return locallyPlacedOrderIds ? !locallyPlacedOrderIds.has(order.id) : false;
}

/**
 * Stable React dependency key representing the current set of unaccepted order IDs.
 * Changes whenever any new unaccepted order arrives or any unaccepted order is cleared.
 */
export function getPendingOrdersKey(orders: Pick<Order, 'id'>[]): string {
  if (orders.length === 0) return '';
  return orders
    .map((o) => o.id)
    .sort()
    .join(',');
}

/**
 * Produces the accepted copy of an order (`KITCHEN_PREPARING`), advancing any PENDING items to PREPARING.
 */
export function buildAcceptedOrderUpdate(order: Order, acceptedAt = new Date().toISOString()): Order {
  return {
    ...order,
    status: 'KITCHEN_PREPARING',
    items: (order.items || []).map((it) =>
      it.status === 'PENDING' ? { ...it, status: 'PREPARING' } : it
    ),
    updatedAt: acceptedAt,
  };
}
