-- Racine — full schema for a single-user personal relationship manager.
-- Paste this whole file into the Supabase SQL editor and run it once.
--
-- Rules baked in:
--   * every table carries user_id (defaults to auth.uid()), created_at,
--     updated_at (server-owned trigger), deleted (soft delete only)
--   * RLS on, with an ownership policy per operation
--   * ids come from the client (offline-first), so they are plain uuid PKs
--     with no default requirement

-- ---------------------------------------------------------------- helpers
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  -- user_id is never trusted from the client
  if tg_op = 'INSERT' then
    new.user_id = auth.uid();
  else
    new.user_id = old.user_id;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------- contact
create table if not exists public.contact (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  first_name text not null default '',
  last_name text,
  nickname text,
  photo text,
  phone text,
  email text,
  birthday text,
  circle text not null default 'acquaintances',
  family_role text,
  tags text[] not null default '{}',
  interests text[] not null default '{}',
  occupation text,
  job text,
  company text,
  education text,
  education_level text,
  family_notes text,
  city text,
  country text,
  lat double precision,
  lng double precision,
  origin_city text,
  origin_country text,
  origin_lat double precision,
  origin_lng double precision,
  met_date text,
  met_place text,
  met_context text,
  introduced_by text,
  links jsonb not null default '[]'::jsonb,
  link_type text,
  energy text,
  goal_type text,
  goal text,
  frequency_days integer,
  pipeline text,
  last_topic text,
  notes text,
  gifts jsonb not null default '[]'::jsonb,
  gift_notes text,
  privacy text not null default 'normal',
  to_meet_again boolean not null default false,
  deceased boolean not null default false,
  deceased_date text
);

-- Additive migration for a project created before these columns existed.
-- Safe to run repeatedly.
alter table public.contact add column if not exists phone text;
alter table public.contact add column if not exists email text;
alter table public.contact add column if not exists family_role text;
alter table public.contact add column if not exists occupation text;
alter table public.contact add column if not exists education_level text;
alter table public.contact add column if not exists deceased boolean not null default false;
alter table public.contact add column if not exists deceased_date text;

-- ------------------------------------------------------------ interaction
create table if not exists public.interaction (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  contact_id uuid not null,
  date timestamptz not null default now(),
  type text not null default 'message',
  direction text not null default 'me',
  summary text,
  notes text,
  needs_reply boolean not null default false,
  planned boolean not null default false
);

-- --------------------------------------------------------------- reminder
create table if not exists public.reminder (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  contact_id uuid,
  title text not null default '',
  due_date text not null,
  done boolean not null default false,
  done_at timestamptz,
  kind text not null default 'manual',
  repeat_days integer,
  source text
);

-- ------------------------------------------------------------ opportunity
create table if not exists public.opportunity (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  contact_id uuid not null,
  title text not null default '',
  opp_type text not null default 'job',
  status text not null default 'open',
  notes text
);

-- ------------------------------------------------------------- connection
create table if not exists public.connection (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  contact_a uuid not null,
  contact_b uuid not null,
  kind text not null default 'know_each_other',
  notes text,
  intro_date text,
  followed_up boolean not null default false
);

-- -------------------------------------------------------------- value_log
create table if not exists public.value_log (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  contact_id uuid not null,
  direction text not null default 'given',
  what text not null default '',
  date text not null
);

-- ------------------------------------------------- indexes, RLS, triggers
do $$
declare
  t text;
begin
  foreach t in array array['contact','interaction','reminder','opportunity','connection','value_log']
  loop
    -- the sync layer pulls by updated_at
    execute format('create index if not exists %I on public.%I (user_id, updated_at)', t || '_user_updated_idx', t);

    execute format('alter table public.%I enable row level security', t);

    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete', t);

    execute format('create policy %I on public.%I for select using (auth.uid() = user_id)', t || '_select', t);
    execute format('create policy %I on public.%I for insert with check (auth.uid() = user_id)', t || '_insert', t);
    execute format('create policy %I on public.%I for update using (auth.uid() = user_id) with check (auth.uid() = user_id)', t || '_update', t);
    -- soft delete only: no row is ever physically removed by the app
    execute format('create policy %I on public.%I for delete using (false)', t || '_delete', t);

    execute format('drop trigger if exists %I on public.%I', t || '_set_updated_at', t);
    execute format(
      'create trigger %I before insert or update on public.%I for each row execute function public.set_updated_at()',
      t || '_set_updated_at', t);

    execute format('grant select, insert, update on public.%I to authenticated', t);
  end loop;
end;
$$;
