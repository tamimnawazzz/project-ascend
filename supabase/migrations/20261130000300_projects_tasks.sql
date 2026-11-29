-- Phase 1 · Projects, tasks, subtasks, recurring schedules and occurrences
--
-- Delete behaviour (PRD D-6 approved: projects may exist without a goal):
--   goal deleted    -> its projects and tasks are kept, goal link cleared
--   project deleted -> its tasks are kept and move to the inbox (project link cleared)
--   task deleted    -> its subtasks, schedule and occurrences are deleted

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid references public.goals (id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  description text check (description is null or char_length(description) <= 5000),
  status text not null default 'active'
    check (status in ('planned', 'active', 'on_hold', 'completed', 'archived')),
  deadline date,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index projects_user_status_idx on public.projects (user_id, status);
create index projects_goal_idx on public.projects (goal_id);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid references public.projects (id) on delete set null,
  -- Derived from the project when there is one; may be set directly for goal-only tasks.
  goal_id uuid references public.goals (id) on delete set null,
  parent_task_id uuid references public.tasks (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 300),
  notes text check (notes is null or char_length(notes) <= 10000),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'critical')),
  status text not null default 'inbox'
    check (status in ('inbox', 'planned', 'in_progress', 'completed', 'cancelled', 'archived')),
  start_date date,
  due_date date,
  planned_date date, -- the day the user plans to work on it (daily/weekly planning)
  estimated_minutes integer check (estimated_minutes is null or estimated_minutes between 1 and 1440),
  category text check (category is null or char_length(category) between 1 and 60),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  sort_order integer not null default 0,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tasks_dates check (due_date is null or start_date is null or due_date >= start_date),
  constraint tasks_not_own_parent check (parent_task_id is null or parent_task_id <> id)
);

create index tasks_user_status_idx on public.tasks (user_id, status);
create index tasks_user_planned_idx on public.tasks (user_id, planned_date) where planned_date is not null;
create index tasks_user_due_idx on public.tasks (user_id, due_date) where due_date is not null;
create index tasks_project_idx on public.tasks (project_id);
create index tasks_goal_idx on public.tasks (goal_id);
create index tasks_parent_idx on public.tasks (parent_task_id);
create index tasks_tags_idx on public.tasks using gin (tags);

create table public.task_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task_id uuid not null unique references public.tasks (id) on delete cascade,
  rule text not null check (rule in ('daily', 'weekly', 'monthly')),
  weekdays smallint[] not null default '{}', -- 0 = Sunday … 6 = Saturday (weekly rule)
  month_day smallint check (month_day is null or month_day between 1 and 31),
  start_date date not null,
  end_date date,
  last_generated_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint task_schedules_dates check (end_date is null or end_date >= start_date),
  constraint task_schedules_weekdays check (weekdays <@ '{0,1,2,3,4,5,6}'::smallint[]),
  constraint task_schedules_rule_fields check (
    (rule = 'daily')
    or (rule = 'weekly' and cardinality(weekdays) between 1 and 7)
    or (rule = 'monthly' and month_day is not null)
  )
);

create index task_schedules_user_idx on public.task_schedules (user_id);

-- Each occurrence is its own record, so completing one never rewrites history (PRD TASK-3).
create table public.task_occurrences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  schedule_id uuid not null references public.task_schedules (id) on delete cascade,
  task_id uuid not null references public.tasks (id) on delete cascade,
  occurrence_date date not null,
  status text not null default 'pending' check (status in ('pending', 'completed', 'skipped')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (schedule_id, occurrence_date),
  constraint task_occurrences_completed check ((status = 'completed') = (completed_at is not null))
);

create index task_occurrences_user_date_idx on public.task_occurrences (user_id, occurrence_date);
create index task_occurrences_task_idx on public.task_occurrences (task_id);

