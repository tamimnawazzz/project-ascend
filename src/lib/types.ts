/**
 * Row types mirroring supabase/migrations. Kept by hand until the local stack can run
 * `supabase gen types` (needs Docker); see IMPLEMENTATION_PLAN Phase 1.
 */
import type { DateKey } from './dates'

export type Priority = 'low' | 'medium' | 'high' | 'critical'
export const PRIORITIES: Priority[] = ['low', 'medium', 'high', 'critical']

export interface Profile {
  id: string
  display_name: string | null
  timezone: string
  week_start: number
  onboarding_done: boolean
  created_at: string
  updated_at: string
}

export type GoalStatus = 'not_started' | 'active' | 'completed' | 'archived'
export const GOAL_STATUSES: GoalStatus[] = ['not_started', 'active', 'completed', 'archived']

export interface Goal {
  id: string
  user_id: string
  title: string
  description: string | null
  priority: Priority
  status: GoalStatus
  category: string | null
  start_date: DateKey | null
  deadline: DateKey | null
  progress_mode: 'manual' | 'milestones'
  progress: number
  completed_at: string | null
  created_at: string
  updated_at: string
}

export interface GoalMilestone {
  id: string
  user_id: string
  goal_id: string
  title: string
  due_date: DateKey | null
  completed_at: string | null
  sort_order: number
  created_at: string
}

export type TargetPeriod = 'week' | 'month' | 'total'
export interface GoalTarget {
  id: string
  user_id: string
  goal_id: string
  period: TargetPeriod
  target_minutes: number
}

export type ProjectStatus = 'planned' | 'active' | 'on_hold' | 'completed' | 'archived'
export const PROJECT_STATUSES: ProjectStatus[] = [
  'planned',
  'active',
  'on_hold',
  'completed',
  'archived',
]

export interface Project {
  id: string
  user_id: string
  goal_id: string | null
  title: string
  description: string | null
  status: ProjectStatus
  deadline: DateKey | null
  completed_at: string | null
  created_at: string
  updated_at: string
}

export type TaskStatus =
  'inbox' | 'planned' | 'in_progress' | 'completed' | 'cancelled' | 'archived'
export const TASK_STATUSES: TaskStatus[] = [
  'inbox',
  'planned',
  'in_progress',
  'completed',
  'cancelled',
  'archived',
]

export interface Task {
  id: string
  user_id: string
  project_id: string | null
  goal_id: string | null
  parent_task_id: string | null
  title: string
  notes: string | null
  priority: Priority
  status: TaskStatus
  start_date: DateKey | null
  due_date: DateKey | null
  planned_date: DateKey | null
  estimated_minutes: number | null
  category: string | null
  tags: string[]
  sort_order: number
  completed_at: string | null
  created_at: string
  updated_at: string
}

export type RecurrenceRule = 'daily' | 'weekly' | 'monthly'
export interface TaskSchedule {
  id: string
  user_id: string
  task_id: string
  rule: RecurrenceRule
  weekdays: number[]
  month_day: number | null
  start_date: DateKey
  end_date: DateKey | null
}

export interface TaskOccurrence {
  id: string
  user_id: string
  schedule_id: string
  task_id: string
  occurrence_date: DateKey
  status: 'pending' | 'completed' | 'skipped'
  completed_at: string | null
}

export function humanize(value: string): string {
  const s = value.replace(/_/g, ' ')
  return s.charAt(0).toUpperCase() + s.slice(1)
}
