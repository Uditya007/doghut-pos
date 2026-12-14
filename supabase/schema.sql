-- Run this once in your Supabase Project -> SQL Editor

create table if not exists public.pos_state (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.pos_orders (
  id text primary key,
  outlet_id text not null default 'default',
  order_number text not null default '',
  table_number text not null default '',
  status text not null default 'PLACED',
  final_total numeric not null default 0,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

-- Enable Row Level Security and allow API access
alter table public.pos_state enable row level security;
alter table public.pos_orders enable row level security;

drop policy if exists "Allow full access to pos_state" on public.pos_state;
create policy "Allow full access to pos_state"
  on public.pos_state
  for all
  using (true)
  with check (true);

drop policy if exists "Allow full access to pos_orders" on public.pos_orders;
create policy "Allow full access to pos_orders"
  on public.pos_orders
  for all
  using (true)
  with check (true);
