import { describe, expect, it } from 'vitest'
import type { Goal, Task } from '@/lib/types'
import { buildCalendar, monthGrid, shiftMonth, type CalendarData } from './domain'

const empty: CalendarData = {
  events: [],
  tasks: [],
  goals: [],
  projects: [],
  milestones: [],
  habits: [],
  habitDone: new Map(),
  sessions: [],
}

const task = (over: Partial<Task>): Task =>
  ({
    id: 't',
    user_id: 'u',
    project_id: null,
    goal_id: null,
    parent_task_id: null,
    title: 'Report',
    notes: null,
    priority: 'medium',
    status: 'planned',
    start_date: null,
    due_date: null,
    planned_date: null,
    estimated_minutes: null,
    category: null,
    tags: [],
    sort_order: 0,
    completed_at: null,
    created_at: '2026-11-01T00:00:00Z',
    updated_at: '2026-11-01T00:00:00Z',
    ...over,
  }) as Task

describe('buildCalendar', () => {
  it('places timed items on the day in the PROFILE timezone', () => {
    // 20:30 UTC on 30 Nov is already 1 Dec in Dhaka (UTC+6)
    const data = {
      ...empty,
      events: [
        {
          id: 'e',
          title: 'Call',
          description: null,
          location: null,
          all_day: false,
          starts_at: '2026-11-30T20:30:00Z',
          ends_at: null,
          start_date: null,
          end_date: null,
        },
      ],
      sessions: [
        {
          id: 's',
          started_at: '2026-11-30T20:30:00Z',
          ended_at: '2026-11-30T21:00:00Z',
          total_focus_seconds: 1800,
          task_id: null,
        },
      ],
    }
    const dhaka = buildCalendar('2026-11-30', '2026-12-01', data, 'Asia/Dhaka')
    expect(dhaka.get('2026-12-01')?.map((i) => i.kind)).toEqual(['event', 'focus'])
    const utc = buildCalendar('2026-11-30', '2026-12-01', data, 'UTC')
    expect(utc.get('2026-11-30')?.length).toBe(2)
  })

  it('spreads multi-day all-day events across their days', () => {
    const data = {
      ...empty,
      events: [
        {
          id: 'e',
          title: 'Trip',
          description: null,
          location: null,
          all_day: true,
          starts_at: null,
          ends_at: null,
          start_date: '2026-12-01',
          end_date: '2026-12-03',
        },
      ],
    }
    const cal = buildCalendar('2026-12-01', '2026-12-31', data, 'UTC')
    expect([...cal.keys()]).toEqual(['2026-12-01', '2026-12-02', '2026-12-03'])
  })

  it('shows due and planned dates, skipping subtasks and cancelled tasks', () => {
    const data = {
      ...empty,
      tasks: [
        task({ id: 'a', due_date: '2026-12-05', planned_date: '2026-12-03' }),
        task({ id: 'b', due_date: '2026-12-05', planned_date: '2026-12-05' }),
        task({ id: 'c', due_date: '2026-12-05', parent_task_id: 'a' }),
        task({ id: 'd', due_date: '2026-12-05', status: 'cancelled' }),
      ],
    }
    const cal = buildCalendar('2026-12-01', '2026-12-31', data, 'UTC')
    expect(cal.get('2026-12-05')?.map((i) => i.key)).toEqual(['task-due:a', 'task-due:b'])
    expect(cal.get('2026-12-03')?.map((i) => i.key)).toEqual(['task-plan:a'])
  })

  it('includes goal deadlines and habits only when asked', () => {
    const data = {
      ...empty,
      goals: [{ id: 'g', title: 'Ship', deadline: '2026-12-02', status: 'active' } as Goal],
      habits: [
        {
          id: 'h',
          title: 'Read',
          schedule: 'daily' as const,
          weekdays: [],
          createdDay: '2026-11-01',
        },
      ],
      habitDone: new Map([['h', new Set(['2026-12-01'])]]),
    }
    const without = buildCalendar('2026-12-01', '2026-12-02', data, 'UTC')
    expect(without.get('2026-12-01')).toBeUndefined()
    const withHabits = buildCalendar('2026-12-01', '2026-12-02', data, 'UTC', {
      includeHabits: true,
    })
    expect(withHabits.get('2026-12-01')?.[0]).toMatchObject({ kind: 'habit', done: true })
    expect(withHabits.get('2026-12-02')?.map((i) => i.kind)).toEqual(['deadline', 'habit'])
  })

  it('sorts all-day items before timed ones, timed by time', () => {
    const data = {
      ...empty,
      tasks: [task({ id: 'a', due_date: '2026-12-01' })],
      events: [
        {
          id: 'late',
          title: 'Late',
          description: null,
          location: null,
          all_day: false,
          starts_at: '2026-12-01T15:00:00Z',
          ends_at: null,
          start_date: null,
          end_date: null,
        },
        {
          id: 'early',
          title: 'Early',
          description: null,
          location: null,
          all_day: false,
          starts_at: '2026-12-01T08:00:00Z',
          ends_at: null,
          start_date: null,
          end_date: null,
        },
      ],
    }
    expect(
      buildCalendar('2026-12-01', '2026-12-01', data, 'UTC')
        .get('2026-12-01')
        ?.map((i) => i.title),
    ).toEqual(['Due: Report', 'Early', 'Late'])
  })
})

describe('monthGrid', () => {
  it('is 6 weeks starting on the week start', () => {
    const g = monthGrid('2026-12-15', 1) // Dec 2026 starts on Tuesday
    expect(g).toHaveLength(42)
    expect(g[0]).toBe('2026-11-30')
    expect(monthGrid('2026-12-15', 0)[0]).toBe('2026-11-29')
  })
  it('shifts months across years', () => {
    expect(shiftMonth('2026-12-15', 1)).toBe('2027-01-01')
    expect(shiftMonth('2026-01-31', -1)).toBe('2025-12-01')
  })
})
