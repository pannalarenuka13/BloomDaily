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
