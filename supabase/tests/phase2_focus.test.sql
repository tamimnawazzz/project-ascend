-- Phase 2 database tests: focus timer lifecycle, idempotency, single active session,
-- abandoned-session review, Pomodoro capping, XP exactly once and corrections, midnight/DST
-- splitting, and isolation between users.
-- All RPCs run in one transaction (now() is fixed), so elapsed time is simulated by
-- back-dating segment start times as postgres.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- helpers (rolled back with the transaction)
-- ---------------------------------------------------------------------------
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

create function tests.as_postgres() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

create table tests.ids (k text primary key, v uuid not null);
create function tests.id(p_k text) returns uuid language sql stable as $$
  select v from tests.ids where k = p_k
$$;
-- Remember a value (e.g. a session id from an RPC result).
create function tests.keep(p_k text, p_v uuid) returns uuid language sql as $$
  insert into tests.ids values (p_k, p_v) on conflict (k) do update set v = excluded.v returning v
$$;
-- Back-date the open segment of a session (simulates time passing).
create function tests.backdate_open(p_session uuid, p_ago interval) returns void
language sql security definer set search_path = '' as $$
  update public.focus_segments set started_at = now() - p_ago
  where session_id = p_session and ended_at is null;
  update public.focus_sessions set started_at = least(started_at, now() - p_ago) where id = p_session;
$$;

grant execute on all functions in schema tests to authenticated, anon;
grant select, insert, update on tests.ids to authenticated, anon;

select tests.keep('alice', tests.create_user('alice@focus.test', 'Asia/Dhaka'));
select tests.keep('bob', tests.create_user('bob@focus.test', 'UTC'));
select tests.keep('carol', tests.create_user('carol@focus.test', 'America/New_York'));

-- ---------------------------------------------------------------------------
-- Alice: context
-- ---------------------------------------------------------------------------
select tests.as_user(tests.id('alice'));
with r as (insert into goals (title) values ('Deep work') returning id) select tests.keep('goal', id) from r;
with r as (insert into projects (title, goal_id) values ('Thesis', tests.id('goal')) returning id) select tests.keep('proj', id) from r;
with r as (insert into tasks (title, project_id, status) values ('Write ch.1', tests.id('proj'), 'planned') returning id) select tests.keep('task', id) from r;

-- ---------------------------------------------------------------------------
-- 1–3. Start, concurrent start, replay
-- ---------------------------------------------------------------------------
select tests.keep('s1', (focus_start(gen_random_uuid(), 'stopwatch', tests.id('task')) -> 'session' ->> 'id')::uuid);
select is((select status from focus_sessions where id = tests.id('s1')), 'running', 'start creates a running session');
select is((select count(*)::int from focus_segments where session_id = tests.id('s1') and ended_at is null), 1,
  'start opens exactly one segment');
select is((select started_at from focus_segments where session_id = tests.id('s1')), now(),
  'segment start comes from the database clock');
select is((select project_id from focus_sessions where id = tests.id('s1')), tests.id('proj'), 'project derived from task');
select is((select goal_id from focus_sessions where id = tests.id('s1')), tests.id('goal'), 'goal derived from task');

select tests.keep('req_start2', gen_random_uuid());
select is((focus_start(tests.id('req_start2'), 'pomodoro') ->> 'applied')::boolean, false,
  'a second start does not create a second session');
select is((focus_start(gen_random_uuid(), 'stopwatch') -> 'session' ->> 'id')::uuid, tests.id('s1'),
  'a second start returns the existing active session');
select is((select count(*)::int from focus_sessions where status in ('running', 'paused', 'break')), 1,
  'exactly one active session');

select throws_ok($$insert into focus_sessions (user_id, mode, status, started_at) values (auth.uid(), 'stopwatch', 'running', now())$$,
  '42501', null, 'client cannot insert sessions directly');
select throws_ok($$update focus_segments set started_at = now() - interval '9 hours'$$,
  '42501', null, 'client cannot edit segments directly');

-- ---------------------------------------------------------------------------
-- 4–6. Pause, resume, finish; idempotency; XP once
-- ---------------------------------------------------------------------------
select tests.backdate_open(tests.id('s1'), interval '30 minutes');
select tests.keep('req_pause', gen_random_uuid());
select is((focus_pause(tests.id('req_pause'), tests.id('s1')) ->> 'applied')::boolean, true, 'pause applies');
select is((select status from focus_sessions where id = tests.id('s1')), 'paused', 'session is paused');
select is((select count(*)::int from focus_segments where session_id = tests.id('s1') and ended_at is null), 0,
  'pause closes the segment');
