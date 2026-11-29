-- Phase 1 · XP ledger foundation + completion / recurrence RPCs
--
-- XP is created early so completions record rewards from day one; levels, ranks and the
-- Status screen arrive in Phase 4. The client can never write XP: only private.award_xp,
-- called inside RPC transactions, inserts into the ledger.

-- ---------------------------------------------------------------------------
-- Config: XP per event type (centralised, configurable — PRD RPG-2)
-- ---------------------------------------------------------------------------
create table public.xp_rules (
  event_type text primary key check (event_type ~ '^[a-z_]{1,40}$'),
  xp_amount integer not null check (xp_amount between 0 and 10000),
  description text not null,
  updated_at timestamptz not null default now()
);

insert into public.xp_rules (event_type, xp_amount, description) values
  ('focus_minute', 1, 'One verified focus minute'),
  ('task_completed', 10, 'Completed planned task'),
  ('habit_completed', 5, 'Completed habit occurrence'),
  ('milestone_completed', 100, 'Goal milestone completed'),
  ('daily_challenge', 25, 'Daily challenge completed'),
  ('weekly_challenge', 100, 'Weekly challenge completed');

alter table public.xp_rules enable row level security;
create policy xp_rules_select on public.xp_rules for select to authenticated using (true);
revoke all on table public.xp_rules from anon, authenticated;
grant select on table public.xp_rules to authenticated;

-- ---------------------------------------------------------------------------
-- Immutable ledger
-- ---------------------------------------------------------------------------
create table public.xp_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  event_type text not null references public.xp_rules (event_type),
  event_key text not null check (char_length(event_key) between 1 and 200),
  amount integer not null check (amount >= 0), -- no negative XP, ever (PRD RPG-6)
  source_table text,
  source_id uuid,
  created_at timestamptz not null default now(),
  unique (user_id, event_key) -- one award per event, whatever is retried
);

create index xp_transactions_user_created_idx on public.xp_transactions (user_id, created_at desc);

-- Append-only: no role may UPDATE a ledger row. API users also cannot DELETE (RLS + grants);
-- rows are removed only by the FK cascade when the whole account is deleted.
create or replace function private.forbid_ledger_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'xp_transactions is append-only' using errcode = 'insufficient_privilege';
end;
$$;

create trigger xp_transactions_no_update before update on public.xp_transactions
  for each row execute function private.forbid_ledger_update();

create table public.user_progression (
  user_id uuid primary key references auth.users (id) on delete cascade,
  total_xp bigint not null default 0 check (total_xp >= 0),
  updated_at timestamptz not null default now()
);

alter table public.xp_transactions enable row level security;
alter table public.user_progression enable row level security;

create policy xp_transactions_select on public.xp_transactions for select to authenticated
  using ((select auth.uid()) = user_id);
create policy xp_transactions_insert on public.xp_transactions for insert to authenticated
  with check (false);
create policy xp_transactions_update on public.xp_transactions for update to authenticated
  using (false) with check (false);
create policy xp_transactions_delete on public.xp_transactions for delete to authenticated
  using (false);

create policy user_progression_select on public.user_progression for select to authenticated
  using ((select auth.uid()) = user_id);
create policy user_progression_insert on public.user_progression for insert to authenticated
  with check (false);
create policy user_progression_update on public.user_progression for update to authenticated
  using (false) with check (false);
create policy user_progression_delete on public.user_progression for delete to authenticated
  using (false);

revoke all on table public.xp_transactions, public.user_progression from anon, authenticated;
grant select on table public.xp_transactions, public.user_progression to authenticated;

