-- Phase 3 · Focus analytics (PRD ANLY-1…6)
--
-- All analytics are computed here from focus_segments, never in the browser from raw
-- sessions. Only closed segments of non-discarded sessions count. Segments are split at the
-- user's local midnight (profile timezone, DST-safe). Note: history is bucketed using the
-- CURRENT profile timezone; changing timezone re-buckets past days (documented trade-off).

create index if not exists focus_segments_user_ended_idx on public.focus_segments (user_id, ended_at);

-- ---------------------------------------------------------------------------
-- Core: per-day slices of focus within [p_from, p_to] (local dates), with filters.
-- ---------------------------------------------------------------------------
create or replace function private.focus_slices(
  p_uid uuid,
  p_from date,
  p_to date,
  p_goal_id uuid default null,
  p_project_id uuid default null,
  p_task_id uuid default null,
  p_assignment text default 'all')
returns table (day date, seconds numeric, session_id uuid, task_id uuid, project_id uuid, goal_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tz text;
begin
  if p_to < p_from or p_to - p_from > 3700 then
    raise exception 'Date range must be 1–3700 days' using errcode = 'check_violation';
  end if;
  if p_assignment not in ('all', 'assigned', 'unassigned') then
    raise exception 'Unknown assignment filter %', p_assignment using errcode = 'check_violation';
  end if;
  select timezone into v_tz from public.profiles where id = p_uid;
  v_tz := coalesce(v_tz, 'UTC');

  return query
    with days as (
      select d::date as day,
             (d::date)::timestamp at time zone v_tz as ds,
             (d::date + 1)::timestamp at time zone v_tz as de
      from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') as d
    ),
    segs as (
      select g.started_at, g.ended_at, s.id as sid, s.task_id as tid, s.project_id as pid, s.goal_id as gid
      from public.focus_segments g
      join public.focus_sessions s on s.id = g.session_id
      where g.user_id = p_uid
        and s.status <> 'discarded'
        and g.ended_at is not null
        and g.ended_at > (p_from::timestamp at time zone v_tz)
        and g.started_at < ((p_to + 1)::timestamp at time zone v_tz)
        and (p_goal_id is null or s.goal_id = p_goal_id)
        and (p_project_id is null or s.project_id = p_project_id)
        and (p_task_id is null or s.task_id = p_task_id
             or s.task_id in (select t.id from public.tasks t where t.parent_task_id = p_task_id))
        and (p_assignment = 'all'
             or (p_assignment = 'assigned' and coalesce(s.task_id, s.project_id, s.goal_id) is not null)
             or (p_assignment = 'unassigned' and coalesce(s.task_id, s.project_id, s.goal_id) is null))
    )
    -- Inner join: only real overlaps (Postgres LEAST/GREATEST ignore NULLs).
    select days.day,
           extract(epoch from (least(segs.ended_at, days.de) - greatest(segs.started_at, days.ds))),
           segs.sid, segs.tid, segs.pid, segs.gid
    from segs
    join days on segs.started_at < days.de and segs.ended_at > days.ds;
end;
$$;

create or replace function private.week_start_of(p_day date, p_week_start smallint)
returns date
language sql
immutable
set search_path = ''
as $$
  select p_day - ((extract(dow from p_day)::int - p_week_start + 7) % 7);
$$;

-- ---------------------------------------------------------------------------
-- Time series: focus per day / week / month, zero-filled.
-- ---------------------------------------------------------------------------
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
  if p_bucket not in ('day', 'week', 'month') then
    raise exception 'Unknown bucket %', p_bucket using errcode = 'check_violation';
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

-- ---------------------------------------------------------------------------
-- Breakdown by goal / project / task (null id = none / unassigned).
-- ---------------------------------------------------------------------------
create or replace function public.analytics_breakdown(
  p_from date,
  p_to date,
  p_group text,
  p_goal_id uuid default null,
  p_project_id uuid default null,
  p_task_id uuid default null,
  p_assignment text default 'all')
returns table (id uuid, focus_seconds integer, sessions integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.focus_require_user();
begin
  if p_group not in ('goal', 'project', 'task') then
    raise exception 'Unknown group %', p_group using errcode = 'check_violation';
  end if;
  return query
    select case p_group when 'goal' then sl.goal_id when 'project' then sl.project_id else sl.task_id end,
           sum(sl.seconds)::integer,
           count(distinct sl.session_id)::integer
    from private.focus_slices(v_uid, p_from, p_to, p_goal_id, p_project_id, p_task_id, p_assignment) sl
    group by 1
    order by 2 desc;
end;
$$;

-- ---------------------------------------------------------------------------
-- Period summary.
-- ---------------------------------------------------------------------------
create or replace function public.analytics_summary(
  p_from date,
  p_to date,
  p_goal_id uuid default null,
  p_project_id uuid default null,
  p_task_id uuid default null,
  p_assignment text default 'all')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.focus_require_user();
  v_result jsonb;
begin
  with slices as (
    select * from private.focus_slices(v_uid, p_from, p_to, p_goal_id, p_project_id, p_task_id, p_assignment)
  ),
  per_day as (select day, sum(seconds) as s from slices group by day),
  per_session as (select session_id, sum(seconds) as s from slices group by session_id)
  select jsonb_build_object(
    'total_seconds', coalesce((select sum(s) from per_day), 0)::integer,
    'sessions', (select count(*) from per_session)::integer,
    'active_days', (select count(*) from per_day where s >= 60)::integer,
    'best_day', (select jsonb_build_object('day', day, 'seconds', s::integer) from per_day order by s desc, day limit 1),
    'longest_session_seconds', coalesce((select max(s) from per_session), 0)::integer
  ) into v_result;
  return v_result;
end;
$$;

-- ---------------------------------------------------------------------------
-- Lifetime records and streaks (a day counts towards a streak with >= 1 minute of focus).
-- ---------------------------------------------------------------------------
create or replace function public.analytics_records()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.focus_require_user();
  v_tz text;
  v_today date;
  v_first date;
  v_result jsonb;
begin
  select timezone into v_tz from public.profiles where id = v_uid;
  v_tz := coalesce(v_tz, 'UTC');
  v_today := (now() at time zone v_tz)::date;
  select (min(g.started_at) at time zone v_tz)::date into v_first
    from public.focus_segments g join public.focus_sessions s on s.id = g.session_id
    where g.user_id = v_uid and s.status <> 'discarded' and g.ended_at is not null;

  if v_first is null then
    return jsonb_build_object(
      'total_seconds', 0, 'total_sessions', 0, 'first_day', null, 'best_day', null,
      'longest_session', null, 'current_streak', 0, 'longest_streak', 0, 'active_days', 0);
  end if;
  v_first := greatest(v_first, v_today - 3650);

  with daily as (
    select day, sum(seconds) as s
    from private.focus_slices(v_uid, v_first, v_today)
    group by day
  ),
  active as (select day from daily where s >= 60),
  islands as (
    select day, day - (row_number() over (order by day))::int as grp from active
  ),
  runs as (select min(day) as start_day, max(day) as end_day, count(*)::int as len from islands group by grp)
  select jsonb_build_object(
    'total_seconds', coalesce((select sum(total_focus_seconds) from public.focus_sessions
                               where user_id = v_uid and status = 'completed'), 0),
    'total_sessions', (select count(*) from public.focus_sessions where user_id = v_uid and status = 'completed'),
    'first_day', v_first,
    'active_days', (select count(*) from active),
    'best_day', (select jsonb_build_object('day', day, 'seconds', s::integer) from daily order by s desc, day limit 1),
    'longest_session', (select jsonb_build_object('id', id, 'seconds', total_focus_seconds, 'started_at', started_at)
                        from public.focus_sessions where user_id = v_uid and status = 'completed'
                        order by total_focus_seconds desc, started_at limit 1),
    -- Today without focus yet does not break a streak that ran until yesterday.
    'current_streak', coalesce((select len from runs where end_day >= v_today - 1 order by end_day desc limit 1), 0),
    'longest_streak', coalesce((select max(len) from runs), 0)
  ) into v_result;
  return v_result;
end;
$$;

-- focus_daily_totals (Phase 2) now delegates to the shared slicing logic.
create or replace function public.focus_daily_totals(p_from date, p_to date)
returns table (day date, focus_seconds integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_to < p_from or p_to - p_from > 400 then
    raise exception 'Date range must be 1–400 days' using errcode = 'check_violation';
  end if;
  return query select s.bucket_start, s.focus_seconds from public.analytics_series(p_from, p_to, 'day') s;
end;
$$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function
  public.analytics_series(date, date, text, uuid, uuid, uuid, text),
  public.analytics_breakdown(date, date, text, uuid, uuid, uuid, text),
  public.analytics_summary(date, date, uuid, uuid, uuid, text),
  public.analytics_records(),
  public.focus_daily_totals(date, date)
  from public, anon;
grant execute on function
  public.analytics_series(date, date, text, uuid, uuid, uuid, text),
  public.analytics_breakdown(date, date, text, uuid, uuid, uuid, text),
  public.analytics_summary(date, date, uuid, uuid, uuid, text),
  public.analytics_records(),
  public.focus_daily_totals(date, date)
  to authenticated;
