-- Phase 4 · Levels, ranks, habits, daily quests, weekly challenges, achievements
--
-- * Level and rank are COMPUTED from total XP (never stored), so they cannot drift.
-- * XP to go from level L to L+1 = round(base × L^exponent); defaults 100 and 1.5 (PRD RPG-3),
--   stored in progression_config. Rank thresholds live in rank_tiers (PRD RPG-4).
-- * Challenges and achievements are evaluated by the database whenever a user's progression
--   row changes (trigger), and on demand by status_overview(). All awards go through
--   private.award_xp with unique event keys, so each is granted at most once.

-- ---------------------------------------------------------------------------
-- Configuration
-- ---------------------------------------------------------------------------
create table public.progression_config (
  id boolean primary key default true check (id), -- single row
  level_base numeric not null default 100 check (level_base > 0),
  level_exponent numeric not null default 1.5 check (level_exponent between 1 and 3),
  streak_min_seconds integer not null default 60 check (streak_min_seconds >= 1)
);
insert into public.progression_config default values;

create table public.rank_tiers (
  rank text primary key check (char_length(rank) between 1 and 3),
  min_xp bigint not null unique check (min_xp >= 0),
  title text not null,
  sort_order integer not null unique
);
insert into public.rank_tiers (rank, min_xp, title, sort_order) values
  ('E', 0, 'Initiate', 1),
  ('D', 1000, 'Apprentice', 2),
  ('C', 3000, 'Adept', 3),
  ('B', 7000, 'Expert', 4),
  ('A', 15000, 'Master', 5),
  ('S', 30000, 'Legend', 6);

alter table public.progression_config enable row level security;
alter table public.rank_tiers enable row level security;
create policy progression_config_select on public.progression_config for select to authenticated using (true);
create policy rank_tiers_select on public.rank_tiers for select to authenticated using (true);
revoke all on table public.progression_config, public.rank_tiers from anon, authenticated;
grant select on table public.progression_config, public.rank_tiers to authenticated;

-- Level info for an XP total: level, cumulative XP where it started, XP where the next begins.
create or replace function public.level_for_xp(p_xp bigint)
returns table (level integer, level_start_xp bigint, next_level_xp bigint)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_base numeric;
  v_exp numeric;
  v_level integer := 1;
  v_start bigint := 0;
  v_step bigint;
begin
  select level_base, level_exponent into v_base, v_exp from public.progression_config;
  v_base := coalesce(v_base, 100);
  v_exp := coalesce(v_exp, 1.5);
  loop
    v_step := round(v_base * power(v_level::numeric, v_exp));
    exit when v_start + v_step > greatest(p_xp, 0) or v_level >= 1000;
    v_start := v_start + v_step;
    v_level := v_level + 1;
  end loop;
  return query select v_level, v_start, v_start + round(v_base * power(v_level::numeric, v_exp))::bigint;
end;
$$;

create or replace function public.rank_for_xp(p_xp bigint)
returns text
language sql
stable
set search_path = ''
as $$
  select rank from public.rank_tiers where min_xp <= greatest(p_xp, 0) order by min_xp desc limit 1;
$$;

-- ---------------------------------------------------------------------------
-- Habits
-- ---------------------------------------------------------------------------
create table public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid references public.goals (id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text check (description is null or char_length(description) <= 1000),
  schedule text not null default 'daily' check (schedule in ('daily', 'weekdays')),
  weekdays smallint[] not null default '{}' check (weekdays <@ '{0,1,2,3,4,5,6}'::smallint[]),
  reminder_time time, -- used by reminders in Phase 5
  status text not null default 'active' check (status in ('active', 'archived')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint habits_weekdays_required check (schedule = 'daily' or cardinality(weekdays) between 1 and 7)
);
create index habits_user_status_idx on public.habits (user_id, status);

create table public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  habit_id uuid not null references public.habits (id) on delete cascade,
  log_date date not null,
  completed_at timestamptz not null default now(),
  unique (habit_id, log_date) -- one completion per scheduled occurrence (PRD HABIT-2)
);
create index habit_logs_user_date_idx on public.habit_logs (user_id, log_date);

