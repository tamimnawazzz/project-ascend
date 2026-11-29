-- Phase 3 database tests: analytics series, buckets, filters, breakdowns, summaries,
-- records/streaks, validation and isolation. Fixtures are inserted as postgres with known
-- durations so every expected number is exact.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create schema tests;
grant usage on schema tests to authenticated, anon;

create function tests.create_user(p_email text, p_tz text default 'UTC')
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                          email_confirmed_at, raw_user_meta_data, created_at, updated_at)
  values (v_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
          p_email, '', now(), jsonb_build_object('timezone', p_tz), now(), now());
  return v_id;
end $$;

create function tests.as_user(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

create function tests.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
end $$;

create table tests.ids (k text primary key, v uuid not null);
create function tests.id(p_k text) returns uuid language sql stable as $$ select v from tests.ids where k = p_k $$;
create function tests.keep(p_k text, p_v uuid) returns uuid language sql as $$
  insert into tests.ids values (p_k, p_v) on conflict (k) do update set v = excluded.v returning v $$;

-- A session with one or more closed segments: p_segs = array of [start, end] UTC timestamps.
create function tests.session(p_user uuid, p_status text, p_task uuid, p_project uuid, p_goal uuid,
                              p_segs timestamptz[][])
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_total int := 0; i int;
begin
  for i in 1 .. array_length(p_segs, 1) loop
    v_total := v_total + extract(epoch from (p_segs[i][2] - p_segs[i][1]))::int;
  end loop;
  insert into public.focus_sessions (user_id, mode, status, task_id, project_id, goal_id, started_at, ended_at,
                                     total_focus_seconds)
  values (p_user, 'stopwatch', p_status, p_task, p_project, p_goal, p_segs[1][1],
          p_segs[array_length(p_segs, 1)][2], case when p_status = 'completed' then v_total else 0 end)
  returning id into v_id;
  for i in 1 .. array_length(p_segs, 1) loop
    insert into public.focus_segments (user_id, session_id, started_at, ended_at)
    values (p_user, v_id, p_segs[i][1], p_segs[i][2]);
  end loop;
  return v_id;
end $$;

grant execute on all functions in schema tests to authenticated, anon;
grant select on tests.ids to authenticated, anon;

-- ---------------------------------------------------------------------------
-- Fixtures (alice: UTC, week starts Monday)
-- ---------------------------------------------------------------------------
select tests.keep('alice', tests.create_user('alice@analytics.test', 'UTC'));
select tests.keep('bob', tests.create_user('bob@analytics.test', 'UTC'));
select tests.keep('carol', tests.create_user('carol@analytics.test', 'UTC'));

insert into public.goals (id, user_id, title) values
  (tests.keep('g1', gen_random_uuid()), tests.id('alice'), 'Goal 1'),
  (tests.keep('g2', gen_random_uuid()), tests.id('alice'), 'Goal 2');
insert into public.projects (id, user_id, title, goal_id) values
  (tests.keep('p1', gen_random_uuid()), tests.id('alice'), 'Project 1', tests.id('g1'));
insert into public.tasks (id, user_id, title, project_id) values
  (tests.keep('t1', gen_random_uuid()), tests.id('alice'), 'Task 1', tests.id('p1'));
insert into public.tasks (id, user_id, title, goal_id) values
  (tests.keep('t2', gen_random_uuid()), tests.id('alice'), 'Task 2', tests.id('g2'));
insert into public.tasks (id, user_id, title, parent_task_id) values
  (tests.keep('t1a', gen_random_uuid()), tests.id('alice'), 'Subtask 1a', tests.id('t1'));

-- S1 Mon 2 Nov 09:00–10:00 on T1 (3600)
select tests.session(tests.id('alice'), 'completed', tests.id('t1'), tests.id('p1'), tests.id('g1'),
  array[['2026-11-02 09:00Z', '2026-11-02 10:00Z']]::timestamptz[][]);
-- S2 Mon 2 Nov 14:00–14:30 on subtask T1a (1800)
select tests.session(tests.id('alice'), 'completed', tests.id('t1a'), tests.id('p1'), tests.id('g1'),
  array[['2026-11-02 14:00Z', '2026-11-02 14:30Z']]::timestamptz[][]);
-- S3 Tue 3 Nov 23:30 → Wed 4 Nov 00:30 on T2 (1800 + 1800)
select tests.session(tests.id('alice'), 'completed', tests.id('t2'), null, tests.id('g2'),
  array[['2026-11-03 23:30Z', '2026-11-04 00:30Z']]::timestamptz[][]);
-- S4 Tue 10 Nov 08:00–08:20 unassigned (1200)
select tests.session(tests.id('alice'), 'completed', null, null, null,
  array[['2026-11-10 08:00Z', '2026-11-10 08:20Z']]::timestamptz[][]);
-- S5 discarded on G1 — must never count
select tests.session(tests.id('alice'), 'discarded', null, null, tests.id('g1'),
  array[['2026-11-02 11:00Z', '2026-11-02 12:00Z']]::timestamptz[][]);
-- S6 Thu 5 Nov on T2 with a pause: 10:00–10:10 and 10:20–10:40 (1800 in one session)
select tests.session(tests.id('alice'), 'completed', tests.id('t2'), null, tests.id('g2'),
  array[['2026-11-05 10:00Z', '2026-11-05 10:10Z'], ['2026-11-05 10:20Z', '2026-11-05 10:40Z']]::timestamptz[][]);

-- Carol: streak fixtures relative to today (UTC)
select tests.session(tests.id('carol'), 'completed', null, null, null,
  array[[(current_date - n)::timestamp + time '10:00', (current_date - n)::timestamp + time '10:10']]::timestamptz[][])
  from unnest(array[1, 2, 8, 9, 10]) as n;
-- 30 seconds on day -3 does not count towards a streak
select tests.session(tests.id('carol'), 'completed', null, null, null,
  array[[(current_date - 3)::timestamp + time '10:00', (current_date - 3)::timestamp + time '10:00:30']]::timestamptz[][]);

-- ---------------------------------------------------------------------------
-- Series
-- ---------------------------------------------------------------------------
select tests.as_user(tests.id('alice'));

select results_eq(
  $$select bucket_start, focus_seconds from analytics_series('2026-11-02', '2026-11-05')$$,
  $$values (date '2026-11-02', 5400), (date '2026-11-03', 1800), (date '2026-11-04', 1800), (date '2026-11-05', 1800)$$,
  'daily series: subtask included, midnight split, discarded excluded');
select is((select count(*)::int from analytics_series('2026-11-01', '2026-11-30')), 30,
  'daily series is zero-filled for every day');
select is((select sum(focus_seconds)::int from analytics_series('2026-11-01', '2026-11-30')), 12000,
  'November total = 12000 s');
select is((select sessions from analytics_series('2026-11-05', '2026-11-05')), 1,
  'a paused session counts as one session');
select results_eq(
  $$select bucket_start, focus_seconds from analytics_series('2026-11-01', '2026-11-15', 'week')$$,
  $$values (date '2026-10-26', 0), (date '2026-11-02', 10800), (date '2026-11-09', 1200)$$,
  'weekly buckets start on the user''s week start (Monday)');
select results_eq(
  $$select bucket_start, focus_seconds from analytics_series('2026-10-01', '2026-11-30', 'month')$$,
  $$values (date '2026-10-01', 0), (date '2026-11-01', 12000)$$,
  'monthly buckets');

-- Week start follows the profile
update profiles set week_start = 0 where id = auth.uid();
select results_eq(
  $$select bucket_start, focus_seconds from analytics_series('2026-11-02', '2026-11-10', 'week')$$,
  $$values (date '2026-11-01', 10800), (date '2026-11-08', 1200)$$,
  'Sunday week start moves the buckets');
update profiles set week_start = 1 where id = auth.uid();

-- ---------------------------------------------------------------------------
-- Filters
-- ---------------------------------------------------------------------------
select is((select sum(focus_seconds)::int from analytics_series('2026-11-01', '2026-11-30', 'day', tests.id('g1'))), 5400, 'goal 1 filter');
select is((select sum(focus_seconds)::int from analytics_series('2026-11-01', '2026-11-30', 'day', tests.id('g2'))), 5400, 'goal 2 filter');
select is((select sum(focus_seconds)::int from analytics_series('2026-11-01', '2026-11-30', 'day', null, tests.id('p1'))), 5400, 'project filter');
select is((select sum(focus_seconds)::int from analytics_series('2026-11-01', '2026-11-30', 'day', null, null, tests.id('t1'))), 5400,
  'task filter includes its subtasks');
select is((select sum(focus_seconds)::int from analytics_series('2026-11-01', '2026-11-30', 'day', null, null, tests.id('t1a'))), 1800, 'subtask filter');
select is((select sum(focus_seconds)::int from analytics_series('2026-11-01', '2026-11-30', 'day', null, null, null, 'assigned')), 10800, 'assigned only');
select is((select sum(focus_seconds)::int from analytics_series('2026-11-01', '2026-11-30', 'day', null, null, null, 'unassigned')), 1200, 'unassigned only');

-- ---------------------------------------------------------------------------
-- Breakdowns (sum equals total)
-- ---------------------------------------------------------------------------
-- g1 and g2 tie (5400 s, 2 sessions each), so compare as a set: tie order is not defined.
select set_eq(
  $$select id, focus_seconds, sessions from analytics_breakdown('2026-11-01', '2026-11-30', 'goal')$$,
  format($$values (%L::uuid, 5400, 2), (%L::uuid, 5400, 2), (null::uuid, 1200, 1)$$, tests.id('g2'), tests.id('g1')),
  'breakdown by goal (null = unassigned)');
select is((select sum(focus_seconds)::int from analytics_breakdown('2026-11-01', '2026-11-30', 'project')), 12000,
  'project breakdown sums to the total');
select is((select array_agg(focus_seconds) from analytics_breakdown('2026-11-01', '2026-11-30', 'goal')),
  array[5400, 5400, 1200], 'breakdown is sorted by time, largest first');
select is((select focus_seconds from analytics_breakdown('2026-11-01', '2026-11-30', 'task') where id = tests.id('t2')), 5400,
  'task breakdown for task 2');
select is((select focus_seconds from analytics_breakdown('2026-11-04', '2026-11-04', 'goal') where id = tests.id('g2')), 1800,
  'breakdown respects the range (only the after-midnight half)');

-- ---------------------------------------------------------------------------
-- Summary
-- ---------------------------------------------------------------------------
select is(analytics_summary('2026-11-01', '2026-11-30'),
  jsonb_build_object('total_seconds', 12000, 'sessions', 5, 'active_days', 5,
                     'best_day', jsonb_build_object('day', '2026-11-02', 'seconds', 5400),
                     'longest_session_seconds', 3600),
  'period summary');
select is((analytics_summary('2026-11-04', '2026-11-04') ->> 'total_seconds')::int, 1800, 'single-day summary');
select is((analytics_summary('2026-12-01', '2026-12-31') ->> 'total_seconds')::int, 0, 'empty period totals 0');
select is(analytics_summary('2026-12-01', '2026-12-31') -> 'best_day', 'null'::jsonb, 'empty period has no best day');

-- ---------------------------------------------------------------------------
-- Records
-- ---------------------------------------------------------------------------
select is((analytics_records() ->> 'total_seconds')::int, 12000, 'lifetime focus excludes discarded');
select is((analytics_records() ->> 'total_sessions')::int, 5, 'lifetime sessions');
select is(analytics_records() -> 'best_day', jsonb_build_object('day', '2026-11-02', 'seconds', 5400), 'best day ever');
select is((analytics_records() -> 'longest_session' ->> 'seconds')::int, 3600, 'longest session');
select is((analytics_records() ->> 'first_day'), '2026-11-02', 'first focus day');

select tests.as_user(tests.id('carol'));
select is((analytics_records() ->> 'current_streak')::int, 2, 'current streak counts yesterday and the day before');
select is((analytics_records() ->> 'longest_streak')::int, 3, 'longest streak');
select is((analytics_records() ->> 'active_days')::int, 5, 'a 30-second day is not an active day');

-- ---------------------------------------------------------------------------
-- Validation
-- ---------------------------------------------------------------------------
select throws_ok($$select * from analytics_series('2026-11-01', '2026-11-30', 'year')$$, '23514', null, 'unknown bucket rejected');
select throws_ok($$select * from analytics_breakdown('2026-11-01', '2026-11-30', 'tag')$$, '23514', null, 'unknown group rejected');
select throws_ok($$select * from analytics_series('2026-11-30', '2026-11-01')$$, '23514', null, 'reversed range rejected');
select throws_ok($$select * from analytics_series('2000-01-01', '2026-11-30')$$, '23514', null, 'over-long range rejected');
select throws_ok($$select * from analytics_series('2026-11-01', '2026-11-30', 'day', null, null, null, 'some')$$, '23514', null,
  'unknown assignment filter rejected');

-- ---------------------------------------------------------------------------
-- Isolation
-- ---------------------------------------------------------------------------
select tests.as_user(tests.id('bob'));
select is((select sum(focus_seconds)::int from analytics_series('2026-11-01', '2026-11-30')), 0, 'other user sees no focus');
select is((select count(*)::int from analytics_breakdown('2026-11-01', '2026-11-30', 'goal')), 0, 'other user gets no breakdown');
select is((select sum(focus_seconds)::int from analytics_series('2026-11-01', '2026-11-30', 'day', tests.id('g1'))), 0,
  'filtering by another user''s goal returns nothing');
select is((analytics_records() ->> 'total_sessions')::int, 0, 'other user has no records');

select tests.as_anon();
select throws_ok($$select * from analytics_series('2026-11-01', '2026-11-30')$$, '42501', null, 'anon cannot read analytics');
select throws_ok($$select analytics_records()$$, '42501', null, 'anon cannot read records');

select * from finish();
rollback;