-- Awards XP once per (user, event_key). Returns the XP actually awarded (0 if already awarded).
create or replace function private.award_xp(
  p_user uuid,
  p_event_type text,
  p_event_key text,
  p_source_table text default null,
  p_source_id uuid default null,
  p_units integer default 1
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rate integer;
  v_amount integer;
  v_inserted integer;
begin
  if p_units < 0 then
    raise exception 'Units must be non-negative' using errcode = 'check_violation';
  end if;
  select xp_amount into v_rate from public.xp_rules where event_type = p_event_type;
  if v_rate is null then
    raise exception 'Unknown XP event type %', p_event_type using errcode = 'check_violation';
  end if;
  v_amount := v_rate * p_units;

  insert into public.xp_transactions (user_id, event_type, event_key, amount, source_table, source_id)
  values (p_user, p_event_type, p_event_key, v_amount, p_source_table, p_source_id)
  on conflict (user_id, event_key) do nothing;
  get diagnostics v_inserted = row_count;

  if v_inserted = 0 then
    return 0;
  end if;

  insert into public.user_progression (user_id, total_xp) values (p_user, v_amount)
  on conflict (user_id) do update
    set total_xp = public.user_progression.total_xp + excluded.total_xp, updated_at = now();
  return v_amount;
end;
$$;

-- ---------------------------------------------------------------------------
-- Rate limiting for sensitive operations
-- ---------------------------------------------------------------------------
create table private.rate_limits (
  user_id uuid not null references auth.users (id) on delete cascade,
  action text not null,
  window_start timestamptz not null,
  count integer not null default 0,
  primary key (user_id, action, window_start)
);

create or replace function private.check_rate_limit(p_action text, p_max integer, p_window interval)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_window timestamptz := pg_catalog.date_bin(p_window, now(), timestamptz '2000-01-01');
  v_count integer;
begin
  insert into private.rate_limits (user_id, action, window_start, count)
  values (auth.uid(), p_action, v_window, 1)
  on conflict (user_id, action, window_start) do update set count = private.rate_limits.count + 1
  returning count into v_count;
  if v_count > p_max then
    raise exception 'Too many requests, please try again later' using errcode = 'P0429';
  end if;
  delete from private.rate_limits where window_start < now() - interval '2 days';
end;
$$;

-- ---------------------------------------------------------------------------
-- Task completion
-- ---------------------------------------------------------------------------
-- XP rule (PRD TASK-5): a completed *planned* task earns task_completed XP once.
-- "Planned" = a top-level task that was scheduled (planned/due date) or moved out of the inbox.
-- Subtasks and cancelled tasks earn nothing. Recurring occurrences each earn once.
create or replace function public.complete_task(p_task_id uuid, p_occurrence_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_task public.tasks%rowtype;
  v_occ public.task_occurrences%rowtype;
  v_xp integer := 0;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = 'insufficient_privilege';
  end if;
  perform private.enter_rpc();

  select * into v_task from public.tasks where id = p_task_id and user_id = v_uid for update;
  if not found then
    raise exception 'Task not found' using errcode = 'no_data_found';
  end if;

  if p_occurrence_id is not null then
    select * into v_occ from public.task_occurrences
      where id = p_occurrence_id and task_id = p_task_id and user_id = v_uid for update;
    if not found then
      raise exception 'Occurrence not found' using errcode = 'no_data_found';
    end if;
    if v_occ.status <> 'completed' then
      update public.task_occurrences set status = 'completed', completed_at = now()
        where id = v_occ.id;
    end if;
    v_xp := private.award_xp(v_uid, 'task_completed', 'task_occurrence:' || v_occ.id,
                             'task_occurrences', v_occ.id);
    perform private.exit_rpc();
    return jsonb_build_object('task_id', p_task_id, 'occurrence_id', v_occ.id, 'xp_awarded', v_xp);
  end if;

  if exists (select 1 from public.task_schedules where task_id = p_task_id) then
    raise exception 'Recurring tasks are completed per occurrence' using errcode = 'check_violation';
  end if;
  if v_task.status in ('cancelled', 'archived') then
    raise exception 'Cannot complete a % task', v_task.status using errcode = 'check_violation';
  end if;

  if v_task.status <> 'completed' then
    update public.tasks set status = 'completed', completed_at = now() where id = p_task_id;
  end if;

  if v_task.parent_task_id is null
     and (v_task.status <> 'inbox' or v_task.planned_date is not null or v_task.due_date is not null) then
    v_xp := private.award_xp(v_uid, 'task_completed', 'task:' || p_task_id, 'tasks', p_task_id);
  end if;

  perform private.exit_rpc();
  return jsonb_build_object('task_id', p_task_id, 'occurrence_id', null, 'xp_awarded', v_xp);
end;
$$;

-- Reopening never removes XP (ledger is immutable) and completing again never re-awards it.
create or replace function public.reopen_task(p_task_id uuid, p_occurrence_id uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_task public.tasks%rowtype;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = 'insufficient_privilege';
  end if;
  perform private.enter_rpc();

  select * into v_task from public.tasks where id = p_task_id and user_id = v_uid for update;
  if not found then
    raise exception 'Task not found' using errcode = 'no_data_found';
  end if;

  if p_occurrence_id is not null then
    update public.task_occurrences set status = 'pending', completed_at = null
      where id = p_occurrence_id and task_id = p_task_id and user_id = v_uid;
    if not found then
      raise exception 'Occurrence not found' using errcode = 'no_data_found';
    end if;
    perform private.exit_rpc();
    return;
  end if;

  if v_task.status = 'completed' then
    update public.tasks
      set status = case when planned_date is not null then 'planned' else 'inbox' end,
          completed_at = null
      where id = p_task_id;
  end if;
  perform private.exit_rpc();
end;
$$;

-- Skip a recurring occurrence (no XP, kept as history).
create or replace function public.skip_occurrence(p_occurrence_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = 'insufficient_privilege';
  end if;
  update public.task_occurrences set status = 'skipped', completed_at = null
    where id = p_occurrence_id and user_id = auth.uid() and status <> 'completed';
  if not found then
    raise exception 'Occurrence not found or already completed' using errcode = 'no_data_found';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Milestones
-- ---------------------------------------------------------------------------
create or replace function public.complete_milestone(p_milestone_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_ms public.goal_milestones%rowtype;
  v_xp integer;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = 'insufficient_privilege';
  end if;
  perform private.enter_rpc();

  select * into v_ms from public.goal_milestones
    where id = p_milestone_id and user_id = v_uid for update;
  if not found then
    raise exception 'Milestone not found' using errcode = 'no_data_found';
  end if;
  if v_ms.completed_at is null then
    update public.goal_milestones set completed_at = now() where id = v_ms.id;
  end if;
  v_xp := private.award_xp(v_uid, 'milestone_completed', 'milestone:' || v_ms.id,
                           'goal_milestones', v_ms.id);
  perform private.exit_rpc();
  return jsonb_build_object('milestone_id', v_ms.id, 'xp_awarded', v_xp);
end;
$$;

create or replace function public.reopen_milestone(p_milestone_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = 'insufficient_privilege';
  end if;
  perform private.enter_rpc();
  update public.goal_milestones set completed_at = null
    where id = p_milestone_id and user_id = auth.uid();
  if not found then
    raise exception 'Milestone not found' using errcode = 'no_data_found';
  end if;
  perform private.exit_rpc();
end;
$$;

-- ---------------------------------------------------------------------------
-- Recurring task occurrence generation
-- ---------------------------------------------------------------------------
-- Does p_date match the schedule rule? Monthly rules on day 29–31 fall on the month's last
-- day in shorter months.
create or replace function private.schedule_matches(
  p_rule text, p_weekdays smallint[], p_month_day smallint, p_date date)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case p_rule
    when 'daily' then true
    when 'weekly' then extract(dow from p_date)::smallint = any (p_weekdays)
    when 'monthly' then extract(day from p_date)::int = least(
      p_month_day::int,
      extract(day from (date_trunc('month', p_date) + interval '1 month - 1 day'))::int)
    else false
  end;
$$;

-- Creates missing occurrences for the caller's schedules up to p_until (capped at 62 days
-- ahead). Idempotent: existing occurrences are never duplicated or overwritten.
create or replace function public.generate_occurrences(p_until date default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_today date;
  v_until date;
  v_created integer := 0;
  v_rows integer;
  s record;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = 'insufficient_privilege';
  end if;
  perform private.enter_rpc();

  select (now() at time zone p.timezone)::date into v_today from public.profiles p where p.id = v_uid;
  v_until := least(coalesce(p_until, v_today + 14), v_today + 62);

  for s in
    select ts.* from public.task_schedules ts
    join public.tasks t on t.id = ts.task_id
    where ts.user_id = v_uid and t.status not in ('cancelled', 'archived')
    for update of ts
  loop
    insert into public.task_occurrences (user_id, schedule_id, task_id, occurrence_date)
    select v_uid, s.id, s.task_id, d::date
    from generate_series(
           greatest(s.start_date, coalesce(s.last_generated_on + 1, s.start_date)),
           least(v_until, coalesce(s.end_date, v_until)),
           interval '1 day') as d
    where private.schedule_matches(s.rule, s.weekdays, s.month_day, d::date)
    on conflict (schedule_id, occurrence_date) do nothing;
    get diagnostics v_rows = row_count;
    v_created := v_created + v_rows;

    update public.task_schedules
      set last_generated_on = greatest(coalesce(last_generated_on, v_until), v_until)
      where id = s.id;
  end loop;

  perform private.exit_rpc();
  return v_created;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants: only the API functions are callable, and only by signed-in users.
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function
  public.complete_task(uuid, uuid), public.reopen_task(uuid, uuid), public.skip_occurrence(uuid),
  public.complete_milestone(uuid), public.reopen_milestone(uuid), public.generate_occurrences(date)
  from public, anon;
grant execute on function
  public.complete_task(uuid, uuid), public.reopen_task(uuid, uuid), public.skip_occurrence(uuid),
  public.complete_milestone(uuid), public.reopen_milestone(uuid), public.generate_occurrences(date)
  to authenticated;