create or replace function private.habits_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.user_id <> old.user_id then
    raise exception 'Owner cannot change' using errcode = 'check_violation';
  end if;
  if tg_op = 'UPDATE' and not exists (select 1 from auth.users where id = new.user_id) then
    return new; -- account deletion cascade
  end if;
  if tg_op = 'INSERT' or new.goal_id is distinct from old.goal_id then
    perform private.assert_owned('public.goals', new.goal_id, new.user_id);
  end if;
  if new.schedule = 'daily' then
    new.weekdays := '{}';
  end if;
  return new;
end;
$$;

create trigger habits_before_write before insert or update on public.habits
  for each row execute function private.habits_before_write();
create trigger habits_updated_at before update on public.habits
  for each row execute function private.set_updated_at();

alter table public.habits enable row level security;
alter table public.habit_logs enable row level security;

create policy habits_select on public.habits for select to authenticated using ((select auth.uid()) = user_id);
create policy habits_insert on public.habits for insert to authenticated with check ((select auth.uid()) = user_id);
create policy habits_update on public.habits for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy habits_delete on public.habits for delete to authenticated using ((select auth.uid()) = user_id);

create policy habit_logs_select on public.habit_logs for select to authenticated using ((select auth.uid()) = user_id);
create policy habit_logs_insert on public.habit_logs for insert to authenticated with check (false);
create policy habit_logs_update on public.habit_logs for update to authenticated using (false) with check (false);
create policy habit_logs_delete on public.habit_logs for delete to authenticated using (false);

revoke all on table public.habits, public.habit_logs from anon, authenticated;
grant select, insert, update, delete on table public.habits to authenticated;
grant select on table public.habit_logs to authenticated;

create or replace function private.habit_scheduled_on(p_schedule text, p_weekdays smallint[], p_day date)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_schedule = 'daily' or extract(dow from p_day)::smallint = any (p_weekdays);
$$;

create or replace function private.user_today(p_uid uuid)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select (now() at time zone coalesce((select timezone from public.profiles where id = p_uid), 'UTC'))::date;
$$;