-- ---------------------------------------------------------------------------
-- Triggers: ownership, derived context, RPC-only completion
-- ---------------------------------------------------------------------------
create or replace function private.projects_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.user_id <> old.user_id then
    raise exception 'Owner cannot change' using errcode = 'check_violation';
  end if;
  if tg_op = 'INSERT' or new.goal_id is distinct from old.goal_id then
    perform private.assert_owned('public.goals', new.goal_id, new.user_id);
  end if;
  if new.status = 'completed' and (tg_op = 'INSERT' or old.status <> 'completed') then
    new.completed_at := now();
  elsif new.status <> 'completed' then
    new.completed_at := null;
  end if;
  return new;
end;
$$;

-- When a project moves to another goal, its tasks follow.
create or replace function private.projects_after_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.goal_id is distinct from old.goal_id then
    update public.tasks set goal_id = new.goal_id where project_id = new.id;
  end if;
  return null;
end;
$$;

create trigger projects_before_write before insert or update on public.projects
  for each row execute function private.projects_before_write();
create trigger projects_after_update after update of goal_id on public.projects
  for each row execute function private.projects_after_update();
create trigger projects_updated_at before update on public.projects
  for each row execute function private.set_updated_at();

create or replace function private.tasks_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parent public.tasks%rowtype;
  v_project_goal uuid;
begin
  if tg_op = 'UPDATE' and new.user_id <> old.user_id then
    raise exception 'Owner cannot change' using errcode = 'check_violation';
  end if;
  -- Account deletion cascades through here (ON DELETE SET NULL updates); nothing to validate.
  if tg_op = 'UPDATE' and not exists (select 1 from auth.users where id = new.user_id) then
    return new;
  end if;

  -- Subtasks: one level deep, same owner, inherit the parent's context.
  if new.parent_task_id is not null then
    select * into v_parent from public.tasks where id = new.parent_task_id;
    if not found or v_parent.user_id <> new.user_id then
      raise exception 'Parent task not found' using errcode = 'foreign_key_violation';
    end if;
    if v_parent.parent_task_id is not null then
      raise exception 'Subtasks cannot have subtasks' using errcode = 'check_violation';
    end if;
    if tg_op = 'UPDATE' and exists (select 1 from public.tasks where parent_task_id = new.id) then
      raise exception 'A task with subtasks cannot become a subtask' using errcode = 'check_violation';
    end if;
    -- Inherited values come from the user's own parent row, so they are trusted. They are
    -- re-read so that a project/goal deleted in the same statement (ON DELETE SET NULL
    -- cascades run in no fixed order) is dropped instead of re-attached.
    new.project_id := (select p.id from public.projects p where p.id = v_parent.project_id);
    new.goal_id := (select g.id from public.goals g where g.id = v_parent.goal_id);
  elsif new.project_id is not null then
    perform private.assert_owned('public.projects', new.project_id, new.user_id);
  elsif new.goal_id is not null and (tg_op = 'INSERT' or new.goal_id is distinct from old.goal_id) then
    perform private.assert_owned('public.goals', new.goal_id, new.user_id);
  end if;

  -- Project context: the goal is always derived from the project (and only if it still exists).
  if new.project_id is not null then
    select g.id into v_project_goal
      from public.projects p join public.goals g on g.id = p.goal_id
      where p.id = new.project_id;
    new.goal_id := v_project_goal;
  end if;

  -- Completion state changes only through complete_task()/reopen_task().
  if not private.in_rpc() then
    if tg_op = 'INSERT' and (new.status = 'completed' or new.completed_at is not null) then
      raise exception 'Use complete_task() to complete tasks' using errcode = 'insufficient_privilege';
    end if;
    if tg_op = 'UPDATE' and (
         (new.status = 'completed') <> (old.status = 'completed')
         or new.completed_at is distinct from old.completed_at) then
      raise exception 'Use complete_task() / reopen_task() to change completion'
        using errcode = 'insufficient_privilege';
    end if;
  end if;
  return new;
end;
$$;

