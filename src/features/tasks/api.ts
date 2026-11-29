import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { getSupabase } from '@/lib/supabase'
import { unwrap, unwrapMaybe } from '@/lib/errors'
import type { DateKey } from '@/lib/dates'
import type { Task, TaskOccurrence, TaskSchedule } from '@/lib/types'

export const taskKeys = {
  all: ['tasks'] as const,
  list: (includeArchived: boolean) => ['tasks', { includeArchived }] as const,
  schedules: ['schedules'] as const,
  occurrences: (from: DateKey, to: DateKey) => ['occurrences', from, to] as const,
}

/** All of the user's tasks (archived only on request). Personal-scale data; paginate later if needed. */
export function useTasks(includeArchived = false) {
  return useQuery({
    queryKey: taskKeys.list(includeArchived),
    queryFn: async () => {
      let q = getSupabase().from('tasks').select('*')
      if (!includeArchived) q = q.neq('status', 'archived')
      return unwrap(
        await q
          .order('sort_order')
          .order('created_at', { ascending: true })
          .limit(5000)
          .returns<Task[]>(),
      )
    },
  })
}

export function useSchedules() {
  return useQuery({
    queryKey: taskKeys.schedules,
    queryFn: async () =>
      unwrap(await getSupabase().from('task_schedules').select('*').returns<TaskSchedule[]>()),
  })
}

/** Occurrences in [from, to]. Generates any missing ones first (idempotent on the server). */
export function useOccurrences(from: DateKey, to: DateKey, enabled = true) {
  return useQuery({
    queryKey: taskKeys.occurrences(from, to),
    enabled,
    queryFn: async () => {
      const sb = getSupabase()
      unwrap(await sb.rpc('generate_occurrences', { p_until: to }))
      return unwrap(
        await sb
          .from('task_occurrences')
          .select('*')
          .gte('occurrence_date', from)
          .lte('occurrence_date', to)
          .order('occurrence_date')
          .returns<TaskOccurrence[]>(),
      )
    },
  })
}

export type TaskInput = Partial<
  Pick<
    Task,
    | 'title'
    | 'notes'
    | 'priority'
    | 'status'
    | 'start_date'
    | 'due_date'
    | 'planned_date'
    | 'estimated_minutes'
    | 'category'
    | 'tags'
    | 'project_id'
    | 'goal_id'
    | 'parent_task_id'
    | 'sort_order'
  >
>

export type ScheduleInput = Pick<
  TaskSchedule,
  'rule' | 'weekdays' | 'month_day' | 'start_date' | 'end_date'
>

function invalidateTaskData(qc: ReturnType<typeof useQueryClient>) {
  void qc.invalidateQueries({ queryKey: taskKeys.all })
  void qc.invalidateQueries({ queryKey: taskKeys.schedules })
  void qc.invalidateQueries({ queryKey: ['occurrences'] })
}

/**
 * Creates or updates a task and its recurrence. `schedule: null` removes recurrence;
 * `undefined` leaves it unchanged.
 */
export function useSaveTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      id,
      input,
      schedule,
    }: {
      id?: string
      input: TaskInput
      schedule?: ScheduleInput | null
    }) => {
      const sb = getSupabase()
      const task = unwrap(
        id
          ? await sb.from('tasks').update(input).eq('id', id).select('*').single<Task>()
          : await sb.from('tasks').insert(input).select('*').single<Task>(),
      )
      if (schedule === null) {
        unwrap(await sb.from('task_schedules').delete().eq('task_id', task.id))
      } else if (schedule) {
        unwrap(
          await sb
            .from('task_schedules')
            .upsert({ task_id: task.id, ...schedule }, { onConflict: 'task_id' }),
        )
      }
      return task
    },
    onSuccess: () => invalidateTaskData(qc),
  })
}

export function useDeleteTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) =>
      unwrap(await getSupabase().from('tasks').delete().eq('id', id)),
    onSuccess: () => {
      toast.success('Task deleted')
      invalidateTaskData(qc)
    },
  })
}

/** Complete / reopen a task or one occurrence of a recurring task via server RPCs. */
export function useToggleTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      taskId,
      occurrenceId,
      complete,
    }: {
      taskId: string
      occurrenceId?: string
      complete: boolean
    }) => {
      const sb = getSupabase()
      const args = { p_task_id: taskId, p_occurrence_id: occurrenceId ?? null }
      if (complete) {
        const data = unwrap(await sb.rpc('complete_task', args)) as { xp_awarded: number }
        return data.xp_awarded
      }
      unwrap(await sb.rpc('reopen_task', args))
      return 0
    },
    onSuccess: (xp) => {
      if (xp > 0) toast.success(`Task done · +${xp} XP`)
      invalidateTaskData(qc)
      void qc.invalidateQueries({ queryKey: ['xp-total'] })
      void qc.invalidateQueries({ queryKey: ['status'] })
    },
  })
}

export function useSkipOccurrence() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (occurrenceId: string) =>
      unwrap(await getSupabase().rpc('skip_occurrence', { p_occurrence_id: occurrenceId })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['occurrences'] }),
  })
}

export function useXpTotal() {
  return useQuery({
    queryKey: ['xp-total'],
    queryFn: async () => {
      const row = unwrapMaybe(
        await getSupabase()
          .from('user_progression')
          .select('total_xp')
          .maybeSingle<{ total_xp: number }>(),
      )
      return row?.total_xp ?? 0
    },
  })
}
