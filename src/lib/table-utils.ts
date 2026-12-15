import type { Order, Table } from '../types';

/**
 * Normalizes table references such as "T-2", "T2", "2", "Table 2", or "tbl-02"
 * into canonical form "T2". Returns empty string when no table number exists
 * so non-table values (e.g. Take Away) never match empty strings.
 */
export function normalizeTableNumber(value?: string | null): string {
  if (!value) return '';
  const trimmed = value.trim().toUpperCase();
  if (!trimmed) return '';

  const match = trimmed.match(/^(?:TBL[-_\s]*|TABLE[-_\s]*|T[-_\s]*)?0*(\d+)$/i);
  if (match) {
    return `T${Number.parseInt(match[1], 10)}`;
  }

  return '';
}

/**
 * Resolves the matching Table record from a URL param, table id, or display label.
 */
export function resolveTableFromParam(tables: Table[], param?: string | null): Table | undefined {
  if (!param || tables.length === 0) return undefined;
  const trimmed = param.trim().toUpperCase();
  if (!trimmed) return undefined;

  const exactIdMatch = tables.find((t) => t.id.trim().toUpperCase() === trimmed);
  if (exactIdMatch) return exactIdMatch;

  const exactNumberMatch = tables.find((t) => t.number.trim().toUpperCase() === trimmed);
  if (exactNumberMatch) return exactNumberMatch;

  const normalizedTarget = normalizeTableNumber(trimmed);
  if (!normalizedTarget) return undefined;

  return tables.find((t) => normalizeTableNumber(t.number) === normalizedTarget || normalizeTableNumber(t.id) === normalizedTarget);
}

/**
 * Builds a deterministic fallback table when persisted client storage lacks the requested table.
 */
export function buildFallbackTable(param?: string | null, outletId = 'out-01'): Table {
  const normalized = normalizeTableNumber(param) || 'T1';
  const digits = normalized.replace(/\D/g, '') || '1';
  return {
    id: `tbl-${digits.padStart(2, '0')}`,
    outletId,
    floorId: 'flr-01',
    number: normalized,
    capacity: 4,
    status: 'AVAILABLE',
    shape: 'SQUARE',
    positionX: 20,
    positionY: 20,
  };
}

/**
 * Strictly checks whether an order belongs to a given table.
 * When both have canonical table numbers (e.g. T1 vs T2), those must match identically,
 * preventing any stale tableId from bleeding an order onto another table.
 */
export function isOrderForTable(
  order: Pick<Order, 'tableId' | 'tableNumber' | 'orderType'>,
  table: Pick<Table, 'id' | 'number'>
): boolean {
  if (order.orderType !== 'DINE_IN' && order.orderType !== 'QR_ORDER') {
    return false;
  }

  const orderNorm = normalizeTableNumber(order.tableNumber) || normalizeTableNumber(order.tableId);
  const tableNorm = normalizeTableNumber(table.number) || normalizeTableNumber(table.id);

  if (orderNorm && tableNorm) {
    return orderNorm === tableNorm;
  }

  if (order.tableId && table.id) {
    return order.tableId.trim().toUpperCase() === table.id.trim().toUpperCase();
  }

  return false;
}