select is((focus_pause(tests.id('req_pause'), tests.id('s1')) ->> 'applied')::boolean, false, 'replayed pause is a no-op');
select is((focus_pause(gen_random_uuid(), tests.id('s1')) ->> 'applied')::boolean, false,
  'pausing an already-paused session is a no-op (other tab)');
select is((select count(*)::int from focus_events where session_id = tests.id('s1') and type = 'pause'), 1,
  'only one pause event recorded');
select is((focus_resume(gen_random_uuid(), tests.id('s1')) -> 'session' ->> 'status'), 'running', 'resume applies');
select is((select count(*)::int from focus_segments where session_id = tests.id('s1')), 2, 'resume opens a new segment');
select is((focus_resume(gen_random_uuid(), tests.id('s1')) ->> 'applied')::boolean, false,
  'resuming a running session is a no-op');

select tests.backdate_open(tests.id('s1'), interval '10 minutes');
select tests.keep('req_finish', gen_random_uuid());
select is((focus_finish(tests.id('req_finish'), tests.id('s1')) ->> 'xp_awarded')::int, 40,
  'finishing 40 focus minutes awards 40 XP (paused time excluded)');
select is((select total_focus_seconds from focus_sessions where id = tests.id('s1')), 2400, 'total = sum of segments');
select is((select status from focus_sessions where id = tests.id('s1')), 'completed', 'session completed');
select is((focus_finish(tests.id('req_finish'), tests.id('s1')) ->> 'applied')::boolean, false, 'replayed finish is a no-op');
select is((focus_finish(gen_random_uuid(), tests.id('s1')) ->> 'applied')::boolean, false,
  'finishing a finished session is a no-op');
select is((select count(*)::int from xp_transactions where source_id = tests.id('s1')), 1, 'focus XP recorded once');
select is((select lifetime_focus_seconds from user_progression), 2400::bigint, 'lifetime focus updated');

-- ---------------------------------------------------------------------------
-- 7. Discard: no XP, no time
-- ---------------------------------------------------------------------------
select tests.keep('s2', (focus_start(gen_random_uuid(), 'stopwatch') -> 'session' ->> 'id')::uuid);
select is((select task_id from focus_sessions where id = tests.id('s2')), null::uuid, 'unassigned session allowed');
select tests.backdate_open(tests.id('s2'), interval '20 minutes');
select is((focus_discard(gen_random_uuid(), tests.id('s2')) -> 'session' ->> 'status'), 'discarded', 'discard applies');
select is((select total_focus_seconds from focus_sessions where id = tests.id('s2')), 0, 'discarded session counts 0');
select is((select count(*)::int from xp_transactions where source_id = tests.id('s2')), 0, 'discard awards no XP');

-- ---------------------------------------------------------------------------
-- 8. Abandoned session needs review
-- ---------------------------------------------------------------------------
select tests.keep('s3', (focus_start(gen_random_uuid(), 'stopwatch') -> 'session' ->> 'id')::uuid);
select tests.backdate_open(tests.id('s3'), interval '5 hours');
select is((focus_finish(gen_random_uuid(), tests.id('s3')) ->> 'needs_review')::boolean, true,
  'a 5-hour open segment needs review');
select is((select status from focus_sessions where id = tests.id('s3')), 'running', 'review leaves the session running');
select throws_ok($$select focus_finish(gen_random_uuid(), tests.id('s3'), now() + interval '1 minute')$$,
  '23514', null, 'corrected end cannot be in the future');
select throws_ok($$select focus_finish(gen_random_uuid(), tests.id('s3'), now() - interval '6 hours')$$,
  '23514', null, 'corrected end cannot be before the segment start');
select is((focus_finish(gen_random_uuid(), tests.id('s3'), now() - interval '4 hours') ->> 'xp_awarded')::int, 60,
  'corrected end credits only the real focus (60 min)');
select is((select total_focus_seconds from focus_sessions where id = tests.id('s3')), 3600, 'corrected total is 1 hour');

select tests.keep('s4', (focus_start(gen_random_uuid(), 'stopwatch') -> 'session' ->> 'id')::uuid);
select tests.backdate_open(tests.id('s4'), interval '5 hours');
select is((focus_finish(gen_random_uuid(), tests.id('s4'), null, true) ->> 'xp_awarded')::int, 300,
  'explicitly confirmed long focus is credited');

-- ---------------------------------------------------------------------------
-- 9. Pomodoro: interval capped server-side, breaks never count
-- ---------------------------------------------------------------------------
insert into focus_preferences (focus_minutes, short_break_minutes, long_break_minutes, long_break_every)
  values (25, 5, 15, 2);
