import { describe, expect, it } from 'vitest'
import {
  addDays,
  msSinceLocalMidnight,
  dayOfWeek,
  relativeDateLabel,
  startOfWeek,
  todayInTimezone,
  weekDays,
} from './dates'

describe('todayInTimezone', () => {
  // 2026-11-29 20:30 UTC
  const instant = new Date(Date.UTC(2026, 10, 29, 20, 30))
  it('uses the given timezone, not the device', () => {
    expect(todayInTimezone('UTC', instant)).toBe('2026-11-29')
    expect(todayInTimezone('Asia/Dhaka', instant)).toBe('2026-11-30') // UTC+6
    expect(todayInTimezone('America/Los_Angeles', instant)).toBe('2026-11-29')
  })
})

describe('addDays', () => {
  it('crosses month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29')
  })
  it('is unaffected by DST changes', () => {
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29')
    expect(addDays('2026-11-01', 1)).toBe('2026-11-02')
  })
})

describe('weeks', () => {
  it('knows the weekday', () => {
    expect(dayOfWeek('2026-11-30')).toBe(1) // Monday
  })
  it('finds the start of week for Monday and Sunday starts', () => {
    expect(startOfWeek('2026-12-03', 1)).toBe('2026-11-30')
    expect(startOfWeek('2026-12-03', 0)).toBe('2026-11-29')
    expect(startOfWeek('2026-11-30', 1)).toBe('2026-11-30')
    expect(startOfWeek('2026-11-29', 1)).toBe('2026-11-23') // Sunday belongs to previous Mon-week
  })
  it('lists seven days', () => {
    const days = weekDays('2026-12-03', 1)
    expect(days).toHaveLength(7)
    expect(days[0]).toBe('2026-11-30')
    expect(days[6]).toBe('2026-12-06')
  })
})

describe('relativeDateLabel', () => {
  it('labels nearby days', () => {
    expect(relativeDateLabel('2026-11-30', '2026-11-30')).toBe('Today')
    expect(relativeDateLabel('2026-12-01', '2026-11-30')).toBe('Tomorrow')
    expect(relativeDateLabel('2026-11-29', '2026-11-30')).toBe('Yesterday')
  })
})

describe('msSinceLocalMidnight', () => {
  it('measures from midnight in the given timezone', () => {
    const instant = Date.UTC(2026, 10, 29, 20, 30, 15) // 20:30:15 UTC = 02:30:15 in Dhaka
    expect(msSinceLocalMidnight('UTC', instant)).toBe(((20 * 60 + 30) * 60 + 15) * 1000)
    expect(msSinceLocalMidnight('Asia/Dhaka', instant)).toBe(((2 * 60 + 30) * 60 + 15) * 1000)
  })
})
