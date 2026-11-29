-- Phase 1 database tests: RLS isolation, ownership validation, RPC-only completion,
-- XP idempotency, recurrence, export and account deletion.
-- Run with: npx supabase test db   (requires the local stack: npx supabase start)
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
          p_email, '', now(), jsonb_build_object('timezone', p_tz, 'display_name', 'Tester'), now(), now());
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

-- Shared ids. Lives in the tests schema so every role in the test can use it.
create table tests.ids (k text primary key, v uuid not null);
create function tests.id(p_k text) returns uuid language sql stable as $$
  select v from tests.ids where k = p_k
$$;

grant execute on all functions in schema tests to authenticated, anon;
grant select, insert on tests.ids to authenticated, anon;

insert into tests.ids values
  ('alice', tests.create_user('alice@test.local', 'Asia/Dhaka')),
  ('bob',   tests.create_user('bob@test.local', 'Not/AZone'));

-- ---------------------------------------------------------------------------
-- Pure helpers (as postgres)
-- ---------------------------------------------------------------------------
select ok(private.schedule_matches('monthly', '{}', 31::smallint, date '2026-02-28'),
  'monthly rule on day 31 falls on Feb 28');
select ok(not private.schedule_matches('monthly', '{}', 31::smallint, date '2026-02-27'),
  'monthly rule does not match other days');
select ok(private.schedule_matches('weekly', '{1,3}', null, date '2026-11-30'),
  'weekly rule matches Monday (dow 1)');
select ok(not private.schedule_matches('weekly', '{1,3}', null, date '2026-12-01'),
  'weekly rule skips Tuesday');

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
select is((select timezone from public.profiles where id = tests.id('alice')), 'Asia/Dhaka',
  'profile created on sign-up with timezone from metadata');
select is((select timezone from public.profiles where id = tests.id('bob')), 'UTC',
  'invalid sign-up timezone falls back to UTC');

-- ---------------------------------------------------------------------------
-- Alice builds a hierarchy
-- ---------------------------------------------------------------------------
select tests.as_user(tests.id('alice'));

select is((select count(*)::int from profiles), 1, 'user sees only own profile');
select throws_ok($$update profiles set timezone = 'Mars/Base' where id = auth.uid()$$,
  '23514', null, 'invalid timezone rejected');
select lives_ok($$update profiles set timezone = 'Europe/London' where id = auth.uid()$$,
  'valid timezone accepted');

with r as (insert into goals (title, status) values ('Learn Rust', 'active') returning id)
  insert into tests.ids select 'goal_a', id from r;
with r as (insert into projects (title, goal_id) values ('Book', tests.id('goal_a')) returning id)
  insert into tests.ids select 'proj_a', id from r;
with r as (insert into tasks (title, project_id, status) values ('Ch 1', tests.id('proj_a'), 'planned') returning id)
  insert into tests.ids select 'task_a', id from r;
with r as (insert into tasks (title) values ('Inbox thing') returning id)
  insert into tests.ids select 'inbox_a', id from r;
with r as (insert into goal_milestones (goal_id, title) values (tests.id('goal_a'), 'Finish book') returning id)
  insert into tests.ids select 'ms_a', id from r;

select is((select user_id from goals where id = tests.id('goal_a')), tests.id('alice'),
  'user_id defaults to the caller');
select is((select goal_id from tasks where id = tests.id('task_a')), tests.id('goal_a'),
  'task inherits goal from its project');

select throws_ok($$insert into goals (title, user_id) values ('x', tests.id('bob'))$$,
  '42501', null, 'cannot insert a row owned by someone else');
select throws_ok($$insert into goals (title, deadline, start_date) values ('x', '2026-01-01', '2026-02-01')$$,
  '23514', null, 'deadline before start date rejected');
select throws_ok($$insert into goals (title) values ('   ')$$, '23514', null, 'blank title rejected');

-- subtasks
with r as (insert into tasks (title, parent_task_id) values ('Sub', tests.id('task_a')) returning id)
  insert into tests.ids select 'sub_a', id from r;
select is((select project_id from tasks where id = tests.id('sub_a')), tests.id('proj_a'),
  'subtask inherits project from parent');
select throws_ok($$insert into tasks (title, parent_task_id) values ('Sub-sub', tests.id('sub_a'))$$,
  '23514', null, 'subtasks cannot have subtasks');

-- moving a project to another goal moves its tasks and subtasks
with r as (insert into goals (title) values ('Other goal') returning id)
  insert into tests.ids select 'goal_a2', id from r;
update projects set goal_id = tests.id('goal_a2') where id = tests.id('proj_a');
select is((select goal_id from tasks where id = tests.id('sub_a')), tests.id('goal_a2'),
  'goal change on a project propagates to its tasks and subtasks');
update projects set goal_id = tests.id('goal_a') where id = tests.id('proj_a');

