-- Rankd — Supabase schema
-- Run this ONCE in the Supabase SQL Editor (Dashboard → SQL Editor → New query → paste → Run).
-- It creates private per-user tables for movies and duels, protected by RLS.

-- ---------- Movies ----------
create table if not exists public.movies (
  id          text        not null,
  user_id     uuid        not null default auth.uid() references auth.users(id) on delete cascade,
  title       text        not null,
  year        text,
  poster_path text,
  category    text        not null,
  prior       numeric,
  added_at    bigint,
  primary key (user_id, id)
);

-- ---------- Comparisons (duels) ----------
create table if not exists public.comparisons (
  id       bigint generated always as identity primary key,
  user_id  uuid   not null default auth.uid() references auth.users(id) on delete cascade,
  movie_a  text   not null,
  movie_b  text   not null,
  winner   text   not null,
  at       bigint not null
);

create index if not exists comparisons_user_idx on public.comparisons (user_id);
create index if not exists movies_user_idx     on public.movies (user_id);

-- ---------- Row Level Security ----------
alter table public.movies      enable row level security;
alter table public.comparisons enable row level security;

drop policy if exists "own movies" on public.movies;
create policy "own movies" on public.movies
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "own comparisons" on public.comparisons;
create policy "own comparisons" on public.comparisons
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ---------- Privileges (so the signed-in app can read/write) ----------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.movies to authenticated;
grant select, insert, update, delete on table public.comparisons to authenticated;