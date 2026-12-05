-- BloomDaily: private per-user storage. Run once in Supabase -> SQL Editor.
-- Then paste your Project URL + anon (public) key into BLOOM_CFG at the bottom of index.html.
-- Each user has exactly one row holding their checklist, progress, mood, sleep, money,
-- transactions, music, health, comfort data and village. RLS makes every row visible only to its owner.
create table if not exists public.bloom_state (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.bloom_state enable row level security;
alter table public.bloom_state force  row level security;
revoke all on public.bloom_state from anon, public;
grant select, insert, update, delete on public.bloom_state to authenticated;
drop policy if exists "own select" on public.bloom_state;
drop policy if exists "own insert" on public.bloom_state;
drop policy if exists "own update" on public.bloom_state;
drop policy if exists "own delete" on public.bloom_state;
create policy "own select" on public.bloom_state for select to authenticated using (user_id = (select auth.uid()));
create policy "own insert" on public.bloom_state for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own update" on public.bloom_state for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own delete" on public.bloom_state for delete to authenticated using (user_id = (select auth.uid()));

-- ===== Transactions (one row per transaction, private per user) =====
create table if not exists public.bloom_transactions (
  user_id         uuid not null references auth.users(id) on delete cascade,
  id              text not null,                 -- deterministic from dedupe_key, so every device derives the same id
  dedupe_key      text not null,
  txn_date        date not null,
  txn_time        text,
  description     text,
  upi_id          text,
  reference       text,
  amount_out      numeric(14,2) not null default 0 check (amount_out >= 0),
  amount_in       numeric(14,2) not null default 0 check (amount_in  >= 0),
  balance         numeric(14,2),
  purpose         text not null default '',
  category        text not null default '',
  category_source text not null default '',
  status          text not null default 'auto',
  kind            text not null default 'sp',
  source          text not null default '',
  seq             integer not null default 0,
  deleted         boolean not null default false,
  updated_at      timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists bloom_tx_user_date on public.bloom_transactions (user_id, txn_date);
create index if not exists bloom_tx_user_upd  on public.bloom_transactions (user_id, updated_at);
alter table public.bloom_transactions enable row level security;
alter table public.bloom_transactions force  row level security;
revoke all on public.bloom_transactions from anon, public;
grant select, insert, update, delete on public.bloom_transactions to authenticated;
drop policy if exists "own tx select" on public.bloom_transactions;
drop policy if exists "own tx insert" on public.bloom_transactions;
drop policy if exists "own tx update" on public.bloom_transactions;
drop policy if exists "own tx delete" on public.bloom_transactions;
create policy "own tx select" on public.bloom_transactions for select to authenticated using (user_id = (select auth.uid()));
create policy "own tx insert" on public.bloom_transactions for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own tx update" on public.bloom_transactions for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own tx delete" on public.bloom_transactions for delete to authenticated using (user_id = (select auth.uid()));

-- ===== v3: remember which uploaded statement a transaction came from =====
alter table public.bloom_transactions add column if not exists statement_id text;
create index if not exists bloom_tx_user_stmt on public.bloom_transactions (user_id, statement_id);
