import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getSupabase } from '@/lib/supabase'
import { unwrap, unwrapMaybe } from '@/lib/errors'

export interface AppNotification {
  id: string
  type: string
  title: string
  body: string | null
  link: string | null
  read_at: string | null
  created_at: string
}

export interface NotificationPreferences {
  push_enabled: boolean
  task_deadlines: boolean
  goal_deadlines: boolean
  habit_reminders: boolean
  deadline_time: string
  daily_planning: boolean
  daily_planning_time: string
  daily_review: boolean
  daily_review_time: string
  weekly_review: boolean
  weekly_review_day: number
  weekly_review_time: string
  quiet_start: string | null
  quiet_end: string | null
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  push_enabled: true,
  task_deadlines: true,
  goal_deadlines: true,
  habit_reminders: true,
  deadline_time: '09:00',
  daily_planning: false,
  daily_planning_time: '08:00',
  daily_review: false,
  daily_review_time: '21:00',
  weekly_review: false,
  weekly_review_day: 0,
  weekly_review_time: '18:00',
  quiet_start: null,
  quiet_end: null,
}

export const notificationKeys = {
  sync: ['notifications', 'sync'] as const,
  list: ['notifications', 'list'] as const,
  prefs: ['notifications', 'prefs'] as const,
}

/**
 * Plans this user's reminders and turns due ones into in-app notifications (server-side),
 * then returns the unread count. Runs on load, on focus and every 2 minutes, so in-app
 * notifications work even without the push Worker.
 */
export function useNotificationSync() {
  const qc = useQueryClient()
  return useQuery({
    queryKey: notificationKeys.sync,
    queryFn: async () => {
      const r = unwrap(await getSupabase().rpc('sync_notifications')) as { unread: number }
      void qc.invalidateQueries({ queryKey: notificationKeys.list })
      return r.unread
    },
    refetchInterval: 2 * 60_000,
    refetchOnWindowFocus: true,
    staleTime: 30_000,
  })
}

export function useNotifications() {
  return useQuery({
    queryKey: notificationKeys.list,
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from('notifications')
          .select('id, type, title, body, link, read_at, created_at')
          .order('created_at', { ascending: false })
          .limit(100)
          .returns<AppNotification[]>(),
      ),
  })
}

export function useMarkRead() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (ids: string[] | null) =>
      unwrap(await getSupabase().rpc('mark_notifications_read', { p_ids: ids })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: notificationKeys.list })
      void qc.invalidateQueries({ queryKey: notificationKeys.sync })
    },
  })
}

export function useDeleteNotification() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) =>
      unwrap(await getSupabase().from('notifications').delete().eq('id', id)),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: notificationKeys.list })
      void qc.invalidateQueries({ queryKey: notificationKeys.sync })
    },
  })
}

export function useNotificationPrefs() {
  return useQuery({
    queryKey: notificationKeys.prefs,
    queryFn: async () => {
      const row = unwrapMaybe(
        await getSupabase()
          .from('notification_preferences')
          .select('*')
          .maybeSingle<NotificationPreferences>(),
      )
      return row ?? DEFAULT_NOTIFICATION_PREFS
    },
  })
}

export function useSaveNotificationPrefs() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (prefs: NotificationPreferences) =>
      unwrap(
        await getSupabase()
          .from('notification_preferences')
          .upsert(prefs, { onConflict: 'user_id' })
          .select('*')
          .single<NotificationPreferences>(),
      ),
    onSuccess: (p) => {
      qc.setQueryData(notificationKeys.prefs, p)
      void qc.invalidateQueries({ queryKey: notificationKeys.sync })
    },
  })
}

export function useSendTestNotification() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () =>
      unwrap(await getSupabase().rpc('send_test_notification')) as { push_queued: boolean },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: notificationKeys.sync })
      void qc.invalidateQueries({ queryKey: notificationKeys.list })
    },
  })
}
