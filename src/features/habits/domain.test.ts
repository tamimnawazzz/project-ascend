import { describe, expect, it } from 'vitest'
import { addDays } from '@/lib/dates'
import { habitStats, isScheduled, recentDays, type HabitLike } from './domain'

const today = '2026-11-30' // Monday
const daily: HabitLike = { schedule: 'daily', weekdays: [], createdDay: '2026-10-01' }
const mwf: HabitLike = { schedule: 'weekdays', weekdays: [1, 3, 5], createdDay: '2026-10-01' }
const days = (...offsets: number[]) => new Set(offsets.map((o) => addDays(today, o)))

describe('isScheduled', () => {
  it('daily and selected weekdays', () => {
    expect(isScheduled(daily, today)).toBe(true)
    expect(isScheduled(mwf, today)).toBe(true) // Monday
    expect(isScheduled(mwf, '2026-12-01')).toBe(false) // Tuesday
  })
})

describe('habitStats', () => {
  it('counts consecutive days including today', () => {
    expect(habitStats(daily, days(0, -1, -2), today).current).toBe(3)
  })

  it('today not yet done does not break the streak', () => {
    const s = habitStats(daily, days(-1, -2), today)
    expect(s.current).toBe(2)
    expect(s.doneToday).toBe(false)
  })

  it('a missed day breaks the streak', () => {
    expect(habitStats(daily, days(0, -2, -3), today).current).toBe(1)
  })

  it('only scheduled days count (Mon/Wed/Fri)', () => {
    // Mon 30, Fri 27, Wed 25, Mon 23 done; Tue/Thu/weekend are not scheduled
    expect(habitStats(mwf, days(0, -3, -5, -7), today).current).toBe(4)
    // Missing Wed 25 breaks it
    expect(habitStats(mwf, days(0, -3, -7), today).current).toBe(2)
  })

  it('longest streak over history', () => {
    const done = days(-20, -19, -18, -17, -10, -9, 0)
    const s = habitStats(daily, done, today)
    expect(s.longest).toBe(4)
    expect(s.current).toBe(1)
  })

  it('days before the habit existed do not count', () => {
    const h = { ...daily, createdDay: addDays(today, -2) }
    const s = habitStats(h, days(0, -1, -2), today)
    expect(s.current).toBe(3)
    expect(s.rate).toBe(1)
  })

  it('completion rate over scheduled days, today only once done', () => {
    const h = { ...daily, createdDay: addDays(today, -3) } // 4 days incl. today
    expect(habitStats(h, days(-1, -3), today).rate).toBe(2 / 3) // today open → 3 scheduled
    expect(habitStats(h, days(0, -1, -3), today).rate).toBe(3 / 4)
    expect(habitStats({ ...h, createdDay: today }, new Set(), today).rate).toBeNull()
  })
})

describe('recentDays', () => {
  it('returns the last 7 days oldest first with schedule and completion', () => {
    const cells = recentDays(mwf, days(0, -3), today)
    expect(cells).toHaveLength(7)
    expect(cells[6]).toMatchObject({ day: today, scheduled: true, done: true })
    expect(cells[5]).toMatchObject({ day: addDays(today, -1), scheduled: false }) // Sunday
    expect(cells[3]).toMatchObject({ day: addDays(today, -3), scheduled: true, done: true }) // Friday
  })
})
