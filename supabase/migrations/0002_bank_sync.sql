-- Bank sync (Basiq open banking) support.

-- Bank ids on imported records, so a sync never creates duplicates.
alter table public.transactions  add column if not exists external_id text;
alter table public.balance_items add column if not exists external_id text;
create unique index if not exists transactions_user_external_uidx  on public.transactions  (user_id, external_id) where external_id is not null;
create unique index if not exists balance_items_user_external_uidx on public.balance_items (user_id, external_id) where external_id is not null;

-- Which Basiq user belongs to which Ledger user.
-- Users may READ their own row but cannot write it: only the server (service role)
-- creates or removes links, so nobody can point the server at another person's bank data.
create table if not exists public.bank_links (
  user_id       uuid primary key references auth.users(id) on delete cascade,
  basiq_user_id text not null unique,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
alter table public.bank_links enable row level security;
alter table public.bank_links force row level security;
drop policy if exists "own link: select" on public.bank_links;
create policy "own link: select" on public.bank_links for select to authenticated using (user_id = auth.uid());
