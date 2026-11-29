import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { getSupabase } from '@/lib/supabase'
import { unwrap } from '@/lib/errors'
import type { Goal, GoalMilestone, GoalTarget, TargetPeriod } from '@/lib/types'

export const goalKeys = {
  all: ['goals'] as const,
  milestones: (goalId: string) => ['milestones', goalId] as const,
  allMilestones: ['milestones'] as const,
  targets: (goalId: string) => ['targets', goalId] as const,
}

export function useGoals() {
  return useQuery({
    queryKey: goalKeys.all,
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from('goals')
          .select('*')
          .order('status')
          .order('created_at', { ascending: false })
          .returns<Goal[]>(),
      ),
  })
}

export function useGoal(id: string | undefined) {
  const query = useGoals()
  return { ...query, data: query.data?.find((g) => g.id === id) }
}

export type GoalInput = Pick<
  Goal,
  | 'title'
  | 'description'
  | 'priority'
  | 'status'
  | 'category'
  | 'start_date'
  | 'deadline'
  | 'progress_mode'
  | 'progress'
>

export function useSaveGoal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, input }: { id?: string; input: Partial<GoalInput> }) => {
      const table = getSupabase().from('goals')
      const res = id
        ? await table.update(input).eq('id', id).select('*').single<Goal>()
        : await table.insert(input).select('*').single<Goal>()
      return unwrap(res)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: goalKeys.all }),
  })
}

export function useDeleteGoal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) =>
      unwrap(await getSupabase().from('goals').delete().eq('id', id)),
    onSuccess: () => {
      toast.success('Goal deleted')
      // Projects and tasks lose their goal link.
      void qc.invalidateQueries({ queryKey: goalKeys.all })
      void qc.invalidateQueries({ queryKey: ['projects'] })
      void qc.invalidateQueries({ queryKey: ['tasks'] })
    },
  })
}

// ---------------------------------------------------------------------------
// Milestones
// ---------------------------------------------------------------------------
export function useAllMilestones() {
  return useQuery({
    queryKey: goalKeys.allMilestones,
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from('goal_milestones')
          .select('*')
          .order('sort_order')
          .order('created_at')
          .returns<GoalMilestone[]>(),
      ),
  })
}

export function useMilestones(goalId: string) {
  const query = useAllMilestones()
  return { ...query, data: query.data?.filter((m) => m.goal_id === goalId) }
}

export function useSaveMilestone() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      id,
      input,
    }: {
      id?: string
      input: Partial<Pick<GoalMilestone, 'goal_id' | 'title' | 'due_date' | 'sort_order'>>
    }) => {
      const table = getSupabase().from('goal_milestones')
      return unwrap(
        id
          ? await table.update(input).eq('id', id).select('*').single<GoalMilestone>()
          : await table.insert(input).select('*').single<GoalMilestone>(),
      )
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: goalKeys.allMilestones }),
  })
}

export function useToggleMilestone() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, complete }: { id: string; complete: boolean }) => {
      const sb = getSupabase()
      if (complete) {
        const data = unwrap(await sb.rpc('complete_milestone', { p_milestone_id: id }))
        return (data as { xp_awarded: number }).xp_awarded
      }
      unwrap(await sb.rpc('reopen_milestone', { p_milestone_id: id }))
      return 0
    },
    onSuccess: (xp) => {
      if (xp > 0) toast.success(`Milestone reached · +${xp} XP`)
      void qc.invalidateQueries({ queryKey: goalKeys.allMilestones })
      void qc.invalidateQueries({ queryKey: ['xp-total'] })
      void qc.invalidateQueries({ queryKey: ['status'] })
    },
  })
}

export function useDeleteMilestone() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) =>
      unwrap(await getSupabase().from('goal_milestones').delete().eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: goalKeys.allMilestones }),
  })
}

// ---------------------------------------------------------------------------
// Focus targets
// ---------------------------------------------------------------------------
export function useGoalTargets(goalId: string) {
  return useQuery({
    queryKey: goalKeys.targets(goalId),
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from('goal_targets')
          .select('*')
          .eq('goal_id', goalId)
          .returns<GoalTarget[]>(),
      ),
  })
}

export function useSetGoalTarget(goalId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ period, minutes }: { period: TargetPeriod; minutes: number | null }) => {
      const table = getSupabase().from('goal_targets')
      if (minutes === null) {
        unwrap(await table.delete().eq('goal_id', goalId).eq('period', period))
        return
      }
      unwrap(
        await table.upsert(
          { goal_id: goalId, period, target_minutes: minutes },
          { onConflict: 'goal_id,period' },
        ),
      )
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: goalKeys.targets(goalId) }),
  })
}

/** Achievement progress, independent of time spent (PRD GOAL-1). */
export function goalProgress(goal: Goal, milestones: GoalMilestone[] | undefined): number {
  if (goal.progress_mode === 'manual') return goal.progress
  const list = milestones ?? []
  if (list.length === 0) return 0
  return Math.round((list.filter((m) => m.completed_at).length / list.length) * 100)
}