-- Check in a habit for today (or yesterday, for late-night logging). Awards habit XP once.
create or replace function public.complete_habit(p_habit_id uuid, p_date date default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.focus_require_user();
  v_h public.habits%rowtype;
  v_today date := private.user_today(auth.uid());
  v_day date := coalesce(p_date, private.user_today(auth.uid()));
  v_log uuid;
  v_xp integer;
begin
  select * into v_h from public.habits where id = p_habit_id and user_id = v_uid for update;
  if not found then
    raise exception 'Habit not found' using errcode = 'no_data_found';
  end if;
  if v_h.status <> 'active' then
    raise exception 'Archived habits cannot be checked in' using errcode = 'check_violation';
  end if;
  if v_day > v_today then
    raise exception 'You can''t check in a habit for a future day' using errcode = 'check_violation';
  end if;
  if v_day < v_today - 1 then
    raise exception 'Habits can be checked in for today or yesterday only' using errcode = 'check_violation';
  end if;
  if not private.habit_scheduled_on(v_h.schedule, v_h.weekdays, v_day) then
    raise exception 'This habit isn''t scheduled on that day' using errcode = 'check_violation';
  end if;

  insert into public.habit_logs (user_id, habit_id, log_date) values (v_uid, v_h.id, v_day)
  on conflict (habit_id, log_date) do nothing
  returning id into v_log;
  if v_log is null then
    select id into v_log from public.habit_logs where habit_id = v_h.id and log_date = v_day;
  end if;

  v_xp := private.award_xp(v_uid, 'habit_completed', 'habit:' || v_h.id || ':' || v_day, 'habit_logs', v_log);
  return jsonb_build_object('habit_id', v_h.id, 'log_date', v_day, 'xp_awarded', v_xp);
end;
$$;

-- Undo a check-in (XP already earned is not removed and is not granted again on re-check).
create or replace function public.uncomplete_habit(p_habit_id uuid, p_date date default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.focus_require_user();
  v_day date := coalesce(p_date, private.user_today(auth.uid()));
begin
  if not exists (select 1 from public.habits where id = p_habit_id and user_id = v_uid) then
    raise exception 'Habit not found' using errcode = 'no_data_found';
  end if;
  if v_day < private.user_today(v_uid) - 1 then
    raise exception 'Only today''s or yesterday''s check-ins can be undone' using errcode = 'check_violation';
  end if;
  delete from public.habit_logs where habit_id = p_habit_id and user_id = v_uid and log_date = v_day;
end;
$$;

-- ---------------------------------------------------------------------------
-- Challenges (daily quests and weekly challenges)
-- ---------------------------------------------------------------------------
create table public.daily_challenges (
  code text primary key check (code ~ '^[a-z0-9_]{1,40}$'),
  period text not null check (period in ('daily', 'weekly')),
  title text not null,
  description text not null,
  metric text not null check (metric in ('focus_minutes', 'tasks_completed', 'habits_all', 'focus_days_30')),
  target integer not null check (target >= 1),
  sort_order integer not null default 0,
  active boolean not null default true
);
comment on table public.daily_challenges is 'Catalogue of daily quests and weekly challenges (name kept from the master prompt).';

insert into public.daily_challenges (code, period, title, description, metric, target, sort_order) values
  ('daily_focus_60', 'daily', 'Deep hour', 'Focus for 60 minutes today', 'focus_minutes', 60, 1),
  ('daily_tasks_3', 'daily', 'Getting things done', 'Complete 3 tasks today', 'tasks_completed', 3, 2),
  ('daily_habits_all', 'daily', 'Keep the chain', 'Check in every habit scheduled today', 'habits_all', 1, 3),
  ('weekly_focus_600', 'weekly', 'Ten-hour week', 'Focus for 10 hours this week', 'focus_minutes', 600, 1),
  ('weekly_tasks_15', 'weekly', 'Productive week', 'Complete 15 tasks this week', 'tasks_completed', 15, 2),
  ('weekly_days_5', 'weekly', 'Consistency', 'Focus at least 30 minutes on 5 days this week', 'focus_days_30', 5, 3);

create table public.user_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  challenge_code text not null references public.daily_challenges (code),
  period_start date not null,
  progress integer not null default 0 check (progress >= 0),
  target integer not null check (target >= 0),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (user_id, challenge_code, period_start)
);
create index user_challenges_user_period_idx on public.user_challenges (user_id, period_start desc);

-- ---------------------------------------------------------------------------
-- Achievements
-- ---------------------------------------------------------------------------
create table public.achievements (
  code text primary key check (code ~ '^[a-z0-9_]{1,40}$'),
  title text not null,
  description text not null,
  icon text not null, -- lucide icon name used by the UI
  metric text not null check (metric in (
    'sessions', 'focus_hours', 'longest_streak', 'tasks_completed', 'milestones', 'habit_checkins', 'level')),
  threshold integer not null check (threshold >= 1),
  sort_order integer not null default 0
);
insert into public.achievements (code, title, description, icon, metric, threshold, sort_order) values
  ('first_focus', 'First step', 'Finish your first focus session', 'footprints', 'sessions', 1, 1),
  ('focus_1h', 'Warmed up', '1 hour of total focus', 'flame', 'focus_hours', 1, 2),
  ('focus_10h', 'In the zone', '10 hours of total focus', 'zap', 'focus_hours', 10, 3),
  ('focus_50h', 'Deep worker', '50 hours of total focus', 'brain', 'focus_hours', 50, 4),
  ('focus_100h', 'Centurion', '100 hours of total focus', 'shield', 'focus_hours', 100, 5),
  ('focus_500h', 'Grandmaster', '500 hours of total focus', 'crown', 'focus_hours', 500, 6),
  ('sessions_100', 'Hundred sessions', 'Finish 100 focus sessions', 'timer', 'sessions', 100, 7),
  ('streak_3', 'On a roll', 'Focus 3 days in a row', 'calendar-check', 'longest_streak', 3, 8),
  ('streak_7', 'Full week', 'Focus 7 days in a row', 'calendar-range', 'longest_streak', 7, 9),
  ('streak_30', 'Unbreakable', 'Focus 30 days in a row', 'gem', 'longest_streak', 30, 10),
  ('tasks_1', 'Done is better', 'Complete your first task', 'check', 'tasks_completed', 1, 11),
  ('tasks_50', 'Finisher', 'Complete 50 tasks', 'list-checks', 'tasks_completed', 50, 12),
  ('tasks_250', 'Machine', 'Complete 250 tasks', 'rocket', 'tasks_completed', 250, 13),
  ('milestone_1', 'Milestone', 'Reach your first goal milestone', 'flag', 'milestones', 1, 14),
  ('habits_1', 'New habit', 'Check in a habit for the first time', 'sprout', 'habit_checkins', 1, 15),
  ('habits_100', 'Second nature', '100 habit check-ins', 'trees', 'habit_checkins', 100, 16),
  ('level_5', 'Rising', 'Reach level 5', 'trending-up', 'level', 5, 17),
  ('level_10', 'Ascended', 'Reach level 10', 'mountain', 'level', 10, 18);

create table public.user_achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  achievement_code text not null references public.achievements (code),
  unlocked_at timestamptz not null default now(),
  unique (user_id, achievement_code)
);

