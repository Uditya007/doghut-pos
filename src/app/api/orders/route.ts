import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { Category, Order, Product, Table } from '@/types';
import { INITIAL_ORDERS, INITIAL_TABLES } from '@/lib/db/initial-data';
import { isOrderForTable, normalizeTableNumber } from '@/lib/table-utils';
import {
  isSupabaseConfigured,
  loadOrdersFromSupabase,
  loadPosStateFromSupabase,
  savePosStateToSupabase,
  upsertOrderToSupabase,
} from '@/lib/supabase-server';

const DATA_FILE =
  process.env.POS_DATA_FILE ||
  (process.env.VERCEL
    ? path.join('/tmp', 'restroflow_orders.json')
    : path.join(process.cwd(), 'data', 'server_orders.json'));

interface ServerData {
  orders: Order[];
  tables: Table[];
  waiterCalls: Array<{ id: string; tableNumber: string; timestamp: string }>;
  products?: Product[];
  categories?: Category[];
  menuUpdatedAt?: string;
  lastUpdated: string;
}

// In-memory cache + serialized mutation queue to prevent simultaneous-order race conditions
let cachedData: ServerData | null = null;
let mutationChain: Promise<unknown> = Promise.resolve();

function withMutationLock<T>(task: () => Promise<T>): Promise<T> {
  const run = mutationChain.then(task, task);
  mutationChain = run.catch(() => {});
  return run;
}

const LEGACY_MOCK_ORDER_IDS = new Set([
  'ord-qr-1794919536194',
  'ord-live-01',
  'ord-live-02',
  'ord-online-01',
  'ord-907653',
]);

function sanitizeServerData(data: ServerData): { cleaned: ServerData; changed: boolean } {
  const origCount = data.orders?.length || 0;
  const cleanedOrders = (data.orders || []).filter((o) => !LEGACY_MOCK_ORDER_IDS.has(o.id));
  const changedOrders = cleanedOrders.length !== origCount;

  let changedTables = false;
  const cleanedTables = (data.tables || INITIAL_TABLES).map((tbl) => {
    if (tbl.currentOrderId && LEGACY_MOCK_ORDER_IDS.has(tbl.currentOrderId)) {
      changedTables = true;
      return {
        ...tbl,
        status: 'AVAILABLE' as const,
        currentOrderId: undefined,
        occupiedSince: undefined,
      };
    }
    return tbl;
  });

  if (!changedOrders && !changedTables) {
    return { cleaned: data, changed: false };
  }

  return {
    cleaned: {
      ...data,
      orders: cleanedOrders,
      tables: cleanedTables,
      lastUpdated: new Date().toISOString(),
    },
    changed: true,
  };
}

