import { describe, expect, it } from 'vitest'
import type { Goal } from '@/lib/types'
import {
  alignSeries,
  bucketLabel,
  durationTick,
  goalColors,
  goalSlices,
  heatLevel,
  niceDurationTicks,
} from './shape'

const goal = (id: string, created: string): Goal => ({
  id,
  user_id: 'u',
  title: `Goal ${id}`,
  description: null,
  priority: 'medium',
  status: 'active',
  category: null,
  start_date: null,
  deadline: null,
  progress_mode: 'manual',
  progress: 0,
  completed_at: null,
  created_at: created,
  updated_at: created,
})

describe('alignSeries', () => {
  it('aligns the previous period by position', () => {
    const cur = [
      { bucket_start: '2026-11-01', focus_seconds: 60, sessions: 1 },
      { bucket_start: '2026-11-02', focus_seconds: 120, sessions: 1 },
    ]
    const prev = [{ bucket_start: '2026-10-01', focus_seconds: 30, sessions: 1 }]
    const rows = alignSeries(cur, prev, 'day')
    expect(rows.map((r) => [r.value, r.previous])).toEqual([
      [60, 30],
      [120, 0],
    ])
    expect(alignSeries(cur, undefined, 'day')[0]!.previous).toBeUndefined()
  })
})

describe('goalColors', () => {
  it('colour follows the goal, not its rank or the filter', () => {
    const a = goal('a', '2026-01-01')
    const b = goal('b', '2026-02-01')
    const c = goal('c', '2026-03-01')
    const all = goalColors([c, a, b])
    expect(all.get('a')).toBe('var(--viz-1)')
    expect(all.get('b')).toBe('var(--viz-2)')
    expect(all.get('c')).toBe('var(--viz-3)')
  })
  it('folds goals past 8 into the "other" colour (no generated hues)', () => {
    const goals = Array.from({ length: 10 }, (_, i) =>
      goal(`g${i}`, `2026-01-${String(i + 1).padStart(2, '0')}`),
    )
    const colors = goalColors(goals)
    expect(colors.get('g7')).toBe('var(--viz-8)')
    expect(colors.get('g8')).toBe('var(--viz-other)')
  })
})

describe('goalSlices', () => {
  it('keeps top goals, folds the rest into Other and shows unassigned time', () => {
    const goals = ['a', 'b', 'c'].map((id, i) => goal(id, `2026-0${i + 1}-01`))
    const slices = goalSlices(
      [
        { id: 'b', focus_seconds: 300, sessions: 1 },
        { id: 'a', focus_seconds: 200, sessions: 1 },
        { id: 'c', focus_seconds: 100, sessions: 1 },
        { id: null, focus_seconds: 50, sessions: 1 },
      ],
      goals,
      2,
    )
    expect(slices.map((s) => [s.key, s.value])).toEqual([
      ['b', 300],
      ['a', 200],
      ['other', 100],
      ['none', 50],
    ])
    expect(slices[0]!.color).toBe('var(--viz-2)') // b keeps its own colour even when ranked first
  })
})

describe('heatLevel', () => {
  it('quantises relative to the busiest day; under a minute is empty', () => {
    expect(heatLevel(30, 3600)).toBe(0)
    expect(heatLevel(600, 3600)).toBe(1)
    expect(heatLevel(1800, 3600)).toBe(2)
    expect(heatLevel(2700, 3600)).toBe(3)
    expect(heatLevel(3600, 3600)).toBe(4)
    expect(heatLevel(100, 0)).toBe(0)
  })
})

describe('durationTick', () => {
  it('labels axis ticks in minutes or hours', () => {
    expect(durationTick(0)).toBe('0')
    expect(durationTick(1800)).toBe('30m')
    expect(durationTick(3600)).toBe('1h')
    expect(durationTick(5400)).toBe('1.5h')
  })
})

describe('niceDurationTicks', () => {
  it('uses round steps', () => {
    expect(niceDurationTicks(3.3 * 3600)).toEqual([0, 3600, 7200, 10800, 14400])
    expect(niceDurationTicks(50 * 60)).toEqual([0, 600, 1200, 1800, 2400, 3000])
    expect(niceDurationTicks(16.7 * 3600)).toEqual([0, 18000, 36000, 54000, 72000])
    expect(niceDurationTicks(0)).toEqual([0, 1800])
  })
})

describe('bucketLabel', () => {
  it('month labels show an apostrophe year so they never read as a date', () => {
    expect(bucketLabel('2025-11-01', 'month')).toMatch(/’25$/)
    expect(bucketLabel('2025-11-01', 'month', false)).toMatch(/2025/)
  })
})