alter table public.daily_challenges enable row level security;
alter table public.user_challenges enable row level security;
alter table public.achievements enable row level security;
alter table public.user_achievements enable row level security;

create policy daily_challenges_select on public.daily_challenges for select to authenticated using (true);
create policy achievements_select on public.achievements for select to authenticated using (true);

create policy user_challenges_select on public.user_challenges for select to authenticated
  using ((select auth.uid()) = user_id);
create policy user_challenges_insert on public.user_challenges for insert to authenticated with check (false);
create policy user_challenges_update on public.user_challenges for update to authenticated using (false) with check (false);
create policy user_challenges_delete on public.user_challenges for delete to authenticated using (false);

create policy user_achievements_select on public.user_achievements for select to authenticated
  using ((select auth.uid()) = user_id);
create policy user_achievements_insert on public.user_achievements for insert to authenticated with check (false);
create policy user_achievements_update on public.user_achievements for update to authenticated using (false) with check (false);
create policy user_achievements_delete on public.user_achievements for delete to authenticated using (false);

revoke all on table public.daily_challenges, public.user_challenges, public.achievements, public.user_achievements
  from anon, authenticated;
grant select on table public.daily_challenges, public.user_challenges, public.achievements, public.user_achievements
  to authenticated;

-- ---------------------------------------------------------------------------
-- Evaluation
-- ---------------------------------------------------------------------------
-- Longest streak of days with >= streak_min_seconds focus (whole history, capped at 10 years).
create or replace function private.longest_focus_streak(p_uid uuid)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := private.user_today(p_uid);
  v_first date;
  v_min integer;
  v_len integer;
begin
  select coalesce(streak_min_seconds, 60) into v_min from public.progression_config;
  select (min(g.started_at) at time zone coalesce((select timezone from public.profiles where id = p_uid), 'UTC'))::date
    into v_first
    from public.focus_segments g where g.user_id = p_uid and g.ended_at is not null;
  if v_first is null then
    return 0;
  end if;
  with daily as (
    select day, sum(seconds) as s from private.focus_slices(p_uid, greatest(v_first, v_today - 3650), v_today) group by day
  ),
  active as (select day from daily where s >= v_min),
  islands as (select day - (row_number() over (order by day))::int as grp from active)
  select coalesce(max(c), 0) into v_len from (select count(*)::int as c from islands group by grp) x;
  return v_len;
end;
$$;

