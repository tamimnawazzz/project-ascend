-- Phase 5 · Calendar events, reminders, in-app notifications, Web Push subscriptions
--
-- Flow (PRD NOTIF-1…6):
--   plan   → private.plan_reminders(uid) creates upcoming reminders (today + tomorrow, local
--            time) from deadlines, habits and review settings. idempotency_key is unique, so
--            planning is safe to run any number of times.
--   fire   → private.fire_due_reminders(uid|null) turns due reminders into in-app notifications
--            (once, unique reminder_id), after re-checking they are still relevant, and marks
--            those that should also be pushed as 'push_due'.
--   push   → the Cloudflare Worker (service role) calls worker_tick() to plan + fire for everyone
--            and claim a batch of 'push_due' reminders with their subscriptions, sends Web Push,
--            then reports outcomes with worker_report(). Expired subscriptions (404/410) are
--            removed; failures are retried up to 5 times.
--   in-app → the signed-in app calls sync_notifications() on load/focus, so in-app
--            notifications work even without the Worker.

-- ---------------------------------------------------------------------------
-- Calendar events (Google Calendar-ready: external_* columns, unused in v1)
-- ---------------------------------------------------------------------------
create table public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  description text check (description is null or char_length(description) <= 5000),
  location text check (location is null or char_length(location) <= 300),
  all_day boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  start_date date,
  end_date date,
  external_source text check (external_source is null or external_source in ('google')),
  external_id text,
  external_etag text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint calendar_events_shape check (
    (all_day and start_date is not null and starts_at is null and ends_at is null
       and (end_date is null or end_date >= start_date))
    or (not all_day and starts_at is not null and start_date is null and end_date is null
       and (ends_at is null or ends_at >= starts_at))
  ),
  unique (user_id, external_source, external_id)
);
create index calendar_events_user_starts_idx on public.calendar_events (user_id, starts_at);
create index calendar_events_user_start_date_idx on public.calendar_events (user_id, start_date);

create or replace function private.owner_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.user_id <> old.user_id then
    raise exception 'Owner cannot change' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger calendar_events_owner before update on public.calendar_events
  for each row execute function private.owner_immutable();
create trigger calendar_events_updated_at before update on public.calendar_events
  for each row execute function private.set_updated_at();

alter table public.calendar_events enable row level security;
create policy calendar_events_select on public.calendar_events for select to authenticated using ((select auth.uid()) = user_id);
create policy calendar_events_insert on public.calendar_events for insert to authenticated with check ((select auth.uid()) = user_id);
create policy calendar_events_update on public.calendar_events for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy calendar_events_delete on public.calendar_events for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on table public.calendar_events from anon, authenticated;
grant select, insert, update, delete on table public.calendar_events to authenticated;

-- ---------------------------------------------------------------------------
-- Notification preferences
-- ---------------------------------------------------------------------------
create table public.notification_preferences (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  push_enabled boolean not null default true,
  task_deadlines boolean not null default true,
  goal_deadlines boolean not null default true,
  habit_reminders boolean not null default true,
  deadline_time time not null default '09:00',
  daily_planning boolean not null default false,
  daily_planning_time time not null default '08:00',
  daily_review boolean not null default false,
  daily_review_time time not null default '21:00',
  weekly_review boolean not null default false,
  weekly_review_day smallint not null default 0 check (weekly_review_day between 0 and 6),
  weekly_review_time time not null default '18:00',
  quiet_start time,
  quiet_end time,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint notification_preferences_quiet check ((quiet_start is null) = (quiet_end is null))
);
create trigger notification_preferences_updated_at before update on public.notification_preferences
  for each row execute function private.set_updated_at();

alter table public.notification_preferences enable row level security;
create policy notification_preferences_select on public.notification_preferences for select to authenticated
  using ((select auth.uid()) = user_id);
create policy notification_preferences_insert on public.notification_preferences for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy notification_preferences_update on public.notification_preferences for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy notification_preferences_delete on public.notification_preferences for delete to authenticated
  using ((select auth.uid()) = user_id);
revoke all on table public.notification_preferences from anon, authenticated;
grant select, insert, update, delete on table public.notification_preferences to authenticated;