select tests.keep('p1', (focus_start(gen_random_uuid(), 'pomodoro', null, tests.id('proj')) -> 'session' ->> 'id')::uuid);
select is((select (config ->> 'focus_minutes')::int from focus_sessions where id = tests.id('p1')), 25,
  'pomodoro settings snapshotted on the session');
select is((select goal_id from focus_sessions where id = tests.id('p1')), tests.id('goal'), 'goal derived from project');
select tests.backdate_open(tests.id('p1'), interval '40 minutes'); -- device slept past the interval end
select is((focus_start_break(gen_random_uuid(), tests.id('p1')) -> 'session' ->> 'status'), 'break', 'break started');
select is(private_seconds, 1500, 'interval credited 25 min, not the 40 min the device slept')
  from (select extract(epoch from (ended_at - started_at))::int as private_seconds
        from focus_segments where session_id = tests.id('p1')) x;
select is((select break_kind from focus_sessions where id = tests.id('p1')), 'short', 'first break is short');
select is((select break_started_at from focus_sessions where id = tests.id('p1')), now() - interval '15 minutes',
  'break starts when the interval really ended');
select is((focus_pause(gen_random_uuid(), tests.id('p1')) ->> 'applied')::boolean, false, 'cannot pause a break');
select is((focus_next_interval(gen_random_uuid(), tests.id('p1')) -> 'session' ->> 'status'), 'running',
  'next interval starts');
select is((select interval_focus_base from focus_sessions where id = tests.id('p1')), 1500,
  'interval base records focus before this interval');
select tests.backdate_open(tests.id('p1'), interval '30 minutes');
select is((focus_start_break(gen_random_uuid(), tests.id('p1')) -> 'session' ->> 'break_kind'), 'long',
  'second break is long (long_break_every = 2)');
select is((focus_finish(gen_random_uuid(), tests.id('p1')) ->> 'xp_awarded')::int, 50,
  'finishing from a break credits only the two 25-min intervals');

-- ---------------------------------------------------------------------------
-- 10–11. Shorten and delete finished sessions; XP corrections never exceed what was earned
-- ---------------------------------------------------------------------------
select throws_ok($$select focus_trim_session(gen_random_uuid(), tests.id('s1'), 2400)$$, '23514', null,
  'trim must shorten');
select is((focus_trim_session(gen_random_uuid(), tests.id('s1'), 1800) ->> 'xp_removed')::int, 10,
  'shortening 40 → 30 min removes 10 XP');
select is((select total_focus_seconds from focus_sessions where id = tests.id('s1')), 1800, 'session shortened');
select is((select sum(extract(epoch from (ended_at - started_at)))::int from focus_segments where session_id = tests.id('s1')),
  1800, 'segments trimmed to match');
select is((focus_delete_session(gen_random_uuid(), tests.id('s3')) ->> 'xp_removed')::int, 60,
  'deleting a session removes its XP');
select is((select count(*)::int from focus_sessions where id = tests.id('s3')), 0, 'session deleted');
select throws_ok($$select focus_delete_session(gen_random_uuid(), (select id from focus_sessions where status = 'running' limit 1))$$,
  'P0002', null, 'nothing active to delete here');
select is((select total_xp from user_progression), (select sum(amount)::bigint from xp_transactions),
  'progression total equals the ledger sum');
select is((select sum(amount)::bigint from xp_transactions where event_type in ('focus_minute', 'focus_correction')),
  30::bigint + 300 + 50, 'net focus XP: 30 + 300 + 50 (quest XP from Phase 4 counted separately)');
select is((select lifetime_focus_seconds from user_progression), (select sum(total_focus_seconds)::bigint from focus_sessions),
  'lifetime focus equals the sum of remaining sessions');

-- ---------------------------------------------------------------------------
-- Context changes and validation
-- ---------------------------------------------------------------------------
select tests.keep('s5', (focus_start(gen_random_uuid(), 'stopwatch') -> 'session' ->> 'id')::uuid);
select is((focus_set_context(gen_random_uuid(), tests.id('s5'), tests.id('task')) -> 'session' ->> 'goal_id')::uuid,
  tests.id('goal'), 'linking a task later derives its goal');

-- ---------------------------------------------------------------------------
-- 12. Bob cannot see or control Alice's sessions
-- ---------------------------------------------------------------------------
select tests.as_user(tests.id('bob'));
select is((select count(*)::int from focus_sessions), 0, 'other user sees no sessions');
select is((select count(*)::int from focus_segments), 0, 'other user sees no segments');
select is((select count(*)::int from focus_events), 0, 'other user sees no events');
select is((focus_get_active() -> 'session'), 'null'::jsonb, 'other user has no active session');
select throws_ok($$select focus_pause(gen_random_uuid(), tests.id('s5'))$$, 'P0002', null,
  'cannot pause another user''s session');
