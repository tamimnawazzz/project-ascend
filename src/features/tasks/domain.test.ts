import { describe, expect, it } from 'vitest'
import type { Task, TaskOccurrence } from '@/lib/types'
import { inboxTasks, itemsForDay, overdueTasks, parseTags, subtaskProgress } from './domain'

let n = 0
function task(over: Partial<Task> = {}): Task {
  n += 1
  return {
    id: `t${n}`,
    user_id: 'u',
    project_id: null,
    goal_id: null,
    parent_task_id: null,
    title: `Task ${n}`,
    notes: null,
    priority: 'medium',
    status: 'inbox',
    start_date: null,
    due_date: null,
    planned_date: null,
    estimated_minutes: null,
    category: null,
    tags: [],
    sort_order: 0,
    completed_at: null,
    created_at: `2026-11-01T00:00:${String(n).padStart(2, '0')}Z`,
    updated_at: '2026-11-01T00:00:00Z',
    ...over,
  }
}

function occ(
  taskId: string,
  date: string,
  status: TaskOccurrence['status'] = 'pending',
): TaskOccurrence {
  return {
    id: `o-${taskId}-${date}`,
    user_id: 'u',
    schedule_id: `s-${taskId}`,
    task_id: taskId,
    occurrence_date: date,
    status,
    completed_at: status === 'completed' ? '2026-11-30T10:00:00Z' : null,
  }
}

const today = '2026-11-30'

describe('itemsForDay', () => {
  it('combines planned tasks and that day’s occurrences, open first then by priority', () => {
    const low = task({ planned_date: today, status: 'planned', priority: 'low' })
    const high = task({ planned_date: today, status: 'planned', priority: 'high' })
    const done = task({ planned_date: today, status: 'completed' })
    const otherDay = task({ planned_date: '2026-12-01', status: 'planned' })
    const sub = task({ planned_date: today, parent_task_id: high.id })
    const recurring = task({ status: 'planned', planned_date: today })
    const cancelled = task({ planned_date: today, status: 'cancelled' })
    const items = itemsForDay(
      today,
      [low, high, done, otherDay, sub, recurring, cancelled],
      [occ(recurring.id, today), occ(recurring.id, '2026-12-01')],
      new Set([recurring.id]),
    )
    expect(items.map((i) => i.task.id)).toEqual([high.id, recurring.id, low.id, done.id])
    expect(items.find((i) => i.kind === 'occurrence')?.date).toBe(today)
  })

  it('hides skipped occurrences and shows completed ones as done', () => {
    const r = task({ status: 'planned' })
    const skipped = itemsForDay(today, [r], [occ(r.id, today, 'skipped')], new Set([r.id]))
    expect(skipped).toHaveLength(0)
    const done = itemsForDay(today, [r], [occ(r.id, today, 'completed')], new Set([r.id]))
    expect(done[0]?.done).toBe(true)
  })
})

describe('overdueTasks', () => {
  it('finds open tasks planned or due in the past', () => {
    const planned = task({ planned_date: '2026-11-29', status: 'planned' })
    const due = task({ due_date: '2026-11-20' })
    const replanned = task({ due_date: '2026-11-20', planned_date: '2026-12-02' })
    const done = task({ planned_date: '2026-11-29', status: 'completed' })
    const future = task({ planned_date: '2026-12-01' })
    expect(
      overdueTasks(today, [planned, due, replanned, done, future], new Set()).map((t) => t.id),
    ).toEqual([planned.id, due.id])
  })
})

describe('inboxTasks', () => {
  it('contains only unplanned, unprojected open top-level tasks', () => {
    const inbox = task()
    const planned = task({ planned_date: today })
    const inProject = task({ project_id: 'p' })
    const completed = task({ status: 'completed' })
    expect(inboxTasks([inbox, planned, inProject, completed], new Set()).map((t) => t.id)).toEqual([
      inbox.id,
    ])
  })
})

describe('subtaskProgress', () => {
  it('counts completed subtasks, ignoring cancelled', () => {
    const parent = task()
    const tasks = [
      parent,
      task({ parent_task_id: parent.id, status: 'completed' }),
      task({ parent_task_id: parent.id }),
      task({ parent_task_id: parent.id, status: 'cancelled' }),
    ]
    expect(subtaskProgress(parent.id, tasks)).toEqual({ done: 1, total: 2 })
  })
})

describe('parseTags', () => {
  it('normalises, dedupes and strips #', () => {
    expect(parseTags('Deep Work, #reading, deep work,, ')).toEqual(['deep work', 'reading'])
  })
})
