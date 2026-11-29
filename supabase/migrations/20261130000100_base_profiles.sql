-- Phase 1 · Base helpers and user profiles
-- Conventions: see DATABASE_SCHEMA.md. Every user-owned table has RLS with explicit
-- SELECT/INSERT/UPDATE/DELETE policies. anon gets nothing.

-- ---------------------------------------------------------------------------
-- Private schema for internal helpers that must never be callable via the API.
-- ---------------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- updated_at maintenance
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Is this a valid IANA timezone name?
create or replace function private.is_valid_timezone(p_tz text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from pg_catalog.pg_timezone_names where name = p_tz);
$$;

-- Raises unless the row p_id in p_table belongs to p_user. Used by ownership triggers so a
-- user can never link their rows to someone else's goal/project/task, even by guessing ids.
create or replace function private.assert_owned(p_table regclass, p_id uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
begin
  if p_id is null then
    return;
  end if;
  execute format('select user_id from %s where id = $1', p_table) into v_owner using p_id;
  if v_owner is null or v_owner <> p_user then
    raise exception 'Referenced % not found', p_table
      using errcode = 'foreign_key_violation';
  end if;
end;
$$;

-- Marks the current transaction as running inside a trusted RPC. Tables with fields that
-- only RPCs may change (completion state, rewards) check this flag in their triggers.
create or replace function private.enter_rpc()
returns void
language sql
set search_path = ''
as $$
  select pg_catalog.set_config('ascend.rpc', 'on', true);
$$;

-- Every RPC that calls enter_rpc() calls exit_rpc() before returning, so the flag never
-- outlives the RPC (an exception aborts the transaction, which discards it anyway).
create or replace function private.exit_rpc()
returns void
language sql
set search_path = ''
as $$
  select pg_catalog.set_config('ascend.rpc', '', true);
$$;

create or replace function private.in_rpc()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(pg_catalog.current_setting('ascend.rpc', true), '') = 'on';
$$;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) between 1 and 80),
  timezone text not null default 'UTC',
  week_start smallint not null default 1 check (week_start between 0 and 6), -- 0 = Sunday
  onboarding_done boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is 'One row per auth user; created by trigger on sign-up.';

-- Trigger functions that call private helpers are SECURITY DEFINER: the private schema is
-- not visible to API roles, so the helpers must run as the function owner.
create or replace function private.validate_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_valid_timezone(new.timezone) then
    raise exception 'Unknown timezone: %', new.timezone using errcode = 'check_violation';
  end if;
  if tg_op = 'UPDATE' and new.id <> old.id then
    raise exception 'Profile id cannot change' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger profiles_validate before insert or update on public.profiles
  for each row execute function private.validate_profile();
create trigger profiles_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();

-- Create the profile when a user signs up. Timezone and name come from sign-up metadata
-- when valid, otherwise defaults.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tz text := new.raw_user_meta_data ->> 'timezone';
  v_name text := nullif(btrim(left(new.raw_user_meta_data ->> 'display_name', 80)), '');
begin
  if v_tz is null or not private.is_valid_timezone(v_tz) then
    v_tz := 'UTC';
  end if;
  insert into public.profiles (id, display_name, timezone) values (new.id, v_name, v_tz);
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

alter table public.profiles enable row level security;

create policy profiles_select on public.profiles for select to authenticated
  using ((select auth.uid()) = id);
-- Profiles are created only by the sign-up trigger and removed only by account deletion.
create policy profiles_insert on public.profiles for insert to authenticated
  with check (false);
create policy profiles_update on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy profiles_delete on public.profiles for delete to authenticated
  using (false);

revoke all on table public.profiles from anon, authenticated;
grant select, update (display_name, timezone, week_start, onboarding_done)
  on table public.profiles to authenticated;

-- The user's current local date, using their profile timezone.
create or replace function public.user_today()
returns date
language sql
stable
security invoker
set search_path = ''
as $$
  select (now() at time zone coalesce(
    (select p.timezone from public.profiles p where p.id = auth.uid()), 'UTC'))::date;
$$;

revoke execute on function public.user_today() from public, anon;
grant execute on function public.user_today() to authenticated;

-- Internal helpers are not part of the API.
revoke execute on all functions in schema private from public, anon, authenticated;
