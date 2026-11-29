-- Phase 1 · Goals, milestones, focus targets

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  description text check (description is null or char_length(description) <= 5000),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'critical')),
  status text not null default 'not_started'
    check (status in ('not_started', 'active', 'completed', 'archived')),
  category text check (category is null or char_length(category) between 1 and 60),
  start_date date,
  deadline date,
  -- Achievement progress is independent of time spent (PRD GOAL-1).
  progress_mode text not null default 'manual' check (progress_mode in ('manual', 'milestones')),
  progress smallint not null default 0 check (progress between 0 and 100),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint goals_dates check (deadline is null or start_date is null or deadline >= start_date)
);

create index goals_user_status_idx on public.goals (user_id, status);

create table public.goal_milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid not null references public.goals (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  due_date date,
  completed_at timestamptz,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index goal_milestones_goal_idx on public.goal_milestones (goal_id, sort_order);
create index goal_milestones_user_idx on public.goal_milestones (user_id);

create table public.goal_targets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid not null references public.goals (id) on delete cascade,
  period text not null check (period in ('week', 'month', 'total')),
  target_minutes integer not null check (target_minutes between 1 and 1000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (goal_id, period)
);

create index goal_targets_user_idx on public.goal_targets (user_id);

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
create or replace function private.goals_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.user_id <> old.user_id then
    raise exception 'Owner cannot change' using errcode = 'check_violation';
  end if;
  -- Keep completed_at consistent with status.
  if new.status = 'completed' and (tg_op = 'INSERT' or old.status <> 'completed') then
    new.completed_at := now();
  elsif new.status <> 'completed' then
    new.completed_at := null;
  end if;
  return new;
end;
$$;

create trigger goals_before_write before insert or update on public.goals
  for each row execute function private.goals_before_write();
create trigger goals_updated_at before update on public.goals
  for each row execute function private.set_updated_at();

-- Child rows must point at a goal owned by the same user; completion only through RPC.
create or replace function private.goal_child_before_write()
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
  if tg_table_name = 'goal_milestones' and not private.in_rpc() then
    if (tg_op = 'INSERT' and new.completed_at is not null)
       or (tg_op = 'UPDATE' and new.completed_at is distinct from old.completed_at) then
      raise exception 'Use complete_milestone() to change completion'
        using errcode = 'insufficient_privilege';
    end if;
  end if;
  return new;
end;
$$;

create trigger goal_milestones_before_write before insert or update on public.goal_milestones
  for each row execute function private.goal_child_before_write();
create trigger goal_milestones_updated_at before update on public.goal_milestones
  for each row execute function private.set_updated_at();
create trigger goal_targets_before_write before insert or update on public.goal_targets
  for each row execute function private.goal_child_before_write();
create trigger goal_targets_updated_at before update on public.goal_targets
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.goals enable row level security;
alter table public.goal_milestones enable row level security;
alter table public.goal_targets enable row level security;

create policy goals_select on public.goals for select to authenticated
  using ((select auth.uid()) = user_id);
create policy goals_insert on public.goals for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy goals_update on public.goals for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy goals_delete on public.goals for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy goal_milestones_select on public.goal_milestones for select to authenticated
  using ((select auth.uid()) = user_id);
create policy goal_milestones_insert on public.goal_milestones for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy goal_milestones_update on public.goal_milestones for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy goal_milestones_delete on public.goal_milestones for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy goal_targets_select on public.goal_targets for select to authenticated
  using ((select auth.uid()) = user_id);
create policy goal_targets_insert on public.goal_targets for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy goal_targets_update on public.goal_targets for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy goal_targets_delete on public.goal_targets for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on table public.goals, public.goal_milestones, public.goal_targets from anon, authenticated;
grant select, insert, update, delete
  on table public.goals, public.goal_milestones, public.goal_targets to authenticated;

revoke execute on all functions in schema private from public, anon, authenticated;
