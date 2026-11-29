-- LOCAL DEVELOPMENT ONLY — sample focus history for the manual-test account
-- (visual-check@e2e.test, see e2e/TEST_ACCOUNTS.md) so charts can be reviewed with
-- realistic data. Never run against a hosted project. Re-running adds nothing new: it stops
-- if the sample goals already exist.
--
-- Run: docker exec -i supabase_db_project-ascend psql -U postgres -d postgres < supabase/dev/seed_visual_check.sql
do $$
declare
  v_uid uuid;
  v_g1 uuid; v_g2 uuid; v_p1 uuid; v_p2 uuid; v_t1 uuid; v_t2 uuid; v_t3 uuid;
  v_day date;
  v_sid uuid;
  v_start timestamptz;
  v_len int;
  n int;
begin
  select id into v_uid from auth.users where email = 'visual-check@e2e.test';
  if v_uid is null then
    raise notice 'visual-check@e2e.test not found — create it first (see e2e/TEST_ACCOUNTS.md)';
    return;
  end if;
  if exists (select 1 from public.goals where user_id = v_uid and title = 'Sample: Master Rust') then
    raise notice 'sample data already present';
    return;
  end if;

  insert into public.goals (user_id, title, status, priority, category)
    values (v_uid, 'Sample: Master Rust', 'active', 'high', 'Learning') returning id into v_g1;
  insert into public.goals (user_id, title, status, priority, category)
    values (v_uid, 'Sample: Get fit', 'active', 'medium', 'Health') returning id into v_g2;
  insert into public.projects (user_id, title, goal_id) values (v_uid, 'Sample: Rust book', v_g1) returning id into v_p1;
  insert into public.projects (user_id, title, goal_id) values (v_uid, 'Sample: CLI tool', v_g1) returning id into v_p2;
  insert into public.tasks (user_id, title, project_id, status) values (v_uid, 'Sample: Chapter 8', v_p1, 'planned') returning id into v_t1;
  insert into public.tasks (user_id, title, project_id, status) values (v_uid, 'Sample: Argument parsing', v_p2, 'planned') returning id into v_t2;
  insert into public.tasks (user_id, title, goal_id, status) values (v_uid, 'Sample: Training plan', v_g2, 'planned') returning id into v_t3;

  -- 42 days back, skipping some days; 1–3 sessions per day of 20–90 minutes.
  for n in 1 .. 42 loop
    v_day := current_date - n;
    continue when n % 6 = 0 or n % 11 = 0; -- rest days
    for i in 1 .. 1 + (n % 3) loop
      v_start := v_day::timestamp + make_interval(hours => 7 + i * 3, mins => (n * 7) % 50);
      v_len := (20 + ((n * 13 + i * 17) % 70)) * 60;
      insert into public.focus_sessions (user_id, mode, status, task_id, project_id, goal_id,
                                         started_at, ended_at, total_focus_seconds)
      select v_uid, 'stopwatch', 'completed', t.id, t.project_id, coalesce(p.goal_id, t.goal_id),
             v_start, v_start + make_interval(secs => v_len), v_len
      from public.tasks t left join public.projects p on p.id = t.project_id
      where t.id = case (n + i) % 4 when 0 then v_t3 when 1 then v_t2 else v_t1 end
      returning id into v_sid;
      insert into public.focus_segments (user_id, session_id, started_at, ended_at, end_reason)
        values (v_uid, v_sid, v_start, v_start + make_interval(secs => v_len), 'finish');
    end loop;
  end loop;

  -- Two unassigned sessions
  for n in 2 .. 3 loop
    v_start := (current_date - n)::timestamp + time '21:00';
    insert into public.focus_sessions (user_id, mode, status, started_at, ended_at, total_focus_seconds)
      values (v_uid, 'stopwatch', 'completed', v_start, v_start + interval '25 minutes', 1500) returning id into v_sid;
    insert into public.focus_segments (user_id, session_id, started_at, ended_at, end_reason)
      values (v_uid, v_sid, v_start, v_start + interval '25 minutes', 'finish');
  end loop;

  update public.user_progression set lifetime_focus_seconds =
    (select coalesce(sum(total_focus_seconds), 0) from public.focus_sessions where user_id = v_uid and status = 'completed')
    where user_id = v_uid;
  raise notice 'sample focus history added';
end $$;