select throws_ok($$select focus_finish(gen_random_uuid(), tests.id('s5'))$$, 'P0002', null,
  'cannot finish another user''s session');
select throws_ok($$select focus_trim_session(gen_random_uuid(), tests.id('s1'), 60)$$, 'P0002', null,
  'cannot shorten another user''s session');
select throws_ok($$select focus_delete_session(gen_random_uuid(), tests.id('s1'))$$, 'P0002', null,
  'cannot delete another user''s session');
select throws_ok($$select focus_start(gen_random_uuid(), 'stopwatch', tests.id('task'))$$, '23503', null,
  'cannot focus on another user''s task');
select throws_ok($$select focus_start(gen_random_uuid(), 'stopwatch', null, tests.id('proj'))$$, '23503', null,
  'cannot focus on another user''s project');
select is((focus_start(gen_random_uuid(), 'stopwatch') ->> 'applied')::boolean, true,
  'each user has their own single active session');

-- ---------------------------------------------------------------------------
-- 13. Database enforces one active session even without the RPC
-- ---------------------------------------------------------------------------
select tests.as_postgres();
select throws_ok(format($$insert into public.focus_sessions (user_id, mode, status, started_at)
  values (%L, 'stopwatch', 'running', now())$$, tests.id('alice')), '23505', null,
  'unique index blocks a second active session');

-- ---------------------------------------------------------------------------
-- Daily totals: midnight split, DST, discarded excluded
-- ---------------------------------------------------------------------------
-- Alice (Asia/Dhaka, UTC+6): 23:30 → 00:45 local on 10/11 Nov 2026.
with s as (
  insert into public.focus_sessions (user_id, mode, status, started_at, ended_at, total_focus_seconds)
  values (tests.id('alice'), 'stopwatch', 'completed',
          timestamp '2026-11-10 23:30' at time zone 'Asia/Dhaka', timestamp '2026-11-11 00:45' at time zone 'Asia/Dhaka', 4500)
  returning id)
insert into public.focus_segments (user_id, session_id, started_at, ended_at)
select tests.id('alice'), id, timestamp '2026-11-10 23:30' at time zone 'Asia/Dhaka',
       timestamp '2026-11-11 00:45' at time zone 'Asia/Dhaka' from s;
-- A discarded session on the same day must not count.
with s as (
  insert into public.focus_sessions (user_id, mode, status, started_at, ended_at)
  values (tests.id('alice'), 'stopwatch', 'discarded',
          timestamp '2026-11-10 10:00' at time zone 'Asia/Dhaka', timestamp '2026-11-10 11:00' at time zone 'Asia/Dhaka')
  returning id)
insert into public.focus_segments (user_id, session_id, started_at, ended_at)
select tests.id('alice'), id, timestamp '2026-11-10 10:00' at time zone 'Asia/Dhaka',
       timestamp '2026-11-10 11:00' at time zone 'Asia/Dhaka' from s;

-- Carol (New York): 23:00 on 7 Mar 2026 → 03:00 on 8 Mar (clocks jump 02:00 → 03:00): 3 real hours.
with s as (
  insert into public.focus_sessions (user_id, mode, status, started_at, ended_at, total_focus_seconds)
  values (tests.id('carol'), 'stopwatch', 'completed',
          timestamp '2026-03-07 23:00' at time zone 'America/New_York', timestamp '2026-03-08 03:00' at time zone 'America/New_York', 10800)
  returning id)
insert into public.focus_segments (user_id, session_id, started_at, ended_at)
select tests.id('carol'), id, timestamp '2026-03-07 23:00' at time zone 'America/New_York',
       timestamp '2026-03-08 03:00' at time zone 'America/New_York' from s;

select tests.as_user(tests.id('alice'));
select results_eq(
  $$select day, focus_seconds from focus_daily_totals('2026-11-10', '2026-11-12')$$,
  $$values (date '2026-11-10', 1800), (date '2026-11-11', 2700), (date '2026-11-12', 0)$$,
  'session crossing local midnight is split 30 / 45 min; discarded excluded; empty days are 0');
select throws_ok($$select * from focus_daily_totals('2026-01-01', '2027-06-01')$$, '23514', null,
  'range limited to 400 days');

select tests.as_user(tests.id('carol'));
select results_eq(
  $$select day, focus_seconds from focus_daily_totals('2026-03-07', '2026-03-08')$$,
  $$values (date '2026-03-07', 3600), (date '2026-03-08', 7200)$$,
  'DST night: 1 h before midnight, 2 real hours after (23-hour day)');

select * from finish();
rollback;
