-- Rankd — social layer (profiles + follows).
-- Run ONCE in the Supabase SQL Editor.
-- `profiles.username` is UNIQUE: enforces a unique username at the DB level.

create table if not exists public.profiles (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  username   text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.follows (
  follower_id  uuid not null references auth.users(id) on delete cascade,
  following_id uuid not null references auth.users(id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);

alter table public.profiles enable row level security;
alter table public.follows enable row level security;

-- Profiles are public (readable by anyone) but only writable by their owner.
drop policy if exists "profiles public read" on public.profiles;
create policy "profiles public read" on public.profiles
  for select using (true);

drop policy if exists "profiles own write" on public.profiles;
create policy "profiles own write" on public.profiles
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Follows are public (readable) but only the follower may create/delete their row.
drop policy if exists "follows public read" on public.follows;
create policy "follows public read" on public.follows
  for select using (true);

drop policy if exists "follows own write" on public.follows;
create policy "follows own write" on public.follows
  for all using (auth.uid() = follower_id) with check (auth.uid() = follower_id);

grant usage on schema public to anon, authenticated;
grant select on table public.profiles to anon, authenticated;
grant select, insert, update, delete on table public.profiles to authenticated;
grant select, insert, delete on table public.follows to authenticated;