import { describe, expect, it } from 'vitest'
import {
  addDays,
  msSinceLocalMidnight,
  dayOfWeek,
  relativeDateLabel,
  startOfWeek,
  todayInTimezone,
  weekDays,
  utcToZonedInput,
  zonedTimeToUtc,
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

describe('zonedTimeToUtc / utcToZonedInput', () => {
  it('converts wall time in a fixed-offset zone', () => {
    expect(zonedTimeToUtc('2026-12-01T09:30', 'Asia/Dhaka').toISOString()).toBe(
      '2026-12-01T03:30:00.000Z',
    )
    expect(zonedTimeToUtc('2026-12-01T09:30', 'UTC').toISOString()).toBe('2026-12-01T09:30:00.000Z')
  })
  it('handles DST in New York (summer vs winter offset)', () => {
    expect(zonedTimeToUtc('2026-07-01T09:00', 'America/New_York').toISOString()).toBe(
      '2026-07-01T13:00:00.000Z',
    )
    expect(zonedTimeToUtc('2026-12-01T09:00', 'America/New_York').toISOString()).toBe(
      '2026-12-01T14:00:00.000Z',
    )
  })
  it('a time skipped by spring-forward resolves after the jump', () => {
    // 8 Mar 2026: 02:00 → 03:00 in New York; 02:30 does not exist
    const d = zonedTimeToUtc('2026-03-08T02:30', 'America/New_York')
    expect(utcToZonedInput(d, 'America/New_York')).toBe('2026-03-08T03:30')
  })
  it('an ambiguous fall-back time picks the first occurrence', () => {
    // 1 Nov 2026: 01:30 happens twice in New York; first is EDT (UTC-4)
    expect(zonedTimeToUtc('2026-11-01T01:30', 'America/New_York').toISOString()).toBe(
      '2026-11-01T05:30:00.000Z',
    )
  })
  it('round-trips', () => {
    for (const tz of ['UTC', 'Asia/Dhaka', 'America/New_York', 'Europe/London', 'Asia/Kolkata']) {
      expect(utcToZonedInput(zonedTimeToUtc('2026-06-15T18:45', tz), tz)).toBe('2026-06-15T18:45')
    }
  })
})