-- Keep subtasks' inherited context in sync when the parent moves.
create or replace function private.tasks_after_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.project_id is distinct from old.project_id or new.goal_id is distinct from old.goal_id then
    update public.tasks
      set project_id = new.project_id, goal_id = new.goal_id
      where parent_task_id = new.id;
  end if;
  return null;
end;
$$;

create trigger tasks_before_write before insert or update on public.tasks
  for each row execute function private.tasks_before_write();
create trigger tasks_after_update after update of project_id, goal_id on public.tasks
  for each row execute function private.tasks_after_update();
create trigger tasks_updated_at before update on public.tasks
  for each row execute function private.set_updated_at();

create or replace function private.task_schedules_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date;
begin
  if tg_op = 'UPDATE' and new.user_id <> old.user_id then
    raise exception 'Owner cannot change' using errcode = 'check_violation';
  end if;
  if tg_op = 'INSERT' or new.task_id <> old.task_id then
    perform private.assert_owned('public.tasks', new.task_id, new.user_id);
    if exists (select 1 from public.tasks where id = new.task_id and parent_task_id is not null) then
      raise exception 'Subtasks cannot recur' using errcode = 'check_violation';
    end if;
  end if;
  if not private.in_rpc() and tg_op = 'UPDATE'
     and new.last_generated_on is distinct from old.last_generated_on then
    raise exception 'last_generated_on is managed by the server' using errcode = 'insufficient_privilege';
  end if;
  if tg_op = 'INSERT' then
    new.last_generated_on := null;
  end if;

  -- Rule changed: drop future *pending* occurrences so they regenerate under the new rule.
  -- Past and completed occurrences are history and are never touched.
  if tg_op = 'UPDATE' and (new.rule, new.weekdays, new.month_day, new.start_date, new.end_date)
       is distinct from (old.rule, old.weekdays, old.month_day, old.start_date, old.end_date) then
    select (now() at time zone p.timezone)::date into v_today
      from public.profiles p where p.id = new.user_id;
    delete from public.task_occurrences
      where schedule_id = new.id and status = 'pending' and occurrence_date >= v_today;
    new.last_generated_on := v_today - 1;
  end if;
  return new;
end;
$$;

create trigger task_schedules_before_write before insert or update on public.task_schedules
  for each row execute function private.task_schedules_before_write();
create trigger task_schedules_updated_at before update on public.task_schedules
  for each row execute function private.set_updated_at();

create trigger task_occurrences_updated_at before update on public.task_occurrences
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.projects enable row level security;
alter table public.tasks enable row level security;
alter table public.task_schedules enable row level security;
alter table public.task_occurrences enable row level security;

create policy projects_select on public.projects for select to authenticated
  using ((select auth.uid()) = user_id);
create policy projects_insert on public.projects for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy projects_update on public.projects for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy projects_delete on public.projects for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy tasks_select on public.tasks for select to authenticated
  using ((select auth.uid()) = user_id);
create policy tasks_insert on public.tasks for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy tasks_update on public.tasks for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy tasks_delete on public.tasks for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy task_schedules_select on public.task_schedules for select to authenticated
  using ((select auth.uid()) = user_id);
create policy task_schedules_insert on public.task_schedules for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy task_schedules_update on public.task_schedules for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy task_schedules_delete on public.task_schedules for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Occurrences are generated and completed by RPCs; users may read them and delete
-- (e.g. remove a mistaken occurrence), but not create or edit them directly.
create policy task_occurrences_select on public.task_occurrences for select to authenticated
  using ((select auth.uid()) = user_id);
create policy task_occurrences_insert on public.task_occurrences for insert to authenticated
  with check (false);
create policy task_occurrences_update on public.task_occurrences for update to authenticated
  using (false) with check (false);
create policy task_occurrences_delete on public.task_occurrences for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on table public.projects, public.tasks, public.task_schedules, public.task_occurrences
  from anon, authenticated;
grant select, insert, update, delete on table public.projects, public.tasks, public.task_schedules
  to authenticated;
grant select, delete on table public.task_occurrences to authenticated;

revoke execute on all functions in schema private from public, anon, authenticated;
