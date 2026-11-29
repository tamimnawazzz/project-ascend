import { useQuery } from '@tanstack/react-query'
import { getSupabase } from '@/lib/supabase'
import { unwrap } from '@/lib/errors'
import type { DateKey } from '@/lib/dates'
import type { DateRange } from './periods'

export type Assignment = 'all' | 'assigned' | 'unassigned'

export interface AnalyticsFilters {
  goalId: string | null
  projectId: string | null
  taskId: string | null
  assignment: Assignment
}

export const NO_FILTERS: AnalyticsFilters = {
  goalId: null,
  projectId: null,
  taskId: null,
  assignment: 'all',
}

export interface SeriesPoint {
  bucket_start: DateKey
  focus_seconds: number
  sessions: number
}

export interface BreakdownRow {
  id: string | null
  focus_seconds: number
  sessions: number
}

export interface Summary {
  total_seconds: number
  sessions: number
  active_days: number
  best_day: { day: DateKey; seconds: number } | null
  longest_session_seconds: number
}

export interface Records {
  total_seconds: number
  total_sessions: number
  first_day: DateKey | null
  active_days: number
  best_day: { day: DateKey; seconds: number } | null
  longest_session: { id: string; seconds: number; started_at: string } | null
  current_streak: number
  longest_streak: number
}

const filterArgs = (f: AnalyticsFilters) => ({
  p_goal_id: f.goalId,
  p_project_id: f.projectId,
  p_task_id: f.taskId,
  p_assignment: f.assignment,
})

const key = (name: string, ...parts: unknown[]) => ['focus', 'analytics', name, ...parts] as const

export function useSeries(
  range: DateRange | null,
  bucket: 'day' | 'week' | 'month',
  filters: AnalyticsFilters,
) {
  return useQuery({
    queryKey: key('series', range, bucket, filters),
    enabled: !!range,
    queryFn: async () =>
      unwrap(
        await getSupabase().rpc('analytics_series', {
          p_from: range!.from,
          p_to: range!.to,
          p_bucket: bucket,
          ...filterArgs(filters),
        }),
      ) as unknown as SeriesPoint[],
  })
}

export function useBreakdown(
  range: DateRange | null,
  group: 'goal' | 'project' | 'task',
  filters: AnalyticsFilters,
) {
  return useQuery({
    queryKey: key('breakdown', range, group, filters),
    enabled: !!range,
    queryFn: async () =>
      unwrap(
        await getSupabase().rpc('analytics_breakdown', {
          p_from: range!.from,
          p_to: range!.to,
          p_group: group,
          ...filterArgs(filters),
        }),
      ) as unknown as BreakdownRow[],
  })
}

export function useSummary(range: DateRange | null, filters: AnalyticsFilters) {
  return useQuery({
    queryKey: key('summary', range, filters),
    enabled: !!range,
    queryFn: async () =>
      unwrap(
        await getSupabase().rpc('analytics_summary', {
          p_from: range!.from,
          p_to: range!.to,
          ...filterArgs(filters),
        }),
      ) as unknown as Summary,
  })
}

export function useRecords() {
  return useQuery({
    queryKey: key('records'),
    queryFn: async () => unwrap(await getSupabase().rpc('analytics_records')) as unknown as Records,
  })
}
