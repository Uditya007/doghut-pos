const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '');
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_KEY);
}

function getHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    apikey: SUPABASE_KEY || '',
    Authorization: `Bearer ${SUPABASE_KEY || ''}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

export async function loadPosStateFromSupabase<T>(): Promise<T | null> {
  if (!isSupabaseConfigured()) return null;

  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/pos_state?id=eq.main&select=data`, {
      method: 'GET',
      headers: getHeaders(),
      cache: 'no-store',
    });

    if (!res.ok) {
      console.error('Supabase GET pos_state failed:', res.status, await res.text());
      return null;
    }

    const rows = (await res.json()) as Array<{ data: T }>;
    if (rows && rows.length > 0 && rows[0].data) {
      return rows[0].data;
    }
    return null;
  } catch (err) {
    console.error('Supabase loadPosState error:', err);
    return null;
  }
}

export async function loadOrdersFromSupabase<T>(): Promise<T[] | null> {
  if (!isSupabaseConfigured()) return null;

  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/pos_orders?select=payload&order=created_at.desc&limit=250`,
      {
        method: 'GET',
        headers: getHeaders(),
        cache: 'no-store',
      }
    );

    if (!res.ok) {
      console.error('Supabase GET pos_orders failed:', res.status, await res.text());
      return null;
    }

    const rows = (await res.json()) as Array<{ payload: T }>;
    return (rows || []).map((r) => r.payload).filter(Boolean);
  } catch (err) {
    console.error('Supabase loadOrdersFromSupabase error:', err);
    return null;
  }
}

export async function savePosStateToSupabase<T>(data: T): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;

  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/pos_state`, {
      method: 'POST',
      headers: getHeaders({ Prefer: 'resolution=merge-duplicates' }),
      body: JSON.stringify({
        id: 'main',
        data,
        updated_at: new Date().toISOString(),
      }),
    });

    if (!res.ok) {
      console.error('Supabase UPSERT pos_state failed:', res.status, await res.text());
      return false;
    }
    return true;
  } catch (err) {
    console.error('Supabase savePosState error:', err);
    return false;
  }
}

export async function upsertOrderToSupabase(order: {
  id: string;
  outletId?: string;
  orderNumber?: string;
  tableNumber?: string;
  status?: string;
  finalTotal?: number;
  createdAt?: string;
}): Promise<void> {
  if (!isSupabaseConfigured()) return;

  try {
    await fetch(`${SUPABASE_URL}/rest/v1/pos_orders`, {
      method: 'POST',
      headers: getHeaders({ Prefer: 'resolution=merge-duplicates' }),
      body: JSON.stringify({
        id: order.id,
        outlet_id: order.outletId || 'default',
        order_number: order.orderNumber || '',
        table_number: order.tableNumber || '',
        status: order.status || 'PLACED',
        final_total: order.finalTotal || 0,
        payload: order,
        created_at: order.createdAt || new Date().toISOString(),
      }),
    });
  } catch (err) {
    console.error('Supabase upsertOrder error:', err);
  }
}
