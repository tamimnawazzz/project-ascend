-- Phase 5 database tests: calendar events, reminder planning/firing, relevance checks,
-- preferences, quiet hours, push subscriptions, worker claim/report, idempotency, isolation.
-- Time-independent: today's deadline reminders use a 00:00 reminder time (always due); habit and
-- prompt times use tests.safe_time() (never due today); other checks look at tomorrow's planned
-- reminders (always in the future).
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create schema tests;
grant usage on schema tests to authenticated, anon, service_role;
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
create function tests.as_service() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  perform set_config('role', 'service_role', true);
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
-- A time of day that is never due during the test: an hour ago is either more than the
-- 15-minute grace period in the past, or (just after midnight UTC) later today. Fixed times
-- such as 08:00 made the suite fail when it happened to run between 08:00 and 08:15 UTC.
create function tests.safe_time() returns time language sql stable as $$
  select ((now() at time zone 'UTC') - interval '1 hour')::time(0) $$;
grant execute on all functions in schema tests to authenticated, anon, service_role;
grant select, insert, update on tests.ids to authenticated, anon, service_role;

select tests.keep('alice', tests.create_user('alice@p5.test'));
select tests.keep('bob', tests.create_user('bob@p5.test'));

-- ---------------------------------------------------------------------------
-- Calendar events
-- ---------------------------------------------------------------------------
select tests.as_user(tests.id('alice'));
select lives_ok($$insert into calendar_events (title, starts_at, ends_at) values ('Dentist', now(), now() + interval '1 hour')$$,
  'timed event');
select lives_ok($$insert into calendar_events (title, all_day, start_date, end_date) values ('Trip', true, current_date, current_date + 2)$$,
  'multi-day all-day event');
select throws_ok($$insert into calendar_events (title, all_day) values ('x', true)$$, '23514', null, 'all-day event needs a date');
select throws_ok($$insert into calendar_events (title, starts_at, ends_at) values ('x', now(), now() - interval '1 hour')$$,
  '23514', null, 'end before start is rejected');
select throws_ok($$insert into calendar_events (title, all_day, start_date, starts_at) values ('x', true, current_date, now())$$,
  '23514', null, 'an event is either timed or all-day, not both');

-- ---------------------------------------------------------------------------
-- Planning and firing
-- ---------------------------------------------------------------------------
insert into notification_preferences (deadline_time) values ('00:00');
with r as (insert into tasks (title, status, due_date) values ('Report', 'planned', user_today()) returning id)
  select tests.keep('t_today', id) from r;
with r as (insert into tasks (title, status, due_date) values ('Slides', 'planned', user_today() + 1) returning id)
  select tests.keep('t_tomorrow', id) from r;
with r as (insert into goals (title, status, deadline) values ('Launch', 'active', user_today() + 1) returning id)
  select tests.keep('g_tomorrow', id) from r;
with r as (insert into habits (title, reminder_time) values ('Stretch', tests.safe_time()) returning id)
  select tests.keep('h', id) from r;

select is((sync_notifications() ->> 'unread')::int, 1, 'a task due today becomes an in-app notification');
select is((select title from notifications), 'Due today: Report', 'notification text');
select is((select status from reminders where entity_id = tests.id('t_today')), 'sent',
  'no push device → delivered in-app only');
select is((select status from reminders where entity_id = tests.id('t_tomorrow')), 'pending', 'tomorrow''s task is planned, not sent');
select is((select title from reminders where entity_id = tests.id('t_tomorrow')), 'Due today: Slides',
  'reminder wording matches the day it fires');
select is((select count(*)::int from reminders where entity_id = tests.id('g_tomorrow')), 1, 'goal deadline planned');
select is((select count(*)::int from reminders where entity_id = tests.id('h') and for_date = user_today() + 1
  and fire_at = ((user_today() + 1) + tests.safe_time())::timestamp at time zone 'UTC'), 1,
  'habit reminder planned for tomorrow at its reminder time');

select lives_ok($$select sync_notifications()$$, 'syncing again is safe');
select is((select count(*)::int from notifications), 1, 'no duplicate notifications');
select is((select count(*)::int from reminders where entity_id = tests.id('t_today')), 1, 'no duplicate reminders');

-- Review prompts follow preferences
update notification_preferences set daily_planning = true, daily_planning_time = tests.safe_time(),
  weekly_review = true, weekly_review_day = extract(dow from user_today() + 1)::smallint;
select lives_ok($$select sync_notifications()$$, 'sync after enabling review prompts');
select is((select count(*)::int from reminders where type = 'daily_planning' and for_date = user_today() + 1), 1,
  'daily planning prompt planned for tomorrow');
