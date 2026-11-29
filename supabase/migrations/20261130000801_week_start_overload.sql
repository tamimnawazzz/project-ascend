-- Fix: private.evaluate_progress and public.status_overview call
-- private.week_start_of(date, coalesce(<smallint>, 1)), which Postgres types as integer, and no
-- (date, integer) overload existed. Because evaluation runs on every XP award (trigger on
-- user_progression), this broke task completion, focus finish and habit check-ins.
-- Add an integer overload that delegates to the smallint version.

create or replace function private.week_start_of(p_day date, p_week_start integer)
returns date
language sql
immutable
set search_path = ''
as $$
  select private.week_start_of(p_day, p_week_start::smallint);
$$;

revoke execute on all functions in schema private from public, anon, authenticated;
