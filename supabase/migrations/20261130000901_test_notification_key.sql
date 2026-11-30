-- Fix: send_test_notification keyed reminders by the current second, so two taps within one
-- second raised a unique-violation error. Use a random key (rate limit still applies).
create or replace function public.send_test_notification()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.focus_require_user();
  v_today date := private.user_today(auth.uid());
  v_id uuid;
begin
  perform private.check_rate_limit('test_notification', 10, interval '1 hour');
  insert into public.reminders (user_id, type, for_date, fire_at, title, body, link, idempotency_key)
  values (v_uid, 'test', v_today, now(), 'Test notification', 'Notifications are working.', '/settings',
          'test:' || v_uid || ':' || gen_random_uuid())
  returning id into v_id;
  perform private.fire_due_reminders(v_uid);
  return jsonb_build_object(
    'push_queued', exists (select 1 from public.reminders where id = v_id and status = 'push_due'));
end;
$$;

revoke execute on function public.send_test_notification() from public, anon;
grant execute on function public.send_test_notification() to authenticated;