select is((select count(*)::int from reminders where type = 'weekly_review' and for_date = user_today() + 1), 1,
  'weekly review planned on the chosen weekday');

-- Disabled reminders are not planned
update notification_preferences set task_deadlines = false;
with r as (insert into tasks (title, status, due_date) values ('Muted', 'planned', user_today() + 1) returning id)
  select tests.keep('t_muted', id) from r;
select lives_ok($$select sync_notifications()$$, 'sync with task reminders off');
select is((select count(*)::int from reminders where entity_id = tests.id('t_muted')), 0, 'disabled reminder type is not planned');
update notification_preferences set task_deadlines = true;

-- A reminder that is no longer relevant is cancelled, not sent
select tests.as_postgres();
with r as (insert into public.tasks (user_id, title, status) values (tests.id('alice'), 'Done already', 'planned') returning id)
  select tests.keep('t_done', id) from r;
update public.tasks set due_date = current_date where id = tests.id('t_done');
insert into public.reminders (user_id, type, entity_id, for_date, fire_at, title, idempotency_key)
values (tests.id('alice'), 'task_due', tests.id('t_done'), current_date, now() - interval '1 minute', 'Due today: Done already', 'test:done');
select set_config('ascend.rpc', 'on', true);
update public.tasks set status = 'completed', completed_at = now() where id = tests.id('t_done');
select set_config('ascend.rpc', '', true);
-- …and a stale reminder (worker was down for hours) is dropped
insert into public.reminders (user_id, type, for_date, fire_at, title, idempotency_key)
values (tests.id('alice'), 'test', current_date, now() - interval '7 hours', 'Old', 'test:stale');

select tests.as_user(tests.id('alice'));
select lives_ok($$select sync_notifications()$$, 'fire due reminders');
select is((select status from reminders where idempotency_key = 'test:done'), 'cancelled', 'completed task → reminder cancelled');
select is((select status from reminders where idempotency_key = 'test:stale'), 'cancelled', 'reminder over 6 hours late → cancelled');
select is((select count(*)::int from notifications where title in ('Due today: Done already', 'Old')), 0,
  'cancelled reminders create no notification');

-- ---------------------------------------------------------------------------
-- Read state
-- ---------------------------------------------------------------------------
select throws_ok($$update notifications set title = 'hacked'$$, '42501', null, 'notification text cannot be edited');
select is(mark_notifications_read(), 1, 'mark all read');
select is((sync_notifications() ->> 'unread')::int, 0, 'unread count drops to 0');

-- ---------------------------------------------------------------------------
-- Push subscriptions, test notification, quiet hours
-- ---------------------------------------------------------------------------
select is((send_test_notification() ->> 'push_queued')::boolean, false, 'test without a device is in-app only');
select throws_ok($$select save_push_subscription('http://evil.example/push', repeat('a', 40), repeat('b', 16))$$,
  '23514', null, 'non-https push endpoints are rejected');
select throws_ok($$insert into push_subscriptions (user_id, endpoint, p256dh, auth) values (auth.uid(), 'https://x', repeat('a', 40), repeat('b', 16))$$,
  '42501', null, 'devices are registered only through the RPC');
select isnt(save_push_subscription('https://push.example/device-1', repeat('a', 40), repeat('b', 16), 'Test browser'), null,
  'device registered');
select is((send_test_notification() ->> 'push_queued')::boolean, true, 'with a device, the test is queued for push');
select throws_ok($$select endpoint from push_subscriptions$$, '42501', null, 'endpoint and keys are not readable by the client');
select is((select count(*)::int from push_subscriptions), 1, 'device visible to its owner (non-secret columns)');

update notification_preferences set quiet_start = '00:00', quiet_end = '23:59:59';
select is((send_test_notification() ->> 'push_queued')::boolean, false, 'quiet hours suppress push (still in-app)');
update notification_preferences set quiet_start = null, quiet_end = null;

-- ---------------------------------------------------------------------------
-- Worker RPCs (service role only)
-- ---------------------------------------------------------------------------
select throws_ok($$select worker_tick()$$, '42501', null, 'signed-in users cannot run the worker');
select throws_ok($$select worker_report('[]')$$, '42501', null, 'signed-in users cannot report deliveries');

select tests.as_service();
select tests.keep('batch_reminder', (select (e ->> 'reminder_id')::uuid
  from jsonb_array_elements(worker_tick(100)) e where e ->> 'title' = 'Test notification' limit 1));
