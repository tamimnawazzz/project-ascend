-- Fix: analytics_series accepted a reversed date range (end before start) and returned an empty
-- result instead of an error. The range check lived only in private.focus_slices, which the
-- planner never evaluates when the zero-fill bucket list is empty. Validate up front instead.

create or replace function private.check_analytics_range(p_from date, p_to date)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 3700 then
    raise exception 'Date range must be 1–3700 days' using errcode = 'check_violation';
  end if;
end;
$$;

create or replace function public.analytics_series(
  p_from date,
  p_to date,
  p_bucket text default 'day',
  p_goal_id uuid default null,
  p_project_id uuid default null,
  p_task_id uuid default null,
  p_assignment text default 'all')
returns table (bucket_start date, focus_seconds integer, sessions integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.focus_require_user();
  v_ws smallint;
begin
  perform private.check_analytics_range(p_from, p_to);
  if p_bucket not in ('day', 'week', 'month') then
    raise exception 'Unknown bucket %', p_bucket using errcode = 'check_violation';
  end if;
  if p_assignment not in ('all', 'assigned', 'unassigned') then
    raise exception 'Unknown assignment filter %', p_assignment using errcode = 'check_violation';
  end if;
  select week_start into v_ws from public.profiles where id = v_uid;
  v_ws := coalesce(v_ws, 1);

  return query
    with slices as (
      select * from private.focus_slices(v_uid, p_from, p_to, p_goal_id, p_project_id, p_task_id, p_assignment)
    ),
    keyed as (
      select case p_bucket
               when 'day' then sl.day
               when 'week' then private.week_start_of(sl.day, v_ws)
               else date_trunc('month', sl.day)::date
             end as b,
             sl.seconds, sl.session_id
      from slices sl
    ),
    buckets as (
      select distinct case p_bucket
               when 'day' then d::date
               when 'week' then private.week_start_of(d::date, v_ws)
               else date_trunc('month', d)::date
             end as b
      from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') as d
    )
    select buckets.b,
           coalesce(sum(keyed.seconds), 0)::integer,
           count(distinct keyed.session_id)::integer
    from buckets
    left join keyed on keyed.b = buckets.b
    group by buckets.b
    order by buckets.b;
end;
$$;

revoke execute on all functions in schema private from public, anon, authenticated;
