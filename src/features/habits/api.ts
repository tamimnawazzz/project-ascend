import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { getSupabase } from '@/lib/supabase'
import { unwrap } from '@/lib/errors'
import { addDays, type DateKey } from '@/lib/dates'

export interface Habit {
  id: string
  user_id: string
  goal_id: string | null
  title: string
  description: string | null
  schedule: 'daily' | 'weekdays'
  weekdays: number[]
  reminder_time: string | null
  status: 'active' | 'archived'
  sort_order: number
  created_at: string
  updated_at: string
}

export interface HabitLog {
  id: string
  habit_id: string
  log_date: DateKey
  completed_at: string
}

export const habitKeys = {
  all: ['habits'] as const,
  logs: (from: DateKey) => ['habit-logs', from] as const,
}

export function useHabits() {
  return useQuery({
    queryKey: habitKeys.all,
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from('habits')
          .select('*')
          .order('sort_order')
          .order('created_at')
          .returns<Habit[]>(),
      ),
  })
}

/** Logs from `today - days` onwards (enough history for streaks). */
export function useHabitLogs(today: DateKey, days = 400, enabled = true) {
  const from = addDays(today, -days)
  return useQuery({
    queryKey: habitKeys.logs(from),
    enabled,
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from('habit_logs')
          .select('id, habit_id, log_date, completed_at')
          .gte('log_date', from)
          .limit(20000)
          .returns<HabitLog[]>(),
      ),
  })
}

export type HabitInput = Pick<
  Habit,
  'title' | 'description' | 'schedule' | 'weekdays' | 'goal_id'
> &
  Partial<Pick<Habit, 'status'>>

export function useSaveHabit() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, input }: { id?: string; input: Partial<HabitInput> }) => {
      const t = getSupabase().from('habits')
      return unwrap(
        id
          ? await t.update(input).eq('id', id).select('*').single<Habit>()
          : await t.insert(input).select('*').single<Habit>(),
      )
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: habitKeys.all }),
  })
}

export function useDeleteHabit() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) =>
      unwrap(await getSupabase().from('habits').delete().eq('id', id)),
    onSuccess: () => {
      toast.success('Habit deleted')
      void qc.invalidateQueries({ queryKey: habitKeys.all })
      void qc.invalidateQueries({ queryKey: ['habit-logs'] })
    },
  })
}

export function useToggleHabit() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      habitId,
      day,
      complete,
    }: {
      habitId: string
      day: DateKey
      complete: boolean
    }) => {
      const sb = getSupabase()
      if (complete) {
        const r = unwrap(await sb.rpc('complete_habit', { p_habit_id: habitId, p_date: day })) as {
          xp_awarded: number
        }
        return r.xp_awarded
      }
      unwrap(await sb.rpc('uncomplete_habit', { p_habit_id: habitId, p_date: day }))
      return 0
    },
    onSuccess: (xp) => {
      if (xp > 0) toast.success(`Habit checked in · +${xp} XP`)
      void qc.invalidateQueries({ queryKey: ['habit-logs'] })
      void qc.invalidateQueries({ queryKey: ['xp-total'] })
      void qc.invalidateQueries({ queryKey: ['status'] })
    },
  })
}
