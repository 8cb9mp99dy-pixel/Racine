-- Racine sync: the whole app is one JSON document per sync secret, plus the
-- contact photos beside it. Installed in the Trackr Supabase project (EU,
-- eu-north-1): the free plan allows two projects and both were taken. Its
-- tables and functions are all named racine_*, and nothing in Trackr's SQL
-- or app touches them. Safe to run again.
--
-- Nobody reaches the tables directly: RLS is on with no policy, and anon has
-- no table rights. The only way in is the functions below, and each of them
-- only touches the rows whose id is the SHA-256 of the caller's secret. The
-- project URL and anon key alone open nothing; the raw secret is never stored.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.racine_data (
  id text primary key,                      -- sha256(secret), hex
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.racine_photos (
  owner text not null,                      -- sha256(secret), hex
  contact_id text not null,
  hash text not null,                       -- matches the '@photo:<hash>' marker in the document
  photo text not null,                      -- data URL (256 px JPEG)
  updated_at timestamptz not null default now(),
  primary key (owner, contact_id)
);

alter table public.racine_data enable row level security;
alter table public.racine_photos enable row level security;
revoke all on public.racine_data from anon, authenticated;
revoke all on public.racine_photos from anon, authenticated;

-- The row id for a secret. Refuses short secrets, which could be guessed.
create or replace function public.racine_owner(secret text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
begin
  if secret is null or length(secret) < 16 then
    raise exception 'The sync secret must be at least 16 characters.' using errcode = '22023';
  end if;
  return encode(extensions.digest(secret, 'sha256'), 'hex');
end;
$$;

-- Cheap check, polled every few seconds: when did the cloud copy last change?
create or replace function public.get_racine_version(secret text)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select updated_at from public.racine_data where id = public.racine_owner(secret);
$$;

-- The document and its server timestamp, or null when nothing is stored yet.
create or replace function public.get_racine_data(secret text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('data', data, 'updated_at', updated_at)
    from public.racine_data
   where id = public.racine_owner(secret);
$$;

-- Writes the document only if the cloud still holds the version the caller
-- last saw (expected_updated_at). Otherwise nothing is written and the
-- cloud's copy comes back, so the app can ask which one to keep. A first
-- write passes null and only succeeds while nothing is stored. force = true
-- (the "Replace the cloud with this device" button) skips the check.
create or replace function public.set_racine_data(
  secret text,
  new_data jsonb,
  expected_updated_at timestamptz default null,
  force boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  row_id text := public.racine_owner(secret);
  current_row public.racine_data;
  stamp timestamptz := clock_timestamp();
begin
  if new_data is null or jsonb_typeof(new_data) <> 'object' then
    raise exception 'new_data must be a JSON object.' using errcode = '22023';
  end if;
  if pg_column_size(new_data) > 20 * 1024 * 1024 then
    raise exception 'The document is larger than 20 MB.' using errcode = '22023';
  end if;

  select * into current_row from public.racine_data where id = row_id for update;

  if not found then
    insert into public.racine_data (id, data, updated_at)
    values (row_id, new_data, stamp)
    on conflict (id) do nothing;
    if found then
      return jsonb_build_object('ok', true, 'updated_at', stamp);
    end if;
    -- Another device created it a moment ago: report that as a conflict.
    select * into current_row from public.racine_data where id = row_id;
  elsif force or current_row.updated_at = expected_updated_at then
    update public.racine_data set data = new_data, updated_at = stamp where id = row_id;
    return jsonb_build_object('ok', true, 'updated_at', stamp);
  end if;

  return jsonb_build_object(
    'ok', false,
    'conflict', true,
    'server_updated_at', current_row.updated_at,
    'server_data', current_row.data
  );
end;
$$;

-- contact_id → hash for every photo in the cloud, so a device knows what to send.
create or replace function public.list_racine_photos(secret text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(contact_id, hash), '{}'::jsonb)
    from public.racine_photos
   where owner = public.racine_owner(secret);
$$;

-- contact_id → {hash, photo} for the asked contacts.
create or replace function public.get_racine_photos(secret text, contact_ids text[])
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(contact_id, jsonb_build_object('hash', hash, 'photo', photo)), '{}'::jsonb)
    from public.racine_photos
   where owner = public.racine_owner(secret)
     and contact_id = any(contact_ids);
$$;

-- Stores one contact's photo; photo = null removes it.
create or replace function public.set_racine_photo(secret text, contact_id text, hash text, photo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  row_owner text := public.racine_owner(secret);
begin
  if photo is null then
    delete from public.racine_photos p where p.owner = row_owner and p.contact_id = set_racine_photo.contact_id;
    return;
  end if;
  if photo not like 'data:image/%' or length(photo) > 1024 * 1024 then
    raise exception 'A photo must be an image data URL under 1 MB.' using errcode = '22023';
  end if;
  insert into public.racine_photos (owner, contact_id, hash, photo, updated_at)
  values (row_owner, set_racine_photo.contact_id, set_racine_photo.hash, set_racine_photo.photo, now())
  on conflict (owner, contact_id) do update
    set hash = excluded.hash, photo = excluded.photo, updated_at = excluded.updated_at;
end;
$$;

-- Functions are executable by everyone by default: close that, then open
-- exactly the ones the app calls.
revoke execute on function public.racine_owner(text) from public, anon, authenticated;
revoke execute on function public.get_racine_version(text) from public;
revoke execute on function public.get_racine_data(text) from public;
revoke execute on function public.set_racine_data(text, jsonb, timestamptz, boolean) from public;
revoke execute on function public.list_racine_photos(text) from public;
revoke execute on function public.get_racine_photos(text, text[]) from public;
revoke execute on function public.set_racine_photo(text, text, text, text) from public;

grant execute on function public.get_racine_version(text) to anon;
grant execute on function public.get_racine_data(text) to anon;
grant execute on function public.set_racine_data(text, jsonb, timestamptz, boolean) to anon;
grant execute on function public.list_racine_photos(text) to anon;
grant execute on function public.get_racine_photos(text, text[]) to anon;
grant execute on function public.set_racine_photo(text, text, text, text) to anon;
