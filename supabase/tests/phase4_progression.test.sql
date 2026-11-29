-- Phase 4 database tests: level curve, ranks, config, habits, challenges, achievements,
-- status overview, isolation.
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
create function tests.as_postgres() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
create table tests.ids (k text primary key, v uuid not null);
create function tests.id(p_k text) returns uuid language sql stable as $$ select v from tests.ids where k = p_k $$;
create function tests.keep(p_k text, p_v uuid) returns uuid language sql as $$
  insert into tests.ids values (p_k, p_v) on conflict (k) do update set v = excluded.v returning v $$;
grant execute on all functions in schema tests to authenticated, anon;
grant select, insert, update on tests.ids to authenticated, anon;

select tests.keep('alice', tests.create_user('alice@p4.test'));
select tests.keep('bob', tests.create_user('bob@p4.test'));

-- ---------------------------------------------------------------------------
-- Level curve: XP to go from L to L+1 = round(100 × L^1.5), cumulative thresholds
-- ---------------------------------------------------------------------------
select results_eq(
  $$select x, (select row(l.level, l.level_start_xp, l.next_level_xp)::text from level_for_xp(x) l)
    from unnest(array[0, 99, 100, 382, 383, 902, 903, 1703, 2820, 2821]::bigint[]) as x$$,
  $$values (0::bigint, '(1,0,100)'), (99, '(1,0,100)'), (100, '(2,100,383)'), (382, '(2,100,383)'),
           (383, '(3,383,903)'), (902, '(3,383,903)'), (903, '(4,903,1703)'), (1703, '(5,1703,2821)'),
           (2820, '(5,1703,2821)'), (2821, '(6,2821,4291)')$$,
  'level thresholds follow 100 × level^1.5 cumulatively');
select is((select level from level_for_xp(-5)), 1, 'negative XP is level 1');

select results_eq(
  $$select x, rank_for_xp(x) from unnest(array[0, 999, 1000, 2999, 3000, 6999, 7000, 14999, 15000, 29999, 30000, 1000000]::bigint[]) x$$,
  $$values (0::bigint, 'E'), (999, 'E'), (1000, 'D'), (2999, 'D'), (3000, 'C'), (6999, 'C'),
           (7000, 'B'), (14999, 'B'), (15000, 'A'), (29999, 'A'), (30000, 'S'), (1000000, 'S')$$,
  'rank boundaries E–S');

-- Config is centralised: changing it changes the curve
update progression_config set level_base = 200;
select is((select level from level_for_xp(199)), 1, 'with base 200, 199 XP is level 1');
select is((select level from level_for_xp(200)), 2, 'with base 200, 200 XP is level 2');
update progression_config set level_base = 100;

-- ---------------------------------------------------------------------------
-- Habits
-- ---------------------------------------------------------------------------
select tests.as_user(tests.id('alice'));
with r as (insert into habits (title) values ('Read 10 pages') returning id) select tests.keep('h_daily', id) from r;
with r as (insert into habits (title, schedule, weekdays)
           values ('Gym', 'weekdays', array[((extract(dow from user_today())::int + 1) % 7)::smallint]) returning id)
  select tests.keep('h_other_day', id) from r;
with r as (insert into habits (title, status) values ('Old habit', 'archived') returning id) select tests.keep('h_arch', id) from r;

select throws_ok($$insert into habits (title, schedule, weekdays) values ('x', 'weekdays', '{}')$$, '23514', null,
  'weekday habits need at least one day');
select throws_ok($$insert into habit_logs (user_id, habit_id, log_date) values (auth.uid(), tests.id('h_daily'), user_today())$$,
  '42501', null, 'client cannot write habit logs directly');

select is((complete_habit(tests.id('h_daily')) ->> 'xp_awarded')::int, 5, 'checking in a habit awards 5 XP');
select is((complete_habit(tests.id('h_daily')) ->> 'xp_awarded')::int, 0, 'checking in again awards nothing');
select is((select count(*)::int from habit_logs where habit_id = tests.id('h_daily')), 1, 'one log per day');
select is((complete_habit(tests.id('h_daily'), user_today() - 1) ->> 'xp_awarded')::int, 5,
  'yesterday can be checked in (late-night logging)');
select throws_ok($$select complete_habit(tests.id('h_daily'), user_today() - 2)$$, '23514', null, 'older days are rejected');
select throws_ok($$select complete_habit(tests.id('h_daily'), user_today() + 1)$$, '23514', null, 'future days are rejected');
select throws_ok($$select complete_habit(tests.id('h_other_day'))$$, '23514', null, 'unscheduled day is rejected');
select throws_ok($$select complete_habit(tests.id('h_arch'))$$, '23514', null, 'archived habit is rejected');

select lives_ok($$select uncomplete_habit(tests.id('h_daily'))$$, 'a check-in can be undone');
select is((select count(*)::int from habit_logs where habit_id = tests.id('h_daily') and log_date = user_today()), 0,
  'undo removes today''s log');
select is((complete_habit(tests.id('h_daily')) ->> 'xp_awarded')::int, 0, 're-checking in after undo awards nothing');