-- ---------------------------------------------------------------------------
-- Reminders (server-managed)
-- ---------------------------------------------------------------------------
create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null check (type in ('task_due', 'goal_deadline', 'habit', 'daily_planning', 'daily_review', 'weekly_review', 'test')),
  entity_id uuid,
  for_date date not null,
  fire_at timestamptz not null,
  title text not null,
  body text,
  link text check (link is null or link ~ '^/'),
  status text not null default 'pending' check (status in ('pending', 'push_due', 'pushing', 'sent', 'cancelled', 'failed')),
  idempotency_key text not null unique,
  attempts integer not null default 0,
  last_error text,
  claimed_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index reminders_status_fire_idx on public.reminders (status, fire_at);
create index reminders_user_idx on public.reminders (user_id, fire_at desc);

alter table public.reminders enable row level security;
create policy reminders_select on public.reminders for select to authenticated using ((select auth.uid()) = user_id);
create policy reminders_insert on public.reminders for insert to authenticated with check (false);
create policy reminders_update on public.reminders for update to authenticated using (false) with check (false);
create policy reminders_delete on public.reminders for delete to authenticated using (false);
revoke all on table public.reminders from anon, authenticated;
grant select on table public.reminders to authenticated;

-- ---------------------------------------------------------------------------
-- In-app notifications
-- ---------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  reminder_id uuid unique references public.reminders (id) on delete set null,
  type text not null,
  title text not null,
  body text,
  link text check (link is null or link ~ '^/'),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_created_idx on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;
create policy notifications_select on public.notifications for select to authenticated using ((select auth.uid()) = user_id);
create policy notifications_insert on public.notifications for insert to authenticated with check (false);
create policy notifications_update on public.notifications for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy notifications_delete on public.notifications for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on table public.notifications from anon, authenticated;
grant select, delete on table public.notifications to authenticated;
grant update (read_at) on table public.notifications to authenticated;

-- ---------------------------------------------------------------------------
-- Push subscriptions (one row per browser/device; secrets never exported)
-- ---------------------------------------------------------------------------
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- https in production; http://localhost / 127.0.0.1 allowed for local integration tests only
  -- (the Worker also refuses non-https endpoints unless ALLOW_INSECURE_PUSH is set).
  endpoint text not null unique check (
    char_length(endpoint) <= 2000
    and (endpoint ~ '^https://' or endpoint ~ '^http://(127\.0\.0\.1|localhost)(:[0-9]+)?/')),
  p256dh text not null check (char_length(p256dh) between 20 and 200),
  auth text not null check (char_length(auth) between 8 and 100),
  user_agent text check (user_agent is null or char_length(user_agent) <= 400),
  failure_count integer not null default 0,
  disabled_at timestamptz,
  last_success_at timestamptz,
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
create policy push_subscriptions_select on public.push_subscriptions for select to authenticated using ((select auth.uid()) = user_id);
create policy push_subscriptions_insert on public.push_subscriptions for insert to authenticated with check (false);
create policy push_subscriptions_update on public.push_subscriptions for update to authenticated using (false) with check (false);
create policy push_subscriptions_delete on public.push_subscriptions for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on table public.push_subscriptions from anon, authenticated;
grant select (id, user_agent, created_at, last_success_at, failure_count, disabled_at) on table public.push_subscriptions to authenticated;
grant delete on table public.push_subscriptions to authenticated;

-- ---------------------------------------------------------------------------
-- Planning
-- ---------------------------------------------------------------------------
create or replace function private.local_ts(p_day date, p_time time, p_tz text)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select (p_day + p_time)::timestamp at time zone p_tz;
$$;

