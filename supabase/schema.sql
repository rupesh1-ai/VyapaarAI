-- Supabase PostgreSQL schema for the hosted version of VyapaarAI.
-- Run in Supabase SQL Editor only after creating a project.
-- Supabase Auth owns identity; every business row is scoped to auth.uid().
create table if not exists public.shops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  shop_id uuid not null references public.shops(id) on delete cascade,
  full_name text not null,
  email text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  name text not null,
  unit text not null default 'unit',
  stock numeric(14,3) not null default 0 check (stock >= 0),
  price numeric(14,2) not null default 0 check (price >= 0),
  updated_at timestamptz not null default now(),
  unique(shop_id,name)
);
create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  quantity numeric(14,3) not null check (quantity > 0),
  amount numeric(14,2) not null check (amount > 0),
  created_at timestamptz not null default now()
);
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  description text not null,
  amount numeric(14,2) not null check (amount > 0),
  created_at timestamptz not null default now()
);
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  name text not null,
  balance numeric(14,2) not null default 0,
  unique(shop_id,name)
);
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  customer_name text not null,
  amount numeric(14,2) not null check (amount > 0),
  created_at timestamptz not null default now()
);

-- Helper: only the authenticated owner of a shop can access its rows.
create or replace function public.owns_shop(target_shop uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select exists(select 1 from public.shops where id=target_shop and owner_id=auth.uid()) $$;

alter table public.shops enable row level security;
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.sales enable row level security;
alter table public.expenses enable row level security;
alter table public.customers enable row level security;
alter table public.payments enable row level security;
create policy "owner reads own shop" on public.shops for select using (owner_id=auth.uid());
create policy "owner creates own shop" on public.shops for insert with check (owner_id=auth.uid());
create policy "owner manages own profile" on public.profiles for all using (id=auth.uid()) with check (id=auth.uid() and public.owns_shop(shop_id));
create policy "shop owner manages products" on public.products for all using (public.owns_shop(shop_id)) with check (public.owns_shop(shop_id));
create policy "shop owner manages sales" on public.sales for all using (public.owns_shop(shop_id)) with check (public.owns_shop(shop_id));
create policy "shop owner manages expenses" on public.expenses for all using (public.owns_shop(shop_id)) with check (public.owns_shop(shop_id));
create policy "shop owner manages customers" on public.customers for all using (public.owns_shop(shop_id)) with check (public.owns_shop(shop_id));
create policy "shop owner manages payments" on public.payments for all using (public.owns_shop(shop_id)) with check (public.owns_shop(shop_id));