function mergeOrdersById(baseOrders: Order[], extraOrders: Order[]): { merged: Order[]; changed: boolean } {
  const byId = new Map<string, Order>();
  for (const ord of baseOrders) {
    if (ord?.id && !LEGACY_MOCK_ORDER_IDS.has(ord.id)) {
      byId.set(ord.id, ord);
    }
  }

  let changed = false;
  for (const ord of extraOrders) {
    if (!ord?.id || LEGACY_MOCK_ORDER_IDS.has(ord.id)) continue;
    const existing = byId.get(ord.id);
    if (!existing) {
      byId.set(ord.id, ord);
      changed = true;
    } else {
      const existingTs = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
      const incomingTs = new Date(ord.updatedAt || ord.createdAt || 0).getTime();
      if (incomingTs > existingTs) {
        byId.set(ord.id, ord);
        changed = true;
      }
    }
  }

  const merged = Array.from(byId.values()).sort(
    (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
  );
  return { merged, changed };
}

function reconcileTablesWithOrders(tables: Table[], orders: Order[]): Table[] {
  const activeOrders = orders.filter(
    (o) => o.status !== 'PAID' && o.status !== 'COMPLETED' && o.status !== 'CANCELLED'
  );
  return tables.map((tbl) => {
    const matchingActive = activeOrders.find((o) => isOrderForTable(o, tbl));
    if (matchingActive) {
      return {
        ...tbl,
        status: matchingActive.status === 'BILLED' ? ('BILL_PRINTED' as const) : ('OCCUPIED' as const),
        currentOrderId: matchingActive.id,
        occupiedSince: tbl.occupiedSince || matchingActive.createdAt || new Date().toISOString(),
      };
    }
    return tbl;
  });
}

async function loadServerData(): Promise<ServerData> {
  if (isSupabaseConfigured()) {
    const [remoteState, remoteOrders] = await Promise.all([
      loadPosStateFromSupabase<ServerData>(),
      loadOrdersFromSupabase<Order>(),
    ]);
    if (remoteState || (remoteOrders && remoteOrders.length > 0)) {
      const base: ServerData = remoteState || {
        orders: [],
        tables: INITIAL_TABLES,
        waiterCalls: [],
        lastUpdated: new Date().toISOString(),
      };
      const { merged, changed: mergedChanged } = mergeOrdersById(base.orders || [], remoteOrders || []);
      const reconciledBase: ServerData = {
        ...base,
        orders: merged,
        tables: reconcileTablesWithOrders(base.tables || INITIAL_TABLES, merged),
      };
      const { cleaned, changed } = sanitizeServerData(reconciledBase);
      cachedData = cleaned;
      if (changed || mergedChanged) {
        await saveServerData(cleaned);
      }
      return cleaned;
    }
  }

  if (cachedData) return cachedData;

  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as ServerData;
      const { cleaned, changed } = sanitizeServerData(parsed);
      cachedData = cleaned;
      if (changed) {
        await saveServerData(cleaned);
      }
      return cleaned;
    }
  } catch (err) {
    console.error('Error reading server orders file:', err);
  }

  // Initialize with clean seed data
  cachedData = {
    orders: INITIAL_ORDERS,
    tables: INITIAL_TABLES,
    waiterCalls: [],
    lastUpdated: new Date().toISOString(),
  };

  await saveServerData(cachedData);
  return cachedData;
}

async function saveServerData(data: ServerData) {
  cachedData = data;

  if (isSupabaseConfigured()) {
    await savePosStateToSupabase(data);
  }

  try {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error saving server orders file:', err);
  }
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders });
}

// GET /api/orders -> Return live orders, table status, and pending waiter calls
export async function GET() {
  const data = await loadServerData();
  return NextResponse.json(data, {
    headers: {
      ...corsHeaders,
      'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0, proxy-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0',
    },
  });
}

