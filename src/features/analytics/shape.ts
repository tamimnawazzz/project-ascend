/**
 * Shapes analytics results for charts — pure functions, unit tested.
 */
import { formatDateKey, type DateKey } from '@/lib/dates'
import type { Goal, Project, Task } from '@/lib/types'
import type { BreakdownRow, SeriesPoint } from './api'

export function bucketLabel(day: DateKey, bucket: 'day' | 'week' | 'month', short = true): string {
  if (bucket === 'month') {
    // "Nov ’25" (short) — never "Nov 25", which reads as a date.
    if (!short) return formatDateKey(day, { month: 'long', year: 'numeric' })
    return `${formatDateKey(day, { month: 'short' })} ’${day.slice(2, 4)}`
  }
  if (bucket === 'week') return formatDateKey(day, { day: 'numeric', month: 'short' })
  return short
    ? formatDateKey(day, { day: 'numeric', month: 'short' })
    : formatDateKey(day, { weekday: 'short', day: 'numeric', month: 'short' })
}

/**
 * Bars for the current period, with the previous period aligned by position
 * (day 1 vs day 1) when provided.
 */
export function alignSeries(
  current: SeriesPoint[],
  previous: SeriesPoint[] | undefined,
  bucket: 'day' | 'week' | 'month',
) {
  return current.map((p, i) => ({
    label: bucketLabel(p.bucket_start, bucket),
    title:
      bucket === 'week'
        ? `Week of ${bucketLabel(p.bucket_start, 'week')}`
        : bucketLabel(p.bucket_start, bucket, false),
    value: p.focus_seconds,
    previous: previous ? (previous[i]?.focus_seconds ?? 0) : undefined,
  }))
}

const SLOTS = 8

/**
 * Colour per goal that follows the ENTITY, not its rank (dataviz rule): goals get slots in a
 * stable order (creation time), so filtering never repaints a goal. Beyond 8 goals the rest
 * share the "other" colour.
 */
export function goalColors(goals: Goal[]): Map<string, string> {
  const ordered = [...goals].sort(
    (a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id),
  )
  return new Map(
    ordered.map((g, i) => [g.id, i < SLOTS ? `var(--viz-${i + 1})` : 'var(--viz-other)']),
  )
}

/** Donut slices: top goals by time, the rest folded into "Other"; unassigned shown separately. */
export function goalSlices(rows: BreakdownRow[], goals: Goal[], maxSlices = 6) {
  const colors = goalColors(goals)
  const byId = new Map(goals.map((g) => [g.id, g]))
  const assigned = rows.filter((r) => r.id && r.focus_seconds > 0)
  const top = assigned.slice(0, maxSlices)
  const rest = assigned.slice(maxSlices)
  const slices = top.map((r) => ({
    key: r.id!,
    label: byId.get(r.id!)?.title ?? 'Deleted goal',
    value: r.focus_seconds,
    color: colors.get(r.id!) ?? 'var(--viz-other)',
  }))
  const restTotal = rest.reduce((s, r) => s + r.focus_seconds, 0)
  if (restTotal > 0)
    slices.push({ key: 'other', label: 'Other goals', value: restTotal, color: 'var(--viz-other)' })
  const none = rows.find((r) => r.id === null)?.focus_seconds ?? 0
  if (none > 0)
    slices.push({ key: 'none', label: 'No goal', value: none, color: 'var(--viz-none)' })
  return slices
}

export function namedRows(
  rows: BreakdownRow[],
  lookup: Map<string, Goal | Project | Task>,
  noneLabel: string,
  limit = 10,
) {
  return rows.slice(0, limit).map((r) => ({
    key: r.id ?? 'none',
    label: r.id ? (lookup.get(r.id)?.title ?? 'Deleted') : noneLabel,
    value: r.focus_seconds,
    sessions: r.sessions,
  }))
}

/** Axis ticks in hours (or minutes when small). */
export function durationTick(seconds: number): string {
  if (seconds === 0) return '0'
  if (seconds < 3600) return `${Math.round(seconds / 60)}m`
  const h = seconds / 3600
  return `${Number.isInteger(h) ? h : h.toFixed(1)}h`
}

/** Level 0–4 for a day's focus, relative to the user's own busiest day (quantised). */
export function heatLevel(seconds: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (seconds < 60 || max <= 0) return 0
  const r = seconds / max
  if (r <= 0.25) return 1
  if (r <= 0.5) return 2
  if (r <= 0.75) return 3
  return 4
}

const TICK_STEPS = [60, 300, 600, 900, 1800, 3600, 7200, 10800, 18000, 36000, 72000, 180000, 360000]

/** Round y-axis ticks for durations: 0, 30m, 1h, … with at most ~5 intervals. */
export function niceDurationTicks(maxSeconds: number): number[] {
  if (maxSeconds <= 0) return [0, 1800]
  const step = TICK_STEPS.find((s) => maxSeconds / s <= 5) ?? TICK_STEPS[TICK_STEPS.length - 1]!
  const top = Math.ceil(maxSeconds / step) * step
  return Array.from({ length: top / step + 1 }, (_, i) => i * step)
}