-- deleting a project keeps its tasks (they move to the inbox)
with r as (insert into projects (title) values ('Temp') returning id)
  insert into tests.ids select 'proj_tmp', id from r;
with r as (insert into tasks (title, project_id) values ('Keep me', tests.id('proj_tmp')) returning id)
  insert into tests.ids select 'task_keep', id from r;
delete from projects where id = tests.id('proj_tmp');
select is((select project_id from tasks where id = tests.id('task_keep')), null::uuid,
  'deleting a project keeps its tasks without a project');

-- deleting a goal keeps its projects, tasks and subtasks, with the goal link cleared
with r as (insert into goals (title) values ('Doomed') returning id)
  insert into tests.ids select 'goal_tmp', id from r;
with r as (insert into projects (title, goal_id) values ('Survivor', tests.id('goal_tmp')) returning id)
  insert into tests.ids select 'proj_surv', id from r;
with r as (insert into tasks (title, project_id) values ('Parent', tests.id('proj_surv')) returning id)
  insert into tests.ids select 'task_par', id from r;
insert into tasks (title, parent_task_id) values ('Child', tests.id('task_par'));
with r as (insert into tasks (title, goal_id) values ('Goal-only', tests.id('goal_tmp')) returning id)
  insert into tests.ids select 'task_goalonly', id from r;
select lives_ok($$delete from goals where id = tests.id('goal_tmp')$$, 'goal with linked items can be deleted');
select is((select count(*)::int from tasks where goal_id is null
  and (project_id = tests.id('proj_surv') or id = tests.id('task_goalonly'))), 3,
  'projects, tasks and subtasks survive goal deletion without the goal link');
delete from projects where id = tests.id('proj_surv');
delete from tasks where id in (tests.id('task_par'), tests.id('task_goalonly'));

-- ---------------------------------------------------------------------------
-- Completion only via RPC; XP exactly once
-- ---------------------------------------------------------------------------
select throws_ok($$update tasks set status = 'completed' where id = tests.id('task_a')$$,
  '42501', null, 'direct completion is blocked');
select throws_ok($$insert into tasks (title, status) values ('cheat', 'completed')$$,
  '42501', null, 'inserting a completed task is blocked');

select is((complete_task(tests.id('task_a')) ->> 'xp_awarded')::int, 10,
  'completing a planned task awards 10 XP');
select is((select status from tasks where id = tests.id('task_a')), 'completed', 'task is completed');
select isnt((select completed_at from tasks where id = tests.id('task_a')), null, 'completed_at recorded');
select is((complete_task(tests.id('task_a')) ->> 'xp_awarded')::int, 0, 'completing again awards nothing');
select lives_ok($$select reopen_task(tests.id('task_a'))$$, 'task can be reopened');
select is((select status from tasks where id = tests.id('task_a')), 'inbox',
  'reopened task without a planned date returns to inbox');
select is((complete_task(tests.id('task_a')) ->> 'xp_awarded')::int, 0,
  're-completing a reopened task awards nothing');
select is((complete_task(tests.id('inbox_a')) ->> 'xp_awarded')::int, 0, 'unplanned inbox task earns no XP');
select is((complete_task(tests.id('sub_a')) ->> 'xp_awarded')::int, 0, 'subtask earns no XP');

select throws_ok($$update goal_milestones set completed_at = now() where id = tests.id('ms_a')$$,
  '42501', null, 'direct milestone completion is blocked');
select is((complete_milestone(tests.id('ms_a')) ->> 'xp_awarded')::int, 100, 'milestone awards 100 XP');
select is((complete_milestone(tests.id('ms_a')) ->> 'xp_awarded')::int, 0, 'milestone awards only once');

select is((select total_xp from user_progression), 110::bigint, 'progression total matches awards');
select is((select sum(amount)::int from xp_transactions), 110, 'ledger sums to 110');
select throws_ok($$insert into xp_transactions (user_id, event_type, event_key, amount)
  values (auth.uid(), 'task_completed', 'fake', 999)$$, '42501', null, 'client cannot write XP');
select throws_ok($$update user_progression set total_xp = 999999$$, '42501', null,
  'client cannot edit progression');
select throws_ok($$select private.award_xp(auth.uid(), 'task_completed', 'x')$$, '42501', null,
  'internal award function is not callable');

-- ---------------------------------------------------------------------------
-- Recurrence
-- ---------------------------------------------------------------------------
with r as (insert into tasks (title, status) values ('Read 20 pages', 'planned') returning id)
  insert into tests.ids select 'rec_a', id from r;
insert into task_schedules (task_id, rule, start_date) values (tests.id('rec_a'), 'daily', user_today());
select is(generate_occurrences(user_today() + 6), 7, 'daily schedule generates 7 occurrences for a week');
select is(generate_occurrences(user_today() + 6), 0, 'generation is idempotent');
select throws_ok($$select complete_task(tests.id('rec_a'))$$, '23514', null,
  'recurring template is completed per occurrence');