// POST /api/orders -> Place order from phone QR, call waiter, or sync POS (serialized to prevent concurrent overwrites)
export async function POST(req: Request) {
  try {
    const body = await req.json();

    return await withMutationLock(async () => {
      const data = await loadServerData();

    if (body.action === 'PLACE_ORDER' && body.order) {
      const rawOrder: Order = body.order;
      const canonicalTable =
        normalizeTableNumber(rawOrder.tableNumber) || normalizeTableNumber(rawOrder.tableId);
      const matchedTable = canonicalTable
        ? data.tables.find((tbl) => isOrderForTable({ tableId: rawOrder.tableId, tableNumber: canonicalTable, orderType: rawOrder.orderType }, tbl))
        : undefined;

      const incomingOrder: Order = {
        ...rawOrder,
        tableId: matchedTable?.id || rawOrder.tableId,
        tableNumber: matchedTable?.number || canonicalTable || rawOrder.tableNumber,
      };

      // Deduplicate: replace if exists, else prepend
      const existingIdx = data.orders.findIndex((o) => o.id === incomingOrder.id);
      if (existingIdx > -1) {
        data.orders[existingIdx] = incomingOrder;
      } else {
        data.orders.unshift(incomingOrder);
      }

      // Update table status to OCCUPIED and assign currentOrderId strictly for the matching table
      data.tables = data.tables.map((tbl) => {
        if (isOrderForTable(incomingOrder, tbl)) {
          return {
            ...tbl,
            status: 'OCCUPIED' as const,
            currentOrderId: incomingOrder.id,
            occupiedSince: tbl.occupiedSince || new Date().toISOString(),
          };
        }
        return tbl;
      });

      data.lastUpdated = new Date().toISOString();
      await saveServerData(data);
      await upsertOrderToSupabase(incomingOrder);

      return NextResponse.json(
        {
          success: true,
          order: incomingOrder,
          message: `Order #${incomingOrder.orderNumber} successfully saved on server for Table ${incomingOrder.tableNumber}`,
        },
        { headers: corsHeaders }
      );
    }

    if (body.action === 'CALL_WAITER' && body.tableNumber) {
      const callId = `call-${Date.now()}`;
      data.waiterCalls.push({
        id: callId,
        tableNumber: body.tableNumber,
        timestamp: new Date().toISOString(),
      });

      data.lastUpdated = new Date().toISOString();
      await saveServerData(data);

      return NextResponse.json(
        {
          success: true,
          message: `Waiter call registered for Table ${body.tableNumber}`,
        },
        { headers: corsHeaders }
      );
    }

    if (body.action === 'DISMISS_WAITER_CALL' && body.id) {
      data.waiterCalls = data.waiterCalls.filter((c) => c.id !== body.id);
      data.lastUpdated = new Date().toISOString();
      await saveServerData(data);

      return NextResponse.json({ success: true }, { headers: corsHeaders });
    }

    if (body.action === 'UPDATE_ORDER' && body.order) {
      const incomingOrder: Order = body.order;

      const existingIdx = data.orders.findIndex((o) => o.id === incomingOrder.id);
      if (existingIdx > -1) {
        const existingTs = new Date(data.orders[existingIdx].updatedAt || 0).getTime();
        const incomingTs = new Date(incomingOrder.updatedAt || 0).getTime();
        if (incomingTs >= existingTs || incomingOrder.status === 'CANCELLED' || incomingOrder.isPaid) {
          data.orders[existingIdx] = incomingOrder;
        }
      } else {
        data.orders.unshift(incomingOrder);
      }

      const isClosed =
        incomingOrder.status === 'PAID' ||
        incomingOrder.status === 'COMPLETED' ||
        incomingOrder.status === 'CANCELLED';

      data.tables = data.tables.map((tbl) => {
        if (!isOrderForTable(incomingOrder, tbl)) return tbl;

        if (isClosed) {
          const anotherActiveOrder = data.orders.find(
            (o) =>
              o.id !== incomingOrder.id &&
              o.status !== 'PAID' &&
              o.status !== 'COMPLETED' &&
              o.status !== 'CANCELLED' &&
              isOrderForTable(o, tbl)
          );
          if (anotherActiveOrder) {
            return {
              ...tbl,
              status: 'OCCUPIED' as const,
              currentOrderId: anotherActiveOrder.id,
            };
          }
          return {
            ...tbl,
            status: 'AVAILABLE' as const,
            currentOrderId: undefined,
            occupiedSince: undefined,
          };
        }

        return {
          ...tbl,
          status: incomingOrder.status === 'BILLED' ? ('BILL_PRINTED' as const) : ('OCCUPIED' as const),
          currentOrderId: incomingOrder.id,
          occupiedSince: tbl.occupiedSince || new Date().toISOString(),
        };
      });

      data.lastUpdated = new Date().toISOString();
      await saveServerData(data);
      await upsertOrderToSupabase(incomingOrder);

      return NextResponse.json({ success: true, order: incomingOrder }, { headers: corsHeaders });
    }

    if (body.action === 'SYNC_OFFLINE_ORDERS' && Array.isArray(body.orders)) {
      const incomingList: Order[] = body.orders;
      const syncedIds: string[] = [];

      // Process oldest-first so sequential updates/settlements land cleanly
      const ordered = [...incomingList].sort(
        (a, b) => new Date(a.updatedAt || a.createdAt || 0).getTime() - new Date(b.updatedAt || b.createdAt || 0).getTime()
      );

      for (const rawOrd of ordered) {
        if (!rawOrd?.id) continue;
        const canonicalTable =
          normalizeTableNumber(rawOrd.tableNumber) || normalizeTableNumber(rawOrd.tableId);
        const matchedTable = canonicalTable
          ? data.tables.find((tbl) =>
              isOrderForTable(
                { tableId: rawOrd.tableId, tableNumber: canonicalTable, orderType: rawOrd.orderType },
                tbl
              )
            )
          : undefined;

        const normalizedOrder: Order = {
          ...rawOrd,
          tableId: matchedTable?.id || rawOrd.tableId,
          tableNumber: matchedTable?.number || canonicalTable || rawOrd.tableNumber,
          syncedWithServer: true,
        };

        const existingIdx = data.orders.findIndex((o) => o.id === normalizedOrder.id);
        if (existingIdx > -1) {
          const existingTs = new Date(data.orders[existingIdx].updatedAt || 0).getTime();
          const incomingTs = new Date(normalizedOrder.updatedAt || 0).getTime();
          if (incomingTs >= existingTs || normalizedOrder.status === 'CANCELLED' || normalizedOrder.isPaid) {
            data.orders[existingIdx] = normalizedOrder;
          }
        } else {
          data.orders.unshift(normalizedOrder);
        }

        await upsertOrderToSupabase(normalizedOrder);
        syncedIds.push(normalizedOrder.id);
      }

      // Reconcile all table statuses deterministically after offline batch upsert
      const activeOrders = data.orders.filter(
        (o) => o.status !== 'PAID' && o.status !== 'COMPLETED' && o.status !== 'CANCELLED'
      );
      data.tables = data.tables.map((tbl) => {
        const matchingActive = activeOrders.find((o) => isOrderForTable(o, tbl));
        if (matchingActive) {
          return {
            ...tbl,
            status: matchingActive.status === 'BILLED' ? ('BILL_PRINTED' as const) : ('OCCUPIED' as const),
            currentOrderId: matchingActive.id,
            occupiedSince: tbl.occupiedSince || matchingActive.createdAt || new Date().toISOString(),
          };
        }
        return {
          ...tbl,
          status: 'AVAILABLE' as const,
          currentOrderId: undefined,
          occupiedSince: undefined,
        };
      });

      data.lastUpdated = new Date().toISOString();
      await saveServerData(data);

      return NextResponse.json(
        {
          success: true,
          syncedIds,
          count: syncedIds.length,
        },
        { headers: corsHeaders }
      );
    }

    if (body.action === 'SYNC_MENU' && Array.isArray(body.products)) {
      const incomingProducts: Product[] = body.products;
      const incomingCategories: Category[] | undefined = Array.isArray(body.categories)
        ? body.categories
        : undefined;
      const menuUpdatedAt =
        typeof body.updatedAt === 'string' && body.updatedAt
          ? body.updatedAt
          : new Date().toISOString();

      data.products = incomingProducts;
      if (incomingCategories) {
        data.categories = incomingCategories;
      }
      data.menuUpdatedAt = menuUpdatedAt;
      data.lastUpdated = new Date().toISOString();
      await saveServerData(data);

      return NextResponse.json(
        {
          success: true,
          menuUpdatedAt,
          productsCount: incomingProducts.length,
        },
        { headers: corsHeaders }
      );
    }

    if (body.action === 'SYNC_FROM_POS') {
      if (body.orders) data.orders = body.orders;
      if (body.tables) data.tables = body.tables;
      data.lastUpdated = new Date().toISOString();
      await saveServerData(data);

      return NextResponse.json({ success: true }, { headers: corsHeaders });
    }

      return NextResponse.json({ error: 'Invalid action' }, { status: 400, headers: corsHeaders });
    });
  } catch (err: any) {
    console.error('API /api/orders error:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500, headers: corsHeaders });
  }
}
