/**
 * Date ranges for analytics and their "previous equivalent period" for comparisons.
 * Pure functions on date keys (YYYY-MM-DD in the user's timezone) — unit tested.
 *
 * Incomplete periods compare like-for-like (PRD ANLY-4): on 10 March, "This month" is
 * 1–10 March and is compared with 1–10 February, not all of February.
 */
import { addDays, startOfWeek, type DateKey } from '@/lib/dates'

export type RangePreset =
  'last7' | 'last30' | 'thisWeek' | 'lastWeek' | 'thisMonth' | 'lastMonth' | 'custom' | 'all'

export const PRESET_LABELS: Record<RangePreset, string> = {
  last7: 'Last 7 days',
  last30: 'Last 30 days',
  thisWeek: 'This week',
  lastWeek: 'Last week',
  thisMonth: 'This month',
  lastMonth: 'Last month',
  custom: 'Custom range',
  all: 'All time',
}

export interface DateRange {
  from: DateKey
  to: DateKey
}

export interface ResolvedRange extends DateRange {
  preset: RangePreset
  /** The equivalent earlier period, or null when comparison makes no sense (all time). */
  previous: DateRange | null
  /** True while the period is still running (this week / this month). */
  inProgress: boolean
}

export function daysInRange(r: DateRange): number {
  return (Date.parse(`${r.to}T00:00:00Z`) - Date.parse(`${r.from}T00:00:00Z`)) / 86_400_000 + 1
}

function monthStart(key: DateKey): DateKey {
  return `${key.slice(0, 7)}-01`
}

function addMonths(key: DateKey, n: number): DateKey {
  const [y, m] = key.split('-').map(Number) as [number, number]
  const d = new Date(Date.UTC(y, m - 1 + n, 1))
  return d.toISOString().slice(0, 10)
}

function monthEnd(key: DateKey): DateKey {
  return addDays(addMonths(monthStart(key), 1), -1)
}

/** Same number of days immediately before `r`. */
function shiftBack(r: DateRange): DateRange {
  const n = daysInRange(r)
  return { from: addDays(r.from, -n), to: addDays(r.from, -1) }
}

export function resolveRange(
  preset: RangePreset,
  today: DateKey,
  weekStart: number,
  opts: { custom?: DateRange; firstDay?: DateKey | null } = {},
): ResolvedRange {
  switch (preset) {
    case 'last7':
    case 'last30': {
      const n = preset === 'last7' ? 7 : 30
      const r = { from: addDays(today, -(n - 1)), to: today }
      return { preset, ...r, previous: shiftBack(r), inProgress: false }
    }
    case 'thisWeek': {
      const from = startOfWeek(today, weekStart)
      const elapsed = daysInRange({ from, to: today })
      const prevFrom = addDays(from, -7)
      return {
        preset,
        from,
        to: today,
        previous: { from: prevFrom, to: addDays(prevFrom, elapsed - 1) },
        inProgress: true,
      }
    }
    case 'lastWeek': {
      const from = addDays(startOfWeek(today, weekStart), -7)
      const r = { from, to: addDays(from, 6) }
      return { preset, ...r, previous: shiftBack(r), inProgress: false }
    }
    case 'thisMonth': {
      const from = monthStart(today)
      const elapsed = daysInRange({ from, to: today })
      const prevFrom = addMonths(from, -1)
      const prevEnd = monthEnd(prevFrom)
      const prevTo = addDays(prevFrom, elapsed - 1)
      return {
        preset,
        from,
        to: today,
        // On 31 March the previous period is all of February, never spilling into March.
        previous: { from: prevFrom, to: prevTo < prevEnd ? prevTo : prevEnd },
        inProgress: true,
      }
    }
    case 'lastMonth': {
      const from = addMonths(monthStart(today), -1)
      const prevFrom = addMonths(from, -1)
      return {
        preset,
        from,
        to: monthEnd(from),
        previous: { from: prevFrom, to: monthEnd(prevFrom) },
        inProgress: false,
      }
    }
    case 'custom': {
      const c = opts.custom ?? { from: addDays(today, -6), to: today }
      const r = c.from <= c.to ? c : { from: c.to, to: c.from }
      return { preset, ...r, previous: shiftBack(r), inProgress: r.to >= today }
    }
    case 'all': {
      const from = opts.firstDay && opts.firstDay <= today ? opts.firstDay : today
      return { preset, from, to: today, previous: null, inProgress: true }
    }
  }
}

/** Percent change from previous to current; null when there is no meaningful baseline. */
export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null
  return Math.round(((current - previous) / previous) * 100)
}

/** Best bucket size for a range so charts stay readable. */
export function bucketFor(r: DateRange): 'day' | 'week' | 'month' {
  const n = daysInRange(r)
  if (n <= 62) return 'day'
  if (n <= 366) return 'week'
  return 'month'
}