select is((complete_task(tests.id('rec_a'),
  (select id from task_occurrences where occurrence_date = user_today())) ->> 'xp_awarded')::int, 10,
  'completing an occurrence awards XP');
select is((select count(*)::int from task_occurrences where status = 'completed'), 1,
  'only that occurrence is completed');
update task_schedules set rule = 'weekly', weekdays = '{1}' where task_id = tests.id('rec_a');
select is((select count(*)::int from task_occurrences where status = 'completed'), 1,
  'changing the rule keeps completed history');
select is((select count(*)::int from task_occurrences where occurrence_date > user_today()), 0,
  'changing the rule drops future pending occurrences');
select throws_ok($$insert into task_occurrences (schedule_id, task_id, occurrence_date)
  select id, task_id, user_today() + 100 from task_schedules limit 1$$, '42501', null,
  'client cannot create occurrences directly');
select throws_ok($$update task_schedules set last_generated_on = '2099-01-01'$$, '42501', null,
  'client cannot move the generation cursor');

-- ---------------------------------------------------------------------------
-- Bob cannot see or touch Alice's data
-- ---------------------------------------------------------------------------
select tests.as_user(tests.id('bob'));

select is((select count(*)::int from goals), 0, 'other user sees no goals');
select is((select count(*)::int from projects), 0, 'other user sees no projects');
select is((select count(*)::int from tasks), 0, 'other user sees no tasks');
select is((select count(*)::int from goal_milestones), 0, 'other user sees no milestones');
select is((select count(*)::int from task_schedules), 0, 'other user sees no schedules');
select is((select count(*)::int from task_occurrences), 0, 'other user sees no occurrences');
select is((select count(*)::int from xp_transactions), 0, 'other user sees no XP');
select is((select count(*)::int from profiles), 1, 'other user sees only own profile');

update goals set title = 'hacked' where id = tests.id('goal_a');
delete from tasks where id = tests.id('inbox_a');

select throws_ok($$insert into projects (title, goal_id) values ('mine', tests.id('goal_a'))$$,
  '23503', null, 'cannot attach a project to another user''s goal');
select throws_ok($$insert into tasks (title, project_id) values ('mine', tests.id('proj_a'))$$,
  '23503', null, 'cannot attach a task to another user''s project');
select throws_ok($$insert into tasks (title, goal_id) values ('mine', tests.id('goal_a'))$$,
  '23503', null, 'cannot attach a task to another user''s goal');
select throws_ok($$insert into tasks (title, parent_task_id) values ('mine', tests.id('task_a'))$$,
  '23503', null, 'cannot add a subtask to another user''s task');
select throws_ok($$insert into goal_milestones (goal_id, title) values (tests.id('goal_a'), 'x')$$,
  '23503', null, 'cannot add a milestone to another user''s goal');
select throws_ok($$select complete_task(tests.id('task_a'))$$, 'P0002', null,
  'cannot complete another user''s task via RPC');
select throws_ok($$select complete_milestone(tests.id('ms_a'))$$, 'P0002', null,
  'cannot complete another user''s milestone via RPC');

-- ---------------------------------------------------------------------------
-- Anonymous users get nothing
-- ---------------------------------------------------------------------------
select tests.as_anon();
select throws_ok($$select count(*) from goals$$, '42501', null, 'anon cannot read goals');
select throws_ok($$select count(*) from tasks$$, '42501', null, 'anon cannot read tasks');
select throws_ok($$select complete_task(gen_random_uuid())$$, '42501', null, 'anon cannot call RPCs');
select throws_ok($$select export_my_data()$$, '42501', null, 'anon cannot export');

-- ---------------------------------------------------------------------------
-- Alice's data survived; export; account deletion
-- ---------------------------------------------------------------------------
select tests.as_user(tests.id('alice'));
select is((select title from goals where id = tests.id('goal_a')), 'Learn Rust',
  'other user''s update had no effect');
select is((select count(*)::int from tasks where id = tests.id('inbox_a')), 1,
  'other user''s delete had no effect');
select is(jsonb_array_length(export_my_data() -> 'tasks'), 5, 'export contains all own tasks');
select throws_ok($$select delete_my_account('yes')$$, '23514', null, 'deletion requires exact confirmation');
select lives_ok($$select delete_my_account('DELETE MY ACCOUNT')$$, 'account deletion succeeds');

select tests.as_postgres();
select is((select count(*)::int from auth.users where id = tests.id('alice')), 0, 'auth user removed');
select is((select count(*)::int from public.goals where user_id = tests.id('alice')), 0, 'goals removed');
select is((select count(*)::int from public.tasks where user_id = tests.id('alice')), 0, 'tasks removed');
select is((select count(*)::int from public.xp_transactions where user_id = tests.id('alice')), 0, 'XP removed');
select is((select count(*)::int from public.profiles where id = tests.id('bob')), 1, 'other users untouched');

select * from finish();
rollback;