select isnt(tests.id('batch_reminder'), null, 'worker claims the queued push');
select is((select status from public.reminders where id = tests.id('batch_reminder')), 'pushing', 'claimed → pushing');
select is((select attempts from public.reminders where id = tests.id('batch_reminder')), 1, 'attempt counted');
select is(jsonb_array_length(worker_tick(100)), 0, 'a claimed reminder is not claimed twice');

-- Server error → retry later
select is((worker_report(jsonb_build_array(jsonb_build_object('reminder_id', tests.id('batch_reminder'),
  'subscriptions', jsonb_build_array(jsonb_build_object('id', (select id from public.push_subscriptions where user_id = tests.id('alice')), 'status', 500))))) ->> 'sent')::int,
  0, '500 is not a success');
select is((select status from public.reminders where id = tests.id('batch_reminder')), 'push_due', 'kept for retry');
select is((select failure_count from public.push_subscriptions where user_id = tests.id('alice')), 1, 'device failure counted');

-- Success
select lives_ok($$select worker_tick(100)$$, 'reclaim for retry');
select is((worker_report(jsonb_build_array(jsonb_build_object('reminder_id', tests.id('batch_reminder'),
  'subscriptions', jsonb_build_array(jsonb_build_object('id', (select id from public.push_subscriptions where user_id = tests.id('alice')), 'status', 201))))) ->> 'sent')::int,
  1, '201 counts as sent');
select is((select status from public.reminders where id = tests.id('batch_reminder')), 'sent', 'reminder sent');
select is((select failure_count from public.push_subscriptions where user_id = tests.id('alice')), 0, 'failure count reset on success');
select is((worker_report(jsonb_build_array(jsonb_build_object('reminder_id', tests.id('batch_reminder'),
  'subscriptions', jsonb_build_array()))) ->> 'sent')::int, 0, 'reporting again changes nothing');

-- Expired device (410) is removed
select tests.as_user(tests.id('alice'));
select lives_ok($$select send_test_notification()$$, 'queue another push');
select tests.as_service();
select tests.keep('r2', (select (e ->> 'reminder_id')::uuid from jsonb_array_elements(worker_tick(100)) e limit 1));
select lives_ok(format($$select worker_report(jsonb_build_array(jsonb_build_object('reminder_id', %L::uuid,
  'subscriptions', jsonb_build_array(jsonb_build_object('id', %L::uuid, 'status', 410)))))$$,
  tests.id('r2'), (select id from public.push_subscriptions where user_id = tests.id('alice'))), 'report 410');
select is((select count(*)::int from public.push_subscriptions where user_id = tests.id('alice')), 0, 'expired device removed');
select is((select status from public.reminders where id = tests.id('r2')), 'sent', 'no devices left → delivered in-app only');

-- ---------------------------------------------------------------------------
-- Device switching and isolation
-- ---------------------------------------------------------------------------
select tests.as_user(tests.id('alice'));
select lives_ok($$select save_push_subscription('https://push.example/shared', repeat('a', 40), repeat('b', 16))$$, 'alice registers a device');
select tests.as_user(tests.id('bob'));
select lives_ok($$select save_push_subscription('https://push.example/shared', repeat('c', 40), repeat('d', 16))$$,
  'bob signs in on the same browser');
select is((select count(*)::int from push_subscriptions), 1, 'the device now belongs to bob');
select tests.as_user(tests.id('alice'));
select is((select count(*)::int from push_subscriptions), 0, 'alice no longer receives pushes on bob''s browser');

select tests.as_user(tests.id('bob'));
select is((select count(*)::int from calendar_events), 0, 'other user sees no events');
select is((select count(*)::int from reminders), 0, 'other user sees no reminders');
select is((select count(*)::int from notifications), 0, 'other user sees no notifications');
select is((select count(*)::int from notification_preferences), 0, 'other user sees no preferences');
select is(mark_notifications_read(), 0, 'other user cannot mark anyone else''s notifications');
delete from notifications;
delete from calendar_events;
select tests.as_user(tests.id('alice'));
select ok((select count(*) from notifications) > 0, 'alice''s notifications survived bob''s delete');
select is((select count(*)::int from calendar_events), 2, 'alice''s events survived bob''s delete');

select tests.as_anon();
select throws_ok($$select sync_notifications()$$, '42501', null, 'anon cannot sync');
select throws_ok($$select count(*) from calendar_events$$, '42501', null, 'anon cannot read events');
select throws_ok($$select worker_tick()$$, '42501', null, 'anon cannot run the worker');

select * from finish();
rollback;
