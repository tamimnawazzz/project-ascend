-- Phase 1 · Data export and account deletion (PRD AUTH-5, AUTH-6)

-- Returns every record the caller owns as one JSON document. Rate-limited.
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
    'format_version', 1,
    'profile', (select to_jsonb(p) from public.profiles p where p.id = v_uid),
    'goals', coalesce((select jsonb_agg(to_jsonb(g) order by g.created_at) from public.goals g where g.user_id = v_uid), '[]'),
    'goal_milestones', coalesce((select jsonb_agg(to_jsonb(m) order by m.created_at) from public.goal_milestones m where m.user_id = v_uid), '[]'),
    'goal_targets', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at) from public.goal_targets t where t.user_id = v_uid), '[]'),
    'projects', coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at) from public.projects p where p.user_id = v_uid), '[]'),
    'tasks', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at) from public.tasks t where t.user_id = v_uid), '[]'),
    'task_schedules', coalesce((select jsonb_agg(to_jsonb(s) order by s.created_at) from public.task_schedules s where s.user_id = v_uid), '[]'),
    'task_occurrences', coalesce((select jsonb_agg(to_jsonb(o) order by o.occurrence_date) from public.task_occurrences o where o.user_id = v_uid), '[]'),
    'xp_transactions', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from public.xp_transactions x where x.user_id = v_uid), '[]'),
    'user_progression', (select to_jsonb(u) from public.user_progression u where u.user_id = v_uid)
  );
end;
$$;

-- Permanently deletes the caller's account. All user-owned rows cascade from auth.users.
-- The caller must pass the literal confirmation text, so it can't be triggered by accident.
create or replace function public.delete_my_account(p_confirmation text)
returns void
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
  if p_confirmation is distinct from 'DELETE MY ACCOUNT' then
    raise exception 'Confirmation text does not match' using errcode = 'check_violation';
  end if;
  perform private.check_rate_limit('delete_account', 5, interval '1 hour');
  delete from auth.users where id = v_uid;
end;
$$;

revoke execute on function public.export_my_data(), public.delete_my_account(text) from public, anon;
grant execute on function public.export_my_data(), public.delete_my_account(text) to authenticated;
