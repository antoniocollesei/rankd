-- Rankd — fix table permissions.
-- The tables exist but the `authenticated` role lacks table privileges, so the
-- signed-in app gets "permission denied for table ..." and nothing syncs.
-- Run this ONCE in the Supabase SQL Editor (Dashboard → SQL Editor → Run).

grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on table public.movies to authenticated;
grant select, insert, update, delete on table public.comparisons to authenticated;

-- Ensure RLS is enabled and the per-user policies exist (idempotent).
alter table public.movies enable row level security;
alter table public.comparisons enable row level security;

drop policy if exists "own movies" on public.movies;
create policy "own movies" on public.movies
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own comparisons" on public.comparisons;
create policy "own comparisons" on public.comparisons
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);