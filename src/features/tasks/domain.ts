/**
 * Pure task-list logic (no React, no I/O) — unit tested in domain.test.ts.
 */
import { compareDateKeys, type DateKey } from '@/lib/dates'
import type { Priority, Task, TaskOccurrence } from '@/lib/types'

const OPEN_STATUSES = new Set(['inbox', 'planned', 'in_progress'])

export function isOpen(task: Task): boolean {
  return OPEN_STATUSES.has(task.status)
}

/** A row in a planning list: a one-off task, or one occurrence of a recurring task. */
export type PlanItem =
  | { kind: 'task'; key: string; task: Task; date: DateKey | null; done: boolean }
  | {
      kind: 'occurrence'
      key: string
      task: Task
      occurrence: TaskOccurrence
      date: DateKey
      done: boolean
    }

const priorityRank: Record<Priority, number> = { critical: 0, high: 1, medium: 2, low: 3 }

/** Wraps plain tasks as plan items (dated by their planned day). */
export function taskItems(tasks: Task[]): PlanItem[] {
  return tasks.map((t) => ({
    kind: 'task',
    key: t.id,
    task: t,
    date: t.planned_date,
    done: t.status === 'completed',
  }))
}

export function sortPlanItems(items: PlanItem[]): PlanItem[] {
  return [...items].sort(
    (a, b) =>
      Number(a.done) - Number(b.done) ||
      priorityRank[a.task.priority] - priorityRank[b.task.priority] ||
      a.task.sort_order - b.task.sort_order ||
      a.task.created_at.localeCompare(b.task.created_at),
  )
}

/**
 * Items for a single day: one-off top-level tasks planned for that day (open, or completed on
 * it), plus that day's recurring occurrences (except skipped).
 */
export function itemsForDay(
  day: DateKey,
  tasks: Task[],
  occurrences: TaskOccurrence[],
  recurringTaskIds: Set<string>,
): PlanItem[] {
  const byId = new Map(tasks.map((t) => [t.id, t]))
  const items: PlanItem[] = []
  for (const t of tasks) {
    if (t.parent_task_id || recurringTaskIds.has(t.id) || t.planned_date !== day) continue
    if (!isOpen(t) && t.status !== 'completed') continue
    items.push({ kind: 'task', key: t.id, task: t, date: day, done: t.status === 'completed' })
  }
  for (const o of occurrences) {
    if (o.occurrence_date !== day || o.status === 'skipped') continue
    const task = byId.get(o.task_id)
    if (!task) continue
    items.push({
      kind: 'occurrence',
      key: o.id,
      task,
      occurrence: o,
      date: day,
      done: o.status === 'completed',
    })
  }
  return sortPlanItems(items)
}

/** Open one-off tasks planned (or due) before today that weren't done. */
export function overdueTasks(today: DateKey, tasks: Task[], recurringTaskIds: Set<string>): Task[] {
  return tasks.filter((t) => {
    if (t.parent_task_id || recurringTaskIds.has(t.id) || !isOpen(t)) return false
    const planned = t.planned_date && compareDateKeys(t.planned_date, today) < 0
    const due = t.due_date && compareDateKeys(t.due_date, today) < 0 && !t.planned_date
    return Boolean(planned || due)
  })
}

/** Inbox: open top-level, non-recurring tasks with no plan date and no project. */
export function inboxTasks(tasks: Task[], recurringTaskIds: Set<string>): Task[] {
  return tasks.filter(
    (t) =>
      !t.parent_task_id &&
      !recurringTaskIds.has(t.id) &&
      isOpen(t) &&
      !t.planned_date &&
      !t.project_id,
  )
}

export function subtasksOf(taskId: string, tasks: Task[]): Task[] {
  return tasks
    .filter((t) => t.parent_task_id === taskId)
    .sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at))
}

export function subtaskProgress(taskId: string, tasks: Task[]): { done: number; total: number } {
  const subs = subtasksOf(taskId, tasks).filter((t) => t.status !== 'cancelled')
  return { done: subs.filter((t) => t.status === 'completed').length, total: subs.length }
}

/** Parses "a, b, #c" into clean unique tags. */
export function parseTags(input: string): string[] {
  const tags = input
    .split(/[,\n]/)
    .map((t) => t.trim().replace(/^#/, '').toLowerCase())
    .filter((t) => t.length > 0 && t.length <= 40)
  return [...new Set(tags)].slice(0, 20)
}
