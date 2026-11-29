-- Phase 2 · Focus timer (PRD FOCUS-1…12, ARCHITECTURE §3)
--
-- Principles
--   * The database clock is the only clock: every timestamp comes from now() inside an RPC.
--   * Focus time = sum of focus_segments. Breaks and pauses are never segments.
--   * One active session per user (partial unique index + per-user advisory lock).
--   * Every mutating RPC takes a client request_id; replays are no-ops (focus_events unique).
--   * Wrong-state calls (e.g. pause while already paused in another tab) do not error: they
--     return the current state with applied = false so the client can resync.
--   * Pomodoro intervals are capped server-side: a device that sleeps through the end of an
--     interval is credited the interval length, not the sleep.
--   * A segment open longer than the user's threshold needs explicit confirmation or a
--     corrected end time before the session can finish (no silent unlimited credit).

-- ---------------------------------------------------------------------------
-- Preferences
-- ---------------------------------------------------------------------------
create table public.focus_preferences (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  focus_minutes smallint not null default 25 check (focus_minutes between 1 and 240),
  short_break_minutes smallint not null default 5 check (short_break_minutes between 1 and 60),
  long_break_minutes smallint not null default 15 check (long_break_minutes between 1 and 120),
  long_break_every smallint not null default 4 check (long_break_every between 1 and 12),
  daily_target_minutes smallint check (daily_target_minutes is null or daily_target_minutes between 1 and 1440),
  abandoned_threshold_minutes smallint not null default 240
    check (abandoned_threshold_minutes between 30 and 1440),
  default_mode text not null default 'stopwatch' check (default_mode in ('stopwatch', 'pomodoro')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger focus_preferences_updated_at before update on public.focus_preferences
  for each row execute function private.set_updated_at();

alter table public.focus_preferences enable row level security;
create policy focus_preferences_select on public.focus_preferences for select to authenticated
  using ((select auth.uid()) = user_id);
create policy focus_preferences_insert on public.focus_preferences for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy focus_preferences_update on public.focus_preferences for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy focus_preferences_delete on public.focus_preferences for delete to authenticated
  using ((select auth.uid()) = user_id);
revoke all on table public.focus_preferences from anon, authenticated;
grant select, insert, update, delete on table public.focus_preferences to authenticated;

-- ---------------------------------------------------------------------------
-- Sessions, segments, events (RPC-only writes)
-- ---------------------------------------------------------------------------
create table public.focus_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  mode text not null check (mode in ('stopwatch', 'pomodoro')),
  status text not null check (status in ('running', 'paused', 'break', 'completed', 'discarded')),
  -- Context captured at the time of focus (derived server-side from the task/project).
  task_id uuid references public.tasks (id) on delete set null,
  project_id uuid references public.projects (id) on delete set null,
  goal_id uuid references public.goals (id) on delete set null,
  -- Pomodoro settings snapshot, so later preference changes don't rewrite history.
  config jsonb not null default '{}',
  interval_index integer not null default 0 check (interval_index >= 0), -- completed focus intervals
  interval_focus_base integer not null default 0 check (interval_focus_base >= 0), -- focus seconds before current interval
  break_kind text check (break_kind in ('short', 'long')),
  break_started_at timestamptz,
  started_at timestamptz not null,
  ended_at timestamptz,
  total_focus_seconds integer not null default 0 check (total_focus_seconds >= 0),
  note text check (note is null or char_length(note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint focus_sessions_end check (ended_at is null or ended_at >= started_at),
  constraint focus_sessions_final check ((status in ('completed', 'discarded')) = (ended_at is not null)),
  constraint focus_sessions_break check ((status = 'break') = (break_started_at is not null))
);

-- At most one active session per user (PRD FOCUS-7).
create unique index focus_sessions_one_active on public.focus_sessions (user_id)
  where status in ('running', 'paused', 'break');
create index focus_sessions_user_started_idx on public.focus_sessions (user_id, started_at desc);
create index focus_sessions_task_idx on public.focus_sessions (task_id);
create index focus_sessions_project_idx on public.focus_sessions (project_id);
create index focus_sessions_goal_idx on public.focus_sessions (goal_id);

create table public.focus_segments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid not null references public.focus_sessions (id) on delete cascade,
  started_at timestamptz not null,
  ended_at timestamptz,
  end_reason text check (end_reason in ('pause', 'break', 'finish', 'discard', 'corrected', 'trimmed')),
  created_at timestamptz not null default now(),
  constraint focus_segments_end check (ended_at is null or ended_at >= started_at)
);

-- At most one open segment per session.
create unique index focus_segments_one_open on public.focus_segments (session_id) where ended_at is null;
create index focus_segments_user_started_idx on public.focus_segments (user_id, started_at);
create index focus_segments_session_idx on public.focus_segments (session_id, started_at);

create table public.focus_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid references public.focus_sessions (id) on delete cascade,
  type text not null check (type in (
    'start', 'pause', 'resume', 'break_start', 'next_interval', 'finish', 'discard',
    'context', 'trim', 'delete')),
  request_id uuid not null,
  payload jsonb not null default '{}',
  occurred_at timestamptz not null default now(),
  unique (user_id, request_id)
);

create index focus_events_session_idx on public.focus_events (session_id, occurred_at);

create trigger focus_sessions_updated_at before update on public.focus_sessions
  for each row execute function private.set_updated_at();

alter table public.focus_sessions enable row level security;
alter table public.focus_segments enable row level security;
alter table public.focus_events enable row level security;

create policy focus_sessions_select on public.focus_sessions for select to authenticated
  using ((select auth.uid()) = user_id);
create policy focus_sessions_insert on public.focus_sessions for insert to authenticated with check (false);
create policy focus_sessions_update on public.focus_sessions for update to authenticated using (false) with check (false);
create policy focus_sessions_delete on public.focus_sessions for delete to authenticated using (false);

create policy focus_segments_select on public.focus_segments for select to authenticated
  using ((select auth.uid()) = user_id);
create policy focus_segments_insert on public.focus_segments for insert to authenticated with check (false);
create policy focus_segments_update on public.focus_segments for update to authenticated using (false) with check (false);
create policy focus_segments_delete on public.focus_segments for delete to authenticated using (false);

create policy focus_events_select on public.focus_events for select to authenticated
  using ((select auth.uid()) = user_id);
create policy focus_events_insert on public.focus_events for insert to authenticated with check (false);
create policy focus_events_update on public.focus_events for update to authenticated using (false) with check (false);
create policy focus_events_delete on public.focus_events for delete to authenticated using (false);

revoke all on table public.focus_sessions, public.focus_segments, public.focus_events from anon, authenticated;
grant select on table public.focus_sessions, public.focus_segments, public.focus_events to authenticated;

-- ---------------------------------------------------------------------------
-- XP: focus minutes, and corrections when a finished session is shortened or deleted
-- (PRD D-8, approved: never more than that session earned, so totals never go negative).
-- ---------------------------------------------------------------------------
insert into public.xp_rules (event_type, xp_amount, description)
values ('focus_correction', 1, 'Removes focus XP when a session is shortened or deleted');

alter table public.xp_transactions drop constraint xp_transactions_amount_check;
alter table public.xp_transactions add constraint xp_transactions_amount_check
  check (amount >= 0 or event_type = 'focus_correction');

alter table public.user_progression add column lifetime_focus_seconds bigint not null default 0
  check (lifetime_focus_seconds >= 0);

-- Removes up to p_minutes of the XP this session earned. Returns XP removed (positive number).
create or replace function private.revoke_focus_xp(p_user uuid, p_session_id uuid, p_minutes integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_net integer;
  v_remove integer;
  v_n integer;
begin
  select coalesce(sum(amount), 0) into v_net from public.xp_transactions
    where user_id = p_user and source_id = p_session_id
      and event_type in ('focus_minute', 'focus_correction');
  v_remove := least(v_net, greatest(p_minutes, 0));
  if v_remove <= 0 then
    return 0;
  end if;
  select count(*) + 1 into v_n from public.xp_transactions
    where user_id = p_user and source_id = p_session_id and event_type = 'focus_correction';
  insert into public.xp_transactions (user_id, event_type, event_key, amount, source_table, source_id)
  values (p_user, 'focus_correction', 'focus_correction:' || p_session_id || ':' || v_n,
          -v_remove, 'focus_sessions', p_session_id);
  update public.user_progression set total_xp = total_xp - v_remove, updated_at = now()
    where user_id = p_user;
  return v_remove;
end;
$$;

-- ---------------------------------------------------------------------------
-- Internal helpers
-- ---------------------------------------------------------------------------
-- Serialises all focus operations of one user (concurrent tabs/devices).
create or replace function private.focus_lock(p_user uuid)
returns void
language sql
set search_path = ''
as $$
  select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('focus:' || p_user::text, 0));
$$;

-- Focus seconds in closed segments of a session.
create or replace function private.focus_closed_seconds(p_session_id uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select coalesce(sum(extract(epoch from (ended_at - started_at)))::integer, 0)
  from public.focus_segments where session_id = p_session_id and ended_at is not null;
$$;

-- Where the open segment must end if closed at p_at: Pomodoro caps it at the interval end.
create or replace function private.focus_segment_end(p_session public.focus_sessions, p_at timestamptz)
returns timestamptz
language plpgsql
stable
set search_path = ''
as $$
declare
  v_open public.focus_segments%rowtype;
  v_remaining integer;
begin
  select * into v_open from public.focus_segments where session_id = p_session.id and ended_at is null;
  if not found then
    return null;
  end if;
  if p_session.mode <> 'pomodoro' then
    return greatest(p_at, v_open.started_at);
  end if;
  v_remaining := (p_session.config ->> 'focus_minutes')::integer * 60
                 - (private.focus_closed_seconds(p_session.id) - p_session.interval_focus_base);
  return greatest(v_open.started_at, least(p_at, v_open.started_at + make_interval(secs => greatest(v_remaining, 0))));
end;
$$;

-- Full client state for a session (or null), with the server clock for offset estimation.
create or replace function private.focus_state(p_session_id uuid, p_applied boolean, p_extra jsonb default '{}')
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'applied', p_applied,
    'server_now', now(),
    'session', (select to_jsonb(s) from public.focus_sessions s where s.id = p_session_id),
    'segments', coalesce((select jsonb_agg(jsonb_build_object(
        'id', g.id, 'started_at', g.started_at, 'ended_at', g.ended_at) order by g.started_at)
      from public.focus_segments g where g.session_id = p_session_id), '[]'::jsonb)
  ) || p_extra;
$$;

-- Returns true (and the caller should return current state) if this request was already applied.
create or replace function private.focus_seen(p_user uuid, p_request_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from public.focus_events where user_id = p_user and request_id = p_request_id);
$$;

create or replace function private.focus_log(
  p_user uuid, p_session_id uuid, p_type text, p_request_id uuid, p_payload jsonb default '{}')
returns void
language sql
set search_path = ''
as $$
  insert into public.focus_events (user_id, session_id, type, request_id, payload)
  values (p_user, p_session_id, p_type, p_request_id, p_payload);
$$;

create or replace function private.focus_require_user()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = 'insufficient_privilege';
  end if;
  return auth.uid();
end;
$$;

-- Resolves and validates context: task -> project -> goal are derived, never trusted.
create or replace function private.focus_context(
  p_user uuid, p_task_id uuid, p_project_id uuid, p_goal_id uuid,
  out o_task uuid, out o_project uuid, out o_goal uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_task_id is not null then
    select t.id, t.project_id, t.goal_id into o_task, o_project, o_goal
      from public.tasks t where t.id = p_task_id and t.user_id = p_user;
    if o_task is null then
      raise exception 'Task not found' using errcode = 'foreign_key_violation';
    end if;
  elsif p_project_id is not null then
    select p.id, p.goal_id into o_project, o_goal
      from public.projects p where p.id = p_project_id and p.user_id = p_user;
    if o_project is null then
      raise exception 'Project not found' using errcode = 'foreign_key_violation';
    end if;
  elsif p_goal_id is not null then
    select g.id into o_goal from public.goals g where g.id = p_goal_id and g.user_id = p_user;
    if o_goal is null then
      raise exception 'Goal not found' using errcode = 'foreign_key_violation';
    end if;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- API
-- ---------------------------------------------------------------------------
create or replace function public.focus_get_active()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.focus_require_user();
  v_id uuid;
begin
  select id into v_id from public.focus_sessions
    where user_id = v_uid and status in ('running', 'paused', 'break');
  return private.focus_state(v_id, true);
end;
$$;

create or replace function public.focus_start(
  p_request_id uuid,
  p_mode text,
  p_task_id uuid default null,
  p_project_id uuid default null,
  p_goal_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.focus_require_user();
  v_active uuid;
  v_ctx record;
  v_prefs public.focus_preferences%rowtype;
  v_config jsonb := '{}';
  v_id uuid;
begin
  perform private.focus_lock(v_uid);
  select id into v_active from public.focus_sessions
    where user_id = v_uid and status in ('running', 'paused', 'break');

  if private.focus_seen(v_uid, p_request_id) or v_active is not null then
    -- Replay, or another tab/device already started: return the existing session.
    return private.focus_state(v_active, false);
  end if;
  if p_mode not in ('stopwatch', 'pomodoro') then
    raise exception 'Unknown mode %', p_mode using errcode = 'check_violation';
  end if;
  perform private.check_rate_limit('focus_start', 60, interval '1 hour');

  select * into v_ctx from private.focus_context(v_uid, p_task_id, p_project_id, p_goal_id);

  if p_mode = 'pomodoro' then
    select * into v_prefs from public.focus_preferences where user_id = v_uid;
    v_config := jsonb_build_object(
      'focus_minutes', coalesce(v_prefs.focus_minutes, 25),
      'short_break_minutes', coalesce(v_prefs.short_break_minutes, 5),
      'long_break_minutes', coalesce(v_prefs.long_break_minutes, 15),
      'long_break_every', coalesce(v_prefs.long_break_every, 4));
  end if;

  insert into public.focus_sessions (user_id, mode, status, task_id, project_id, goal_id, config, started_at)
  values (v_uid, p_mode, 'running', v_ctx.o_task, v_ctx.o_project, v_ctx.o_goal, v_config, now())
  returning id into v_id;
  insert into public.focus_segments (user_id, session_id, started_at) values (v_uid, v_id, now());
  perform private.focus_log(v_uid, v_id, 'start', p_request_id, jsonb_build_object('mode', p_mode));
  return private.focus_state(v_id, true);
end;
$$;

create or replace function public.focus_pause(p_request_id uuid, p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.focus_require_user();
  v_s public.focus_sessions%rowtype;
  v_end timestamptz;
begin
  perform private.focus_lock(v_uid);
  select * into v_s from public.focus_sessions where id = p_session_id and user_id = v_uid for update;
  if not found then
    raise exception 'Session not found' using errcode = 'no_data_found';
  end if;
  if private.focus_seen(v_uid, p_request_id) or v_s.status <> 'running' then
    return private.focus_state(v_s.id, false);
  end if;
  v_end := private.focus_segment_end(v_s, now());
  update public.focus_segments set ended_at = v_end, end_reason = 'pause'
    where session_id = v_s.id and ended_at is null;
  update public.focus_sessions set status = 'paused' where id = v_s.id;
  perform private.focus_log(v_uid, v_s.id, 'pause', p_request_id);
  return private.focus_state(v_s.id, true);
end;
$$;

create or replace function public.focus_resume(p_request_id uuid, p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.focus_require_user();
  v_s public.focus_sessions%rowtype;
begin
  perform private.focus_lock(v_uid);
  select * into v_s from public.focus_sessions where id = p_session_id and user_id = v_uid for update;
  if not found then
    raise exception 'Session not found' using errcode = 'no_data_found';
  end if;
  if private.focus_seen(v_uid, p_request_id) or v_s.status <> 'paused' then
    return private.focus_state(v_s.id, false);
  end if;
  insert into public.focus_segments (user_id, session_id, started_at) values (v_uid, v_s.id, now());
  update public.focus_sessions set status = 'running' where id = v_s.id;
  perform private.focus_log(v_uid, v_s.id, 'resume', p_request_id);
  return private.focus_state(v_s.id, true);
end;
$$;

-- Pomodoro: end the current focus interval and start its break. The break starts when the
-- interval actually ended (capped), so a late tap doesn't shorten the break.
create or replace function public.focus_start_break(p_request_id uuid, p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.focus_require_user();
  v_s public.focus_sessions%rowtype;
  v_end timestamptz;
  v_index integer;
begin
  perform private.focus_lock(v_uid);
  select * into v_s from public.focus_sessions where id = p_session_id and user_id = v_uid for update;
  if not found then
    raise exception 'Session not found' using errcode = 'no_data_found';
  end if;
  if private.focus_seen(v_uid, p_request_id) or v_s.mode <> 'pomodoro'
     or v_s.status not in ('running', 'paused') then
    return private.focus_state(v_s.id, false);
  end if;
  if v_s.status = 'running' then
    v_end := private.focus_segment_end(v_s, now());
    update public.focus_segments set ended_at = v_end, end_reason = 'break'
      where session_id = v_s.id and ended_at is null;
  else
    v_end := now();
  end if;
  v_index := v_s.interval_index + 1;
  update public.focus_sessions
    set status = 'break',
        interval_index = v_index,
        break_kind = case when v_index % (config ->> 'long_break_every')::integer = 0 then 'long' else 'short' end,
        break_started_at = v_end
    where id = v_s.id;
  perform private.focus_log(v_uid, v_s.id, 'break_start', p_request_id);
  return private.focus_state(v_s.id, true);
end;
$$;

-- Pomodoro: skip the break / start the next focus interval.
create or replace function public.focus_next_interval(p_request_id uuid, p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.focus_require_user();
  v_s public.focus_sessions%rowtype;
begin
  perform private.focus_lock(v_uid);
  select * into v_s from public.focus_sessions where id = p_session_id and user_id = v_uid for update;
  if not found then
    raise exception 'Session not found' using errcode = 'no_data_found';
  end if;
  if private.focus_seen(v_uid, p_request_id) or v_s.status <> 'break' then
    return private.focus_state(v_s.id, false);
  end if;
  insert into public.focus_segments (user_id, session_id, started_at) values (v_uid, v_s.id, now());
  update public.focus_sessions
    set status = 'running', break_kind = null, break_started_at = null,
        interval_focus_base = private.focus_closed_seconds(v_s.id)
    where id = v_s.id;
  perform private.focus_log(v_uid, v_s.id, 'next_interval', p_request_id);
  return private.focus_state(v_s.id, true);
end;
$$;

-- Finish. If the open segment is longer than the abandoned threshold, the caller must either
-- pass p_corrected_end (when they actually stopped) or p_confirm_long = true.
create or replace function public.focus_finish(
  p_request_id uuid,
  p_session_id uuid,
  p_corrected_end timestamptz default null,
  p_confirm_long boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.focus_require_user();
  v_s public.focus_sessions%rowtype;
  v_open public.focus_segments%rowtype;
  v_threshold integer;
  v_end timestamptz;
  v_total integer;
  v_xp integer := 0;
begin
  perform private.focus_lock(v_uid);
  select * into v_s from public.focus_sessions where id = p_session_id and user_id = v_uid for update;
  if not found then
    raise exception 'Session not found' using errcode = 'no_data_found';
  end if;
  if private.focus_seen(v_uid, p_request_id) or v_s.status in ('completed', 'discarded') then
    return private.focus_state(v_s.id, false);
  end if;

  select * into v_open from public.focus_segments where session_id = v_s.id and ended_at is null;
  if found then
    select coalesce(abandoned_threshold_minutes, 240) into v_threshold
      from public.focus_preferences where user_id = v_uid;
    v_threshold := coalesce(v_threshold, 240);
    if p_corrected_end is not null then
      if p_corrected_end < v_open.started_at or p_corrected_end > now() then
        raise exception 'The end time must be between the segment start and now'
          using errcode = 'check_violation';
      end if;
      v_end := private.focus_segment_end(v_s, p_corrected_end);
      update public.focus_segments set ended_at = v_end, end_reason = 'corrected' where id = v_open.id;
    else
      v_end := private.focus_segment_end(v_s, now());
      if v_end - v_open.started_at > make_interval(mins => v_threshold) and not p_confirm_long then
        return private.focus_state(v_s.id, false, jsonb_build_object(
          'needs_review', true, 'threshold_minutes', v_threshold));
      end if;
      update public.focus_segments set ended_at = v_end, end_reason = 'finish' where id = v_open.id;
    end if;
  end if;

  v_total := private.focus_closed_seconds(v_s.id);
  update public.focus_sessions
    set status = 'completed', ended_at = greatest(now(), started_at), total_focus_seconds = v_total,
        break_kind = null, break_started_at = null
    where id = v_s.id;

  v_xp := private.award_xp(v_uid, 'focus_minute', 'focus_session:' || v_s.id, 'focus_sessions', v_s.id,
                           v_total / 60);
  insert into public.user_progression (user_id, lifetime_focus_seconds) values (v_uid, v_total)
  on conflict (user_id) do update
    set lifetime_focus_seconds = public.user_progression.lifetime_focus_seconds + excluded.lifetime_focus_seconds,
        updated_at = now();

  perform private.focus_log(v_uid, v_s.id, 'finish', p_request_id,
                            jsonb_build_object('total_focus_seconds', v_total, 'xp', v_xp));
  return private.focus_state(v_s.id, true, jsonb_build_object('xp_awarded', v_xp));
end;
$$;

create or replace function public.focus_discard(p_request_id uuid, p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.focus_require_user();
  v_s public.focus_sessions%rowtype;
begin
  perform private.focus_lock(v_uid);
  select * into v_s from public.focus_sessions where id = p_session_id and user_id = v_uid for update;
  if not found then
    raise exception 'Session not found' using errcode = 'no_data_found';
  end if;
  if private.focus_seen(v_uid, p_request_id) or v_s.status in ('completed', 'discarded') then
    return private.focus_state(v_s.id, false);
  end if;
  update public.focus_segments set ended_at = greatest(now(), started_at), end_reason = 'discard'
    where session_id = v_s.id and ended_at is null;
  update public.focus_sessions
    set status = 'discarded', ended_at = greatest(now(), started_at), total_focus_seconds = 0,
        break_kind = null, break_started_at = null
    where id = v_s.id;
  perform private.focus_log(v_uid, v_s.id, 'discard', p_request_id);
  return private.focus_state(v_s.id, true);
end;
$$;

-- Change what an active session is linked to (e.g. started unassigned, picked a task later).
create or replace function public.focus_set_context(
  p_request_id uuid, p_session_id uuid,
  p_task_id uuid default null, p_project_id uuid default null, p_goal_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.focus_require_user();
  v_s public.focus_sessions%rowtype;
  v_ctx record;
begin
  perform private.focus_lock(v_uid);
  select * into v_s from public.focus_sessions where id = p_session_id and user_id = v_uid for update;
  if not found then
    raise exception 'Session not found' using errcode = 'no_data_found';
  end if;
  if private.focus_seen(v_uid, p_request_id) or v_s.status in ('completed', 'discarded') then
    return private.focus_state(v_s.id, false);
  end if;
  select * into v_ctx from private.focus_context(v_uid, p_task_id, p_project_id, p_goal_id);
  update public.focus_sessions
    set task_id = v_ctx.o_task, project_id = v_ctx.o_project, goal_id = v_ctx.o_goal
    where id = v_s.id;
  perform private.focus_log(v_uid, v_s.id, 'context', p_request_id);
  return private.focus_state(v_s.id, true);
end;
$$;

-- Shorten a finished session to p_focus_seconds by trimming its latest segments.
-- XP is reduced accordingly (never more than this session earned).
create or replace function public.focus_trim_session(
  p_request_id uuid, p_session_id uuid, p_focus_seconds integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.focus_require_user();
  v_s public.focus_sessions%rowtype;
  v_excess integer;
  v_seg record;
  v_len integer;
  v_removed_xp integer;
begin
  perform private.focus_lock(v_uid);
  select * into v_s from public.focus_sessions where id = p_session_id and user_id = v_uid for update;
  if not found then
    raise exception 'Session not found' using errcode = 'no_data_found';
  end if;
  if private.focus_seen(v_uid, p_request_id) then
    return private.focus_state(v_s.id, false);
  end if;
  if v_s.status <> 'completed' then
    raise exception 'Only finished sessions can be shortened' using errcode = 'check_violation';
  end if;
  if p_focus_seconds < 0 or p_focus_seconds >= v_s.total_focus_seconds then
    raise exception 'The new duration must be shorter than the current one'
      using errcode = 'check_violation';
  end if;

  v_excess := v_s.total_focus_seconds - p_focus_seconds;
  for v_seg in
    select id, started_at, ended_at from public.focus_segments
    where session_id = v_s.id order by started_at desc
  loop
    exit when v_excess <= 0;
    v_len := extract(epoch from (v_seg.ended_at - v_seg.started_at))::integer;
    if v_len <= v_excess then
      delete from public.focus_segments where id = v_seg.id;
      v_excess := v_excess - v_len;
    else
      update public.focus_segments
        set ended_at = ended_at - make_interval(secs => v_excess), end_reason = 'trimmed'
        where id = v_seg.id;
      v_excess := 0;
    end if;
  end loop;

  update public.focus_sessions set total_focus_seconds = private.focus_closed_seconds(v_s.id)
    where id = v_s.id;
  update public.user_progression
    set lifetime_focus_seconds = greatest(0, lifetime_focus_seconds - (v_s.total_focus_seconds - p_focus_seconds)),
        updated_at = now()
    where user_id = v_uid;
  v_removed_xp := private.revoke_focus_xp(v_uid, v_s.id,
                   v_s.total_focus_seconds / 60 - p_focus_seconds / 60);
  perform private.focus_log(v_uid, v_s.id, 'trim', p_request_id,
                            jsonb_build_object('from', v_s.total_focus_seconds, 'to', p_focus_seconds));
  return private.focus_state(v_s.id, true, jsonb_build_object('xp_removed', v_removed_xp));
end;
$$;

-- Delete a finished or discarded session. Its focus XP is removed.
create or replace function public.focus_delete_session(p_request_id uuid, p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.focus_require_user();
  v_s public.focus_sessions%rowtype;
  v_removed_xp integer;
begin
  perform private.focus_lock(v_uid);
  if private.focus_seen(v_uid, p_request_id) then
    return jsonb_build_object('applied', false, 'server_now', now());
  end if;
  select * into v_s from public.focus_sessions where id = p_session_id and user_id = v_uid for update;
  if not found then
    raise exception 'Session not found' using errcode = 'no_data_found';
  end if;
  if v_s.status not in ('completed', 'discarded') then
    raise exception 'Finish or discard the session before deleting it' using errcode = 'check_violation';
  end if;
  v_removed_xp := private.revoke_focus_xp(v_uid, v_s.id, v_s.total_focus_seconds / 60);
  update public.user_progression
    set lifetime_focus_seconds = greatest(0, lifetime_focus_seconds - v_s.total_focus_seconds),
        updated_at = now()
    where user_id = v_uid;
  delete from public.focus_sessions where id = v_s.id;
  -- Logged without a session reference (the session row is gone).
  perform private.focus_log(v_uid, null, 'delete', p_request_id,
                            jsonb_build_object('session_id', v_s.id, 'seconds', v_s.total_focus_seconds));
  return jsonb_build_object('applied', true, 'server_now', now(), 'xp_removed', v_removed_xp);
end;
$$;

-- ---------------------------------------------------------------------------
-- Daily focus totals in the user's timezone. Segments crossing local midnight are split
-- across days (PRD ANLY-5). Only closed segments of non-discarded sessions count; the
-- client adds the live part of an open segment for "today".
-- ---------------------------------------------------------------------------
create or replace function public.focus_daily_totals(p_from date, p_to date)
returns table (day date, focus_seconds integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.focus_require_user();
  v_tz text;
begin
  if p_to < p_from or p_to - p_from > 400 then
    raise exception 'Date range must be 1–400 days' using errcode = 'check_violation';
  end if;
  select timezone into v_tz from public.profiles where id = v_uid;
  v_tz := coalesce(v_tz, 'UTC');
  return query
    with days as (
      select d::date as day,
             (d::date)::timestamp at time zone v_tz as day_start,
             (d::date + 1)::timestamp at time zone v_tz as day_end
      from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') as d
    ),
    segs as (
      select g.started_at, g.ended_at
      from public.focus_segments g
      join public.focus_sessions s on s.id = g.session_id
      where g.user_id = v_uid and s.status <> 'discarded' and g.ended_at is not null
        and g.ended_at > (p_from::timestamp at time zone v_tz)
        and g.started_at < ((p_to + 1)::timestamp at time zone v_tz)
    )
    -- NB: Postgres LEAST/GREATEST ignore NULLs, so days with no segment (NULLs from the left
    -- join) must be filtered out explicitly or they would count as a full day.
    select days.day,
           coalesce(sum(greatest(0, extract(epoch from (least(segs.ended_at, days.day_end)
                                                       - greatest(segs.started_at, days.day_start)))))
                      filter (where segs.started_at is not null), 0)::integer
    from days
    left join segs on segs.started_at < days.day_end and segs.ended_at > days.day_start
    group by days.day
    order by days.day;
end;
$$;

-- ---------------------------------------------------------------------------
-- Export now includes focus data.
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
    'format_version', 2,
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
  public.focus_get_active(),
  public.focus_start(uuid, text, uuid, uuid, uuid),
  public.focus_pause(uuid, uuid),
  public.focus_resume(uuid, uuid),
  public.focus_start_break(uuid, uuid),
  public.focus_next_interval(uuid, uuid),
  public.focus_finish(uuid, uuid, timestamptz, boolean),
  public.focus_discard(uuid, uuid),
  public.focus_set_context(uuid, uuid, uuid, uuid, uuid),
  public.focus_trim_session(uuid, uuid, integer),
  public.focus_delete_session(uuid, uuid),
  public.focus_daily_totals(date, date),
  public.export_my_data()
  from public, anon;
grant execute on function
  public.focus_get_active(),
  public.focus_start(uuid, text, uuid, uuid, uuid),
  public.focus_pause(uuid, uuid),
  public.focus_resume(uuid, uuid),
  public.focus_start_break(uuid, uuid),
  public.focus_next_interval(uuid, uuid),
  public.focus_finish(uuid, uuid, timestamptz, boolean),
  public.focus_discard(uuid, uuid),
  public.focus_set_context(uuid, uuid, uuid, uuid, uuid),
  public.focus_trim_session(uuid, uuid, integer),
  public.focus_delete_session(uuid, uuid),
  public.focus_daily_totals(date, date),
  public.export_my_data()
  to authenticated;