create or replace function private.plan_reminders(p_uid uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tz text;
  v_prefs public.notification_preferences%rowtype;
  v_today date;
  v_day date;
  v_n integer := 0;
  v_rows integer;
begin
  select coalesce(timezone, 'UTC') into v_tz from public.profiles where id = p_uid;
  if v_tz is null then
    return 0;
  end if;
  select * into v_prefs from public.notification_preferences where user_id = p_uid;
  if not found then
    -- defaults when the user never opened the settings
    v_prefs := row(p_uid, true, true, true, true, '09:00', false, '08:00', false, '21:00', false, 0, '18:00',
                   null, null, now(), now())::public.notification_preferences;
  end if;
  v_today := (now() at time zone v_tz)::date;

  for v_day in select d::date from generate_series(v_today::timestamp, (v_today + 1)::timestamp, interval '1 day') d loop
    -- Task due dates (caught up the same day if the reminder time has passed)
    if v_prefs.task_deadlines then
      insert into public.reminders (user_id, type, entity_id, for_date, fire_at, title, body, link, idempotency_key)
      select p_uid, 'task_due', t.id, v_day,
             greatest(private.local_ts(v_day, v_prefs.deadline_time, v_tz), case when v_day = v_today then now() else '-infinity' end),
             'Due today: ' || t.title, -- fires on the due date itself
             null, '/tasks?view=today', 'task_due:' || t.id || ':' || v_day
      from public.tasks t
      where t.user_id = p_uid and t.parent_task_id is null and t.status in ('inbox', 'planned', 'in_progress')
        and t.due_date = v_day
      on conflict (idempotency_key) do nothing;
      get diagnostics v_rows = row_count; v_n := v_n + v_rows;
    end if;

    -- Goal deadlines
    if v_prefs.goal_deadlines then
      insert into public.reminders (user_id, type, entity_id, for_date, fire_at, title, body, link, idempotency_key)
      select p_uid, 'goal_deadline', g.id, v_day,
             greatest(private.local_ts(v_day, v_prefs.deadline_time, v_tz), case when v_day = v_today then now() else '-infinity' end),
             'Goal deadline today: ' || g.title,
             null, '/goals/' || g.id, 'goal_deadline:' || g.id || ':' || v_day
      from public.goals g
      where g.user_id = p_uid and g.status in ('not_started', 'active') and g.deadline = v_day
      on conflict (idempotency_key) do nothing;
      get diagnostics v_rows = row_count; v_n := v_n + v_rows;
    end if;

    -- Habit reminders (only if not already done; never sent late by more than 15 minutes)
    if v_prefs.habit_reminders then
      insert into public.reminders (user_id, type, entity_id, for_date, fire_at, title, body, link, idempotency_key)
      select p_uid, 'habit', h.id, v_day, private.local_ts(v_day, h.reminder_time, v_tz),
             'Habit: ' || h.title, null, '/habits', 'habit:' || h.id || ':' || v_day
      from public.habits h
      where h.user_id = p_uid and h.status = 'active' and h.reminder_time is not null
        and private.habit_scheduled_on(h.schedule, h.weekdays, v_day)
        and private.local_ts(v_day, h.reminder_time, v_tz) > now() - interval '15 minutes'
        and not exists (select 1 from public.habit_logs l where l.habit_id = h.id and l.log_date = v_day)
      on conflict (idempotency_key) do nothing;
      get diagnostics v_rows = row_count; v_n := v_n + v_rows;
    end if;

    -- Daily planning / review and weekly review prompts (never sent late by more than 15 minutes)
    if v_prefs.daily_planning and private.local_ts(v_day, v_prefs.daily_planning_time, v_tz) > now() - interval '15 minutes' then
      insert into public.reminders (user_id, type, for_date, fire_at, title, body, link, idempotency_key)
      values (p_uid, 'daily_planning', v_day, private.local_ts(v_day, v_prefs.daily_planning_time, v_tz),
              'Plan your day', 'Pick the few tasks that matter today.', '/tasks?view=today',
              'daily_planning:' || p_uid || ':' || v_day)
      on conflict (idempotency_key) do nothing;
      get diagnostics v_rows = row_count; v_n := v_n + v_rows;
    end if;
    if v_prefs.daily_review and private.local_ts(v_day, v_prefs.daily_review_time, v_tz) > now() - interval '15 minutes' then
      insert into public.reminders (user_id, type, for_date, fire_at, title, body, link, idempotency_key)
      values (p_uid, 'daily_review', v_day, private.local_ts(v_day, v_prefs.daily_review_time, v_tz),
              'Review your day', 'See what you finished and plan tomorrow.', '/',
              'daily_review:' || p_uid || ':' || v_day)
      on conflict (idempotency_key) do nothing;
      get diagnostics v_rows = row_count; v_n := v_n + v_rows;
    end if;
    if v_prefs.weekly_review and extract(dow from v_day)::smallint = v_prefs.weekly_review_day
       and private.local_ts(v_day, v_prefs.weekly_review_time, v_tz) > now() - interval '15 minutes' then
      insert into public.reminders (user_id, type, for_date, fire_at, title, body, link, idempotency_key)
      values (p_uid, 'weekly_review', v_day, private.local_ts(v_day, v_prefs.weekly_review_time, v_tz),
              'Weekly review', 'Look back at your week and set up the next one.', '/analytics',
              'weekly_review:' || p_uid || ':' || v_day)
      on conflict (idempotency_key) do nothing;
      get diagnostics v_rows = row_count; v_n := v_n + v_rows;
    end if;
  end loop;
  return v_n;
end;
$$;

-- Is the user's current local time inside their quiet hours?
create or replace function private.in_quiet_hours(p_uid uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_start time;
  v_end time;
  v_now time;
begin
  select quiet_start, quiet_end into v_start, v_end from public.notification_preferences where user_id = p_uid;
  if v_start is null then
    return false;
  end if;
  v_now := (now() at time zone coalesce((select timezone from public.profiles where id = p_uid), 'UTC'))::time;
  if v_start <= v_end then
    return v_now >= v_start and v_now < v_end;
  end if;
  return v_now >= v_start or v_now < v_end; -- wraps midnight, e.g. 22:00–07:00
end;
$$;

-- Turn due reminders into notifications (for one user, or everyone when p_uid is null).
create or replace function private.fire_due_reminders(p_uid uuid, p_limit integer default 500)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.reminders%rowtype;
  v_relevant boolean;
  v_prefs public.notification_preferences%rowtype;
  v_push boolean;
  v_n integer := 0;
begin
  for r in
    select * from public.reminders
    where status = 'pending' and fire_at <= now() and (p_uid is null or user_id = p_uid)
    order by fire_at
    limit p_limit
    for update skip locked
  loop
    select * into v_prefs from public.notification_preferences where user_id = r.user_id;
    v_relevant := case r.type
      when 'task_due' then coalesce(v_prefs.task_deadlines, true) and exists (
        select 1 from public.tasks t where t.id = r.entity_id and t.status in ('inbox', 'planned', 'in_progress')
          and t.due_date = r.for_date)
      when 'goal_deadline' then coalesce(v_prefs.goal_deadlines, true) and exists (
        select 1 from public.goals g where g.id = r.entity_id and g.status in ('not_started', 'active')
          and g.deadline = r.for_date)
      when 'habit' then coalesce(v_prefs.habit_reminders, true) and exists (
        select 1 from public.habits h where h.id = r.entity_id and h.status = 'active')
        and not exists (select 1 from public.habit_logs l where l.habit_id = r.entity_id and l.log_date = r.for_date)
      when 'daily_planning' then coalesce(v_prefs.daily_planning, false)
      when 'daily_review' then coalesce(v_prefs.daily_review, false)
      when 'weekly_review' then coalesce(v_prefs.weekly_review, false)
      else true
    end;
    -- A reminder more than 6 hours overdue (e.g. the Worker was down) is no longer useful.
    if not v_relevant or r.fire_at < now() - interval '6 hours' then
      update public.reminders set status = 'cancelled' where id = r.id;
      continue;
    end if;

    insert into public.notifications (user_id, reminder_id, type, title, body, link)
    values (r.user_id, r.id, r.type, r.title, r.body, r.link)
    on conflict (reminder_id) do nothing;

    v_push := coalesce(v_prefs.push_enabled, true)
              and exists (select 1 from public.push_subscriptions s where s.user_id = r.user_id and s.disabled_at is null)
              and not private.in_quiet_hours(r.user_id);
    update public.reminders
      set status = case when v_push then 'push_due' else 'sent' end,
          sent_at = case when v_push then null else now() end
      where id = r.id;
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;

-- ---------------------------------------------------------------------------
-- App-facing RPCs
-- ---------------------------------------------------------------------------
create or replace function public.sync_notifications()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.focus_require_user();
begin
  perform private.check_rate_limit('sync_notifications', 240, interval '1 hour');
  perform private.plan_reminders(v_uid);
  perform private.fire_due_reminders(v_uid);
  return jsonb_build_object(
    'unread', (select count(*) from public.notifications where user_id = v_uid and read_at is null));
end;
$$;

create or replace function public.mark_notifications_read(p_ids uuid[] default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.focus_require_user();
  v_n integer;
begin
  update public.notifications set read_at = now()
    where user_id = v_uid and read_at is null and (p_ids is null or id = any (p_ids));
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

-- Register this browser for push. A device belongs to whoever is signed in on it now.
create or replace function public.save_push_subscription(
  p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.focus_require_user();
  v_id uuid;
begin
  perform private.check_rate_limit('push_subscribe', 30, interval '1 hour');
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (v_uid, p_endpoint, p_p256dh, p_auth, left(p_user_agent, 400))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
        user_agent = excluded.user_agent, failure_count = 0, disabled_at = null
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.delete_push_subscription(p_endpoint text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = private.focus_require_user();
end;
$$;

-- Creates a reminder due now so the user can check notifications end to end.
create or replace function public.send_test_notification()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.focus_require_user();
  v_today date := private.user_today(auth.uid());
begin
  perform private.check_rate_limit('test_notification', 10, interval '1 hour');
  insert into public.reminders (user_id, type, for_date, fire_at, title, body, link, idempotency_key)
  values (v_uid, 'test', v_today, now(), 'Test notification', 'Notifications are working.', '/settings',
          'test:' || v_uid || ':' || extract(epoch from clock_timestamp())::bigint);
  perform private.fire_due_reminders(v_uid);
  return jsonb_build_object(
    'push_queued', exists (select 1 from public.reminders where user_id = v_uid and type = 'test' and status = 'push_due'));
end;
$$;

-- ---------------------------------------------------------------------------
-- Worker RPCs (service role only)
-- ---------------------------------------------------------------------------
create or replace function public.worker_tick(p_limit integer default 100)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_batch jsonb;
begin
  -- Plan for every user (idempotent), then fire everything due.
  for v_uid in select id from public.profiles loop
    perform private.plan_reminders(v_uid);
  end loop;
  perform private.fire_due_reminders(null, 2000);

  -- Release pushes stuck in 'pushing' (Worker died mid-send) for retry.
  update public.reminders set status = 'push_due'
    where status = 'pushing' and claimed_at < now() - interval '5 minutes';
  update public.reminders set status = 'failed', last_error = coalesce(last_error, 'too many attempts')
    where status = 'push_due' and attempts >= 5;

  with claimed as (
    update public.reminders r set status = 'pushing', claimed_at = now(), attempts = attempts + 1
    where r.id in (
      select id from public.reminders where status = 'push_due' order by fire_at limit p_limit for update skip locked)
    returning r.*
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'reminder_id', c.id, 'title', c.title, 'body', c.body, 'link', c.link, 'type', c.type,
           'subscriptions', coalesce((
             select jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
             from public.push_subscriptions s where s.user_id = c.user_id and s.disabled_at is null), '[]'::jsonb))),
         '[]'::jsonb)
    into v_batch
  from claimed c;
  return v_batch;
end;
$$;

-- p_results: [{ "reminder_id": uuid, "subscriptions": [{ "id": uuid, "status": int, "error": text? }] }]
create or replace function public.worker_report(p_results jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r jsonb;
  s jsonb;
  v_ok boolean;
  v_status integer;
  v_last_error text;
  v_sent integer := 0;
  v_removed integer := 0;
begin
  for r in select * from jsonb_array_elements(coalesce(p_results, '[]'::jsonb)) loop
    v_ok := false;
    v_last_error := null;
    for s in select * from jsonb_array_elements(coalesce(r -> 'subscriptions', '[]'::jsonb)) loop
      v_status := coalesce((s ->> 'status')::integer, 0);
      if v_status between 200 and 299 then
        v_ok := true;
        update public.push_subscriptions set last_success_at = now(), failure_count = 0
          where id = (s ->> 'id')::uuid;
      elsif v_status in (404, 410) then
        delete from public.push_subscriptions where id = (s ->> 'id')::uuid; -- expired / unsubscribed
        v_removed := v_removed + 1;
      else
        v_last_error := coalesce(s ->> 'error', 'HTTP ' || v_status);
        update public.push_subscriptions
          set failure_count = failure_count + 1,
              disabled_at = case when failure_count + 1 >= 5 then now() else disabled_at end
          where id = (s ->> 'id')::uuid;
      end if;
    end loop;

    update public.reminders
      set status = case
                     when v_ok then 'sent'
                     when not exists (select 1 from public.push_subscriptions ps
                                      where ps.user_id = reminders.user_id and ps.disabled_at is null) then 'sent' -- in-app only now
                     when attempts >= 5 then 'failed'
                     else 'push_due' end,
          sent_at = case when v_ok then now() else sent_at end,
          last_error = v_last_error
      where id = (r ->> 'reminder_id')::uuid and status = 'pushing';
    if v_ok then v_sent := v_sent + 1; end if;
  end loop;
  return jsonb_build_object('sent', v_sent, 'subscriptions_removed', v_removed);
end;
$$;

-- ---------------------------------------------------------------------------
-- Export: events, preferences and notifications (push keys are device secrets: excluded)
-- ---------------------------------------------------------------------------
create or replace function public.export_my_data()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = 'insufficient_privilege';
  end if;
  perform private.check_rate_limit('export', 10, interval '1 hour');
  return jsonb_build_object(
    'exported_at', now(),
    'format_version', 4,
    'profile', (select to_jsonb(p) from public.profiles p where p.id = v_uid),
    'goals', coalesce((select jsonb_agg(to_jsonb(g) order by g.created_at) from public.goals g where g.user_id = v_uid), '[]'),
    'goal_milestones', coalesce((select jsonb_agg(to_jsonb(m) order by m.created_at) from public.goal_milestones m where m.user_id = v_uid), '[]'),
    'goal_targets', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at) from public.goal_targets t where t.user_id = v_uid), '[]'),
    'projects', coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at) from public.projects p where p.user_id = v_uid), '[]'),
    'tasks', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at) from public.tasks t where t.user_id = v_uid), '[]'),
    'task_schedules', coalesce((select jsonb_agg(to_jsonb(s) order by s.created_at) from public.task_schedules s where s.user_id = v_uid), '[]'),
    'task_occurrences', coalesce((select jsonb_agg(to_jsonb(o) order by o.occurrence_date) from public.task_occurrences o where o.user_id = v_uid), '[]'),
    'focus_preferences', (select to_jsonb(f) from public.focus_preferences f where f.user_id = v_uid),
    'focus_sessions', coalesce((select jsonb_agg(to_jsonb(s) order by s.started_at) from public.focus_sessions s where s.user_id = v_uid), '[]'),
    'focus_segments', coalesce((select jsonb_agg(to_jsonb(g) order by g.started_at) from public.focus_segments g where g.user_id = v_uid), '[]'),
    'habits', coalesce((select jsonb_agg(to_jsonb(h) order by h.created_at) from public.habits h where h.user_id = v_uid), '[]'),
    'habit_logs', coalesce((select jsonb_agg(to_jsonb(l) order by l.log_date) from public.habit_logs l where l.user_id = v_uid), '[]'),
    'calendar_events', coalesce((select jsonb_agg(to_jsonb(e) order by e.created_at) from public.calendar_events e where e.user_id = v_uid), '[]'),
    'notification_preferences', (select to_jsonb(n) from public.notification_preferences n where n.user_id = v_uid),
    'notifications', coalesce((select jsonb_agg(to_jsonb(n) order by n.created_at) from public.notifications n where n.user_id = v_uid), '[]'),
    'push_devices', (select count(*) from public.push_subscriptions where user_id = v_uid),
    'user_challenges', coalesce((select jsonb_agg(to_jsonb(c) order by c.period_start) from public.user_challenges c where c.user_id = v_uid), '[]'),
    'user_achievements', coalesce((select jsonb_agg(to_jsonb(a) order by a.unlocked_at) from public.user_achievements a where a.user_id = v_uid), '[]'),
    'xp_transactions', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from public.xp_transactions x where x.user_id = v_uid), '[]'),
    'user_progression', (select to_jsonb(u) from public.user_progression u where u.user_id = v_uid)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function
  public.sync_notifications(), public.mark_notifications_read(uuid[]),
  public.save_push_subscription(text, text, text, text), public.delete_push_subscription(text),
  public.send_test_notification(), public.export_my_data(),
  public.worker_tick(integer), public.worker_report(jsonb)
  from public, anon, authenticated;
grant execute on function
  public.sync_notifications(), public.mark_notifications_read(uuid[]),
  public.save_push_subscription(text, text, text, text), public.delete_push_subscription(text),
  public.send_test_notification(), public.export_my_data()
  to authenticated;
grant execute on function public.worker_tick(integer), public.worker_report(jsonb) to service_role;