create or replace function private.evaluate_progress(p_uid uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tz text;
  v_today date;
  v_ws smallint;
  v_week date;
  v_day_start timestamptz;
  v_day_end timestamptz;
  v_week_start timestamptz;
  v_week_end timestamptz;
  c record;
  v_period date;
  v_progress integer;
  v_target integer;
  v_done timestamptz;
  v_total_xp bigint;
  a record;
  v_value numeric;
begin
  if p_uid is null or not exists (select 1 from auth.users where id = p_uid) then
    return;
  end if;
  select coalesce(timezone, 'UTC'), coalesce(week_start, 1) into v_tz, v_ws from public.profiles where id = p_uid;
  v_tz := coalesce(v_tz, 'UTC');
  v_today := (now() at time zone v_tz)::date;
  v_week := private.week_start_of(v_today, coalesce(v_ws, 1));
  v_day_start := v_today::timestamp at time zone v_tz;
  v_day_end := (v_today + 1)::timestamp at time zone v_tz;
  v_week_start := v_week::timestamp at time zone v_tz;
  v_week_end := (v_week + 7)::timestamp at time zone v_tz;

  -- Challenges for the current day and week
  for c in select * from public.daily_challenges where active order by period, sort_order loop
    v_period := case c.period when 'daily' then v_today else v_week end;
    v_target := c.target;
    if c.metric = 'focus_minutes' then
      select coalesce(sum(seconds), 0)::integer / 60 into v_progress
        from private.focus_slices(p_uid, v_period, case c.period when 'daily' then v_today else v_week + 6 end);
    elsif c.metric = 'focus_days_30' then
      select count(*)::integer into v_progress from (
        select day from private.focus_slices(p_uid, v_period, v_week + 6) group by day having sum(seconds) >= 1800) d;
    elsif c.metric = 'tasks_completed' then
      select (select count(*) from public.tasks t
                where t.user_id = p_uid and t.parent_task_id is null and t.status = 'completed'
                  and t.completed_at >= case c.period when 'daily' then v_day_start else v_week_start end
                  and t.completed_at < case c.period when 'daily' then v_day_end else v_week_end end)
           + (select count(*) from public.task_occurrences o
                where o.user_id = p_uid and o.status = 'completed'
                  and o.completed_at >= case c.period when 'daily' then v_day_start else v_week_start end
                  and o.completed_at < case c.period when 'daily' then v_day_end else v_week_end end)
        into v_progress;
    elsif c.metric = 'habits_all' then
      select count(*)::integer into v_target from public.habits h
        where h.user_id = p_uid and h.status = 'active'
          and private.habit_scheduled_on(h.schedule, h.weekdays, v_today);
      select count(*)::integer into v_progress from public.habit_logs l
        join public.habits h on h.id = l.habit_id
        where l.user_id = p_uid and l.log_date = v_today and h.status = 'active';
    end if;

    insert into public.user_challenges (user_id, challenge_code, period_start, progress, target)
    values (p_uid, c.code, v_period, least(v_progress, 1000000), v_target)
    on conflict (user_id, challenge_code, period_start) do update
      set progress = excluded.progress, target = excluded.target, updated_at = now()
    returning completed_at into v_done;

    if v_done is null and v_target > 0 and v_progress >= v_target then
      update public.user_challenges set completed_at = now()
        where user_id = p_uid and challenge_code = c.code and period_start = v_period;
      perform private.award_xp(p_uid, case c.period when 'daily' then 'daily_challenge' else 'weekly_challenge' end,
                               'challenge:' || c.code || ':' || v_period, 'user_challenges', null);
    end if;
  end loop;

  -- Achievements
  select coalesce(total_xp, 0) into v_total_xp from public.user_progression where user_id = p_uid;
  for a in
    select ach.* from public.achievements ach
    where not exists (select 1 from public.user_achievements ua where ua.user_id = p_uid and ua.achievement_code = ach.code)
    order by ach.sort_order
  loop
    v_value := case a.metric
      when 'sessions' then (select count(*) from public.focus_sessions where user_id = p_uid and status = 'completed')
      when 'focus_hours' then (select coalesce(sum(total_focus_seconds), 0) / 3600.0 from public.focus_sessions
                                where user_id = p_uid and status = 'completed')
      when 'longest_streak' then private.longest_focus_streak(p_uid)
      when 'tasks_completed' then (select count(*) from public.tasks where user_id = p_uid and status = 'completed'
                                     and parent_task_id is null)
                                  + (select count(*) from public.task_occurrences where user_id = p_uid and status = 'completed')
      when 'milestones' then (select count(*) from public.goal_milestones where user_id = p_uid and completed_at is not null)
      when 'habit_checkins' then (select count(*) from public.habit_logs where user_id = p_uid)
      when 'level' then (select level from public.level_for_xp(coalesce(v_total_xp, 0)))
    end;
    if v_value >= a.threshold then
      insert into public.user_achievements (user_id, achievement_code) values (p_uid, a.code)
      on conflict (user_id, achievement_code) do nothing;
    end if;
  end loop;
end;
$$;

-- Re-evaluate whenever XP or lifetime focus changes. Nested awards (challenge XP) re-enter
-- once; evaluation is idempotent so this terminates.
create or replace function private.user_progression_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if pg_catalog.pg_trigger_depth() > 3 then
    return null;
  end if;
  perform private.evaluate_progress(new.user_id);
  return null;
end;
$$;

create trigger user_progression_evaluate after insert or update on public.user_progression
  for each row execute function private.user_progression_changed();

-- ---------------------------------------------------------------------------
-- Status overview for the Status screen (evaluates first, so it is always current).
-- ---------------------------------------------------------------------------
create or replace function public.status_overview()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.focus_require_user();
  v_xp bigint;
  v_level record;
  v_today date;
  v_week date;
  v_ws smallint;
  v_result jsonb;
begin
  perform private.check_rate_limit('status_overview', 600, interval '1 hour');
  perform private.evaluate_progress(v_uid);
  select coalesce(total_xp, 0) into v_xp from public.user_progression where user_id = v_uid;
  v_xp := coalesce(v_xp, 0);
  select * into v_level from public.level_for_xp(v_xp);
  v_today := private.user_today(v_uid);
  select coalesce(week_start, 1) into v_ws from public.profiles where id = v_uid;
  v_week := private.week_start_of(v_today, coalesce(v_ws, 1));

  select jsonb_build_object(
    'total_xp', v_xp,
    'level', v_level.level,
    'level_start_xp', v_level.level_start_xp,
    'next_level_xp', v_level.next_level_xp,
    'rank', (select to_jsonb(r) from public.rank_tiers r where r.rank = public.rank_for_xp(v_xp)),
    'next_rank', (select to_jsonb(r) from public.rank_tiers r where r.min_xp > v_xp order by r.min_xp limit 1),
    'lifetime_focus_seconds', coalesce((select lifetime_focus_seconds from public.user_progression where user_id = v_uid), 0),
    'challenges', coalesce((
      select jsonb_agg(jsonb_build_object(
               'code', dc.code, 'period', dc.period, 'title', dc.title, 'description', dc.description,
               'progress', coalesce(uc.progress, 0), 'target', coalesce(uc.target, dc.target),
               'completed_at', uc.completed_at,
               'xp', (select xp_amount from public.xp_rules
                      where event_type = case dc.period when 'daily' then 'daily_challenge' else 'weekly_challenge' end))
             order by dc.period, dc.sort_order)
      from public.daily_challenges dc
      left join public.user_challenges uc on uc.challenge_code = dc.code and uc.user_id = v_uid
        and uc.period_start = case dc.period when 'daily' then v_today else v_week end
      where dc.active), '[]'::jsonb),
    'achievements', coalesce((
      select jsonb_agg(jsonb_build_object(
               'code', a.code, 'title', a.title, 'description', a.description, 'icon', a.icon,
               'metric', a.metric, 'threshold', a.threshold, 'unlocked_at', ua.unlocked_at)
             order by a.sort_order)
      from public.achievements a
      left join public.user_achievements ua on ua.achievement_code = a.code and ua.user_id = v_uid), '[]'::jsonb),
    'recent_xp', coalesce((
      select jsonb_agg(jsonb_build_object('event_type', x.event_type, 'amount', x.amount, 'created_at', x.created_at)
             order by x.created_at desc)
      from (select * from public.xp_transactions where user_id = v_uid order by created_at desc limit 12) x), '[]'::jsonb),
    'week_start', v_week,
    'today', v_today
  ) into v_result;
  return v_result;
end;
$$;

-- ---------------------------------------------------------------------------
-- Export includes habits and progression.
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
    'format_version', 3,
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
  public.level_for_xp(bigint), public.rank_for_xp(bigint),
  public.complete_habit(uuid, date), public.uncomplete_habit(uuid, date),
  public.status_overview(), public.export_my_data()
  from public, anon;
grant execute on function
  public.level_for_xp(bigint), public.rank_for_xp(bigint),
  public.complete_habit(uuid, date), public.uncomplete_habit(uuid, date),
  public.status_overview(), public.export_my_data()
  to authenticated;
