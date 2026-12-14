-- Ledger — personal finance schema with Row Level Security.
-- Run in the Supabase SQL editor (or `supabase db push`).
-- Every table is owned by a user; RLS ensures users only ever see their own rows.
-- No bank credentials or banking passwords are stored anywhere.

create extension if not exists "pgcrypto";

-- Shared helper: keep updated_at fresh
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------- settings
create table if not exists public.user_settings (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------ transactions
create table if not exists public.transactions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  description text not null check (char_length(description) between 1 and 200),
  amount      numeric(14,2) not null check (amount > 0),
  type        text not null check (type in ('income','expense')),
  category    text not null,
  date        date not null,
  account     text not null default '',
  notes       text not null default '',
  gst         text not null default 'none' check (gst in ('gst','gst_free','input_taxed','none')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists transactions_user_date_idx on public.transactions (user_id, date desc);

-- ----------------------------------------------------------------- budgets
create table if not exists public.budgets (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  month        text not null check (month ~ '^\d{4}-\d{2}$'),
  category     text not null,
  limit_amount numeric(14,2) not null check (limit_amount >= 0),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (user_id, month, category)
);

-- ------------------------------------------------------------------- goals
create table if not exists public.goals (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name                 text not null,
  kind                 text not null default 'general',
  target               numeric(14,2) not null check (target > 0),
  current              numeric(14,2) not null default 0 check (current >= 0),
  target_date          date,
  monthly_contribution numeric(14,2) not null default 0 check (monthly_contribution >= 0),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

-- ---------------------------------------------------------------- holdings
create table if not exists public.holdings (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name       text not null,
  symbol     text not null default '',
  type       text not null check (type in ('shares','etf','crypto','cash','other')),
  units      numeric(20,8) not null check (units >= 0),
  cost_base  numeric(14,2) not null check (cost_base >= 0),
  price      numeric(20,8) not null check (price >= 0),
  price_date date not null,
  notes      text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.price_points (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  holding_id uuid not null references public.holdings(id) on delete cascade,
  date       date not null,
  price      numeric(20,8) not null check (price >= 0),
  created_at timestamptz not null default now()
);
create index if not exists price_points_holding_idx on public.price_points (holding_id, date);

-- --------------------------------------------------------------- net worth
create table if not exists public.balance_items (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name       text not null,
  kind       text not null check (kind in ('asset','liability')),
  category   text not null,
  balance    numeric(14,2) not null check (balance >= 0),
  notes      text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.net_worth_snapshots (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date        date not null,
  assets      numeric(14,2) not null,
  liabilities numeric(14,2) not null,
  created_at  timestamptz not null default now()
);

-- ----------------------------------------------------------- subscriptions
create table if not exists public.subscriptions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name         text not null,
  amount       numeric(14,2) not null check (amount > 0),
  frequency    text not null check (frequency in ('weekly','fortnightly','monthly','quarterly','yearly')),
  next_renewal date not null,
  category     text not null default 'Other',
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- -------------------------------------------------- updated_at triggers
do $$
declare t text;
begin
  foreach t in array array['transactions','budgets','goals','holdings','balance_items','subscriptions'] loop
    execute format('drop trigger if exists %I_touch on public.%I', t, t);
    execute format('create trigger %I_touch before update on public.%I for each row execute function public.touch_updated_at()', t, t);
  end loop;
end $$;

-- -------------------------------------------------------- Row Level Security
do $$
declare t text;
begin
  foreach t in array array[
    'user_settings','transactions','budgets','goals','holdings','price_points',
    'balance_items','net_worth_snapshots','subscriptions'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('drop policy if exists "own rows: select" on public.%I', t);
    execute format('drop policy if exists "own rows: insert" on public.%I', t);
    execute format('drop policy if exists "own rows: update" on public.%I', t);
    execute format('drop policy if exists "own rows: delete" on public.%I', t);
    execute format('create policy "own rows: select" on public.%I for select to authenticated using (user_id = auth.uid())', t);
    execute format('create policy "own rows: insert" on public.%I for insert to authenticated with check (user_id = auth.uid())', t);
    execute format('create policy "own rows: update" on public.%I for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    execute format('create policy "own rows: delete" on public.%I for delete to authenticated using (user_id = auth.uid())', t);
  end loop;
end $$;

-- A price point may only reference one of the user's own holdings.
create or replace function public.price_point_owner_check() returns trigger
language plpgsql security invoker as $$
begin
  if not exists (select 1 from public.holdings h where h.id = new.holding_id and h.user_id = new.user_id) then
    raise exception 'holding does not belong to user';
  end if;
  return new;
end $$;
drop trigger if exists price_points_owner on public.price_points;
create trigger price_points_owner before insert or update on public.price_points
  for each row execute function public.price_point_owner_check();