-- ---------------------------------------------------------------------------
-- Challenges
-- ---------------------------------------------------------------------------
select isnt((select completed_at from user_challenges where challenge_code = 'daily_habits_all' and period_start = user_today()),
  null, 'checking in every habit scheduled today completes the daily quest');
select is((select count(*)::int from xp_transactions where event_type = 'daily_challenge'), 1, 'daily quest XP once');
select is((select amount from xp_transactions where event_type = 'daily_challenge'), 25, 'daily quest worth 25 XP');

-- Three planned tasks completed today
with r as (insert into tasks (title, status) select 'T' || g, 'planned' from generate_series(1, 3) g returning id)
  select complete_task(id) from r;
select isnt((select completed_at from user_challenges where challenge_code = 'daily_tasks_3' and period_start = user_today()),
  null, 'completing 3 tasks completes the daily task quest');

-- 61 minutes of focus today (inserted as postgres), then the status screen evaluates
select tests.as_postgres();
with s as (
  insert into public.focus_sessions (user_id, mode, status, started_at, ended_at, total_focus_seconds)
  values (tests.id('alice'), 'stopwatch', 'completed', current_date + time '00:01', current_date + time '01:02', 3660)
  returning id)
insert into public.focus_segments (user_id, session_id, started_at, ended_at)
select tests.id('alice'), id, current_date + time '00:01', current_date + time '01:02' from s;

select tests.as_user(tests.id('alice'));
select is(jsonb_array_length(status_overview() -> 'challenges'), 6, 'status shows 3 daily + 3 weekly challenges');
select isnt((select completed_at from user_challenges where challenge_code = 'daily_focus_60' and period_start = user_today()),
  null, '60 minutes of focus completes the daily focus quest');
select is((select progress from user_challenges where challenge_code = 'weekly_focus_600'), 61, 'weekly focus progress in minutes');
select is((select completed_at from user_challenges where challenge_code = 'weekly_focus_600'), null, 'weekly challenge not yet done');
select is((select count(*)::int from xp_transactions where event_type = 'daily_challenge'), 3, 'three daily quests awarded');
select lives_ok($$select status_overview()$$, 're-evaluating is safe');
select is((select count(*)::int from xp_transactions where event_type = 'daily_challenge'), 3, 'no duplicate quest XP');

-- ---------------------------------------------------------------------------
-- Achievements and status
-- ---------------------------------------------------------------------------
select is((select count(*)::int from user_achievements where achievement_code in ('first_focus', 'focus_1h', 'tasks_1', 'habits_1')), 4,
  'first focus, 1 hour, first task and first habit unlocked');
select is((select count(*)::int from user_achievements where achievement_code = 'milestone_1'), 0, 'milestone achievement still locked');
select is((select count(*)::int from user_achievements where achievement_code = 'first_focus'), 1, 'unlocked only once');
select throws_ok($$insert into user_achievements (user_id, achievement_code) values (auth.uid(), 'focus_500h')$$, '42501', null,
  'client cannot unlock achievements');
select throws_ok($$update user_challenges set progress = 9999$$, '42501', null, 'client cannot edit challenge progress');

select is((status_overview() ->> 'total_xp')::bigint, (select sum(amount)::bigint from xp_transactions), 'status total equals ledger');
select is((status_overview() ->> 'level')::int, (select level from level_for_xp((select sum(amount)::bigint from xp_transactions))),
  'status level matches the curve');
select is(status_overview() -> 'rank' ->> 'rank', 'E', 'rank E at this XP');
select is(status_overview() -> 'next_rank' ->> 'rank', 'D', 'next rank is D');
select is(jsonb_array_length(status_overview() -> 'achievements'), 18, 'status lists the whole achievement catalogue');

-- ---------------------------------------------------------------------------
-- Isolation
-- ---------------------------------------------------------------------------
select tests.as_user(tests.id('bob'));
select is((select count(*)::int from habits), 0, 'other user sees no habits');
select is((select count(*)::int from habit_logs), 0, 'other user sees no habit logs');
select is((select count(*)::int from user_challenges where user_id <> auth.uid()), 0, 'other user sees no foreign challenges');
select is((select count(*)::int from user_achievements), 0, 'other user sees no achievements');
select throws_ok($$select complete_habit(tests.id('h_daily'))$$, 'P0002', null, 'cannot check in another user''s habit');
select throws_ok($$select uncomplete_habit(tests.id('h_daily'))$$, 'P0002', null, 'cannot undo another user''s habit');
select is((select count(*)::int from goals), 0, 'other user sees no goals to link');
select is((status_overview() ->> 'total_xp')::bigint, 0::bigint, 'other user starts at 0 XP');
select is((status_overview() ->> 'level')::int, 1, 'other user is level 1');

select tests.as_postgres();
insert into public.goals (id, user_id, title) values (tests.keep('alice_goal', gen_random_uuid()), tests.id('alice'), 'Alice goal');
select tests.as_user(tests.id('bob'));
select throws_ok($$insert into habits (title, goal_id) values ('x', tests.id('alice_goal'))$$, '23503', null,
  'cannot link a habit to another user''s goal');

select tests.as_anon();
select throws_ok($$select complete_habit(gen_random_uuid())$$, '42501', null, 'anon cannot check in habits');
select throws_ok($$select status_overview()$$, '42501', null, 'anon cannot read status');

select * from finish();
rollback;
