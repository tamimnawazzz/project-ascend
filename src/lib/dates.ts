/**
 * Calendar-date helpers. A "date key" is an ISO 'YYYY-MM-DD' string, matching Postgres `date`.
 * All "today" logic uses the user's profile timezone, never the device's.
 */
export type DateKey = string

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/

export function isDateKey(value: string): value is DateKey {
  return DATE_KEY.test(value)
}

/** Today's date in the given IANA timezone. */
export function todayInTimezone(timezone: string, now: Date = new Date()): DateKey {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

function toUtcDate(key: DateKey): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(Date.UTC(y!, m! - 1, d!))
}

function fromUtcDate(date: Date): DateKey {
  return date.toISOString().slice(0, 10)
}

export function addDays(key: DateKey, days: number): DateKey {
  const d = toUtcDate(key)
  d.setUTCDate(d.getUTCDate() + days)
  return fromUtcDate(d)
}

/** 0 = Sunday … 6 = Saturday */
export function dayOfWeek(key: DateKey): number {
  return toUtcDate(key).getUTCDay()
}

/** First day of the week containing `key`, given the user's week start (0 = Sunday). */
export function startOfWeek(key: DateKey, weekStart: number): DateKey {
  const diff = (dayOfWeek(key) - weekStart + 7) % 7
  return addDays(key, -diff)
}

export function weekDays(key: DateKey, weekStart: number): DateKey[] {
  const start = startOfWeek(key, weekStart)
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

export function compareDateKeys(a: DateKey, b: DateKey): number {
  return a < b ? -1 : a > b ? 1 : 0
}

export function formatDateKey(
  key: DateKey,
  options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' },
): string {
  return new Intl.DateTimeFormat(undefined, { ...options, timeZone: 'UTC' }).format(toUtcDate(key))
}

/** "Today", "Tomorrow", "Yesterday", weekday within the week, otherwise a short date. */
export function relativeDateLabel(key: DateKey, today: DateKey): string {
  const diff = Math.round((toUtcDate(key).getTime() - toUtcDate(today).getTime()) / 86_400_000)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  if (diff > 1 && diff < 7) return formatDateKey(key, { weekday: 'long' })
  const sameYear = key.slice(0, 4) === today.slice(0, 4)
  return formatDateKey(key, sameYear ? { day: 'numeric', month: 'short' } : { dateStyle: 'medium' })
}

export const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const

export function listTimezones(): string[] {
  try {
    return Intl.supportedValuesOf('timeZone')
  } catch {
    return ['UTC']
  }
}

export function deviceTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
}

/** Milliseconds elapsed since local midnight in the given timezone. */
export function msSinceLocalMidnight(timezone: string, nowMs: number = Date.now()): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(nowMs))
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0)
  return ((get('hour') * 60 + get('minute')) * 60 + get('second')) * 1000 + (nowMs % 1000)
}
