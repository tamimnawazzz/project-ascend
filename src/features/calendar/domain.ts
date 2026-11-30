/**
 * Builds calendar items per local day from the user's data — pure, unit tested.
 * Every instant is placed on a day using the PROFILE timezone, never the device's.
 */
import { addDays, dateKeyInTimezone, type DateKey } from '@/lib/dates'
import type { Goal, GoalMilestone, Project, Task } from '@/lib/types'
import { isScheduled, type HabitLike } from '@/features/habits/domain'

export interface CalendarEvent {
  id: string
  title: string
  description: string | null
  location: string | null
  all_day: boolean
  starts_at: string | null
  ends_at: string | null
  start_date: DateKey | null
  end_date: DateKey | null
}

export interface FocusSessionLite {
  id: string
  started_at: string
  ended_at: string | null
  total_focus_seconds: number
  task_id: string | null
}

export interface HabitLite extends HabitLike {
  id: string
  title: string
}

export type CalKind = 'event' | 'task' | 'deadline' | 'milestone' | 'habit' | 'focus'

export interface CalItem {
  key: string
  kind: CalKind
  title: string
  day: DateKey
  /** ISO instant for timed items; null for all-day items */
  time: string | null
  endTime?: string | null
  done?: boolean
  link?: string
  event?: CalendarEvent
  seconds?: number
}

export interface CalendarData {
  events: CalendarEvent[]
  tasks: Task[]
  goals: Goal[]
  projects: Project[]
  milestones: GoalMilestone[]
  habits: HabitLite[]
  habitDone: Map<string, Set<DateKey>>
  sessions: FocusSessionLite[]
}

const KIND_ORDER: Record<CalKind, number> = {
  deadline: 0,
  milestone: 1,
  task: 2,
  event: 3,
  habit: 4,
  focus: 5,
}

export function buildCalendar(
  from: DateKey,
  to: DateKey,
  data: CalendarData,
  timezone: string,
  opts: { includeHabits?: boolean } = {},
): Map<DateKey, CalItem[]> {
  const out = new Map<DateKey, CalItem[]>()
  const inRange = (d: DateKey) => d >= from && d <= to
  const push = (item: CalItem) => {
    if (!inRange(item.day)) return
    const list = out.get(item.day) ?? []
    list.push(item)
    out.set(item.day, list)
  }

  for (const e of data.events) {
    if (e.all_day && e.start_date) {
      const last = e.end_date ?? e.start_date
      for (let d = e.start_date, i = 0; d <= last && i < 366; d = addDays(d, 1), i++) {
        push({
          key: `event:${e.id}:${d}`,
          kind: 'event',
          title: e.title,
          day: d,
          time: null,
          event: e,
        })
      }
    } else if (e.starts_at) {
      push({
        key: `event:${e.id}`,
        kind: 'event',
        title: e.title,
        day: dateKeyInTimezone(e.starts_at, timezone),
        time: e.starts_at,
        endTime: e.ends_at,
        event: e,
      })
    }
  }

  for (const t of data.tasks) {
    if (t.parent_task_id || t.status === 'archived' || t.status === 'cancelled') continue
    const done = t.status === 'completed'
    if (t.due_date) {
      push({
        key: `task-due:${t.id}`,
        kind: 'task',
        title: `Due: ${t.title}`,
        day: t.due_date,
        time: null,
        done,
        link: '/tasks?view=all',
      })
    }
    if (t.planned_date && t.planned_date !== t.due_date) {
      push({
        key: `task-plan:${t.id}`,
        kind: 'task',
        title: t.title,
        day: t.planned_date,
        time: null,
        done,
        link: '/tasks?view=week',
      })
    }
  }

  for (const g of data.goals) {
    if (g.deadline && g.status !== 'archived') {
      push({
        key: `goal:${g.id}`,
        kind: 'deadline',
        title: `Goal deadline: ${g.title}`,
        day: g.deadline,
        time: null,
        done: g.status === 'completed',
        link: `/goals/${g.id}`,
      })
    }
  }
  for (const p of data.projects) {
    if (p.deadline && p.status !== 'archived') {
      push({
        key: `project:${p.id}`,
        kind: 'deadline',
        title: `Project deadline: ${p.title}`,
        day: p.deadline,
        time: null,
        done: p.status === 'completed',
        link: `/projects/${p.id}`,
      })
    }
  }
  for (const m of data.milestones) {
    if (m.due_date) {
      push({
        key: `milestone:${m.id}`,
        kind: 'milestone',
        title: `Milestone: ${m.title}`,
        day: m.due_date,
        time: null,
        done: !!m.completed_at,
        link: `/goals/${m.goal_id}`,
      })
    }
  }

  if (opts.includeHabits) {
    for (const h of data.habits) {
      for (
        let d = from > h.createdDay ? from : h.createdDay, i = 0;
        d <= to && i < 62;
        d = addDays(d, 1), i++
      ) {
        if (!isScheduled(h, d)) continue
        push({
          key: `habit:${h.id}:${d}`,
          kind: 'habit',
          title: h.title,
          day: d,
          time: null,
          done: data.habitDone.get(h.id)?.has(d) ?? false,
          link: '/habits',
        })
      }
    }
  }

  for (const s of data.sessions) {
    push({
      key: `focus:${s.id}`,
      kind: 'focus',
      title: 'Focus session',
      day: dateKeyInTimezone(s.started_at, timezone),
      time: s.started_at,
      endTime: s.ended_at,
      seconds: s.total_focus_seconds,
      link: '/focus',
    })
  }

  for (const list of out.values()) {
    list.sort(
      (a, b) =>
        Number(a.time !== null) - Number(b.time !== null) ||
        (a.time ?? '').localeCompare(b.time ?? '') ||
        KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
        a.title.localeCompare(b.title),
    )
  }
  return out
}

/** 6×7 grid of days for the month containing `anchor`, starting on `weekStart`. */
export function monthGrid(anchor: DateKey, weekStart: number): DateKey[] {
  const first = `${anchor.slice(0, 7)}-01`
  const dow = new Date(`${first}T00:00:00Z`).getUTCDay()
  const start = addDays(first, -((dow - weekStart + 7) % 7))
  return Array.from({ length: 42 }, (_, i) => addDays(start, i))
}

export function shiftMonth(anchor: DateKey, n: number): DateKey {
  const [y, m] = anchor.split('-').map(Number) as [number, number]
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10)
}
