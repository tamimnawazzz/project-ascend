import { describe, expect, it } from 'vitest'
import { bucketFor, daysInRange, percentChange, resolveRange } from './periods'

const MON = 1

describe('resolveRange', () => {
  it('last 7 days compares with the 7 days before', () => {
    const r = resolveRange('last7', '2026-11-30', MON)
    expect(r).toMatchObject({ from: '2026-11-24', to: '2026-11-30' })
    expect(r.previous).toEqual({ from: '2026-11-17', to: '2026-11-23' })
  })

  it('last 30 days', () => {
    const r = resolveRange('last30', '2026-11-30', MON)
    expect(daysInRange(r)).toBe(30)
    expect(daysInRange(r.previous!)).toBe(30)
    expect(r.previous!.to).toBe('2026-10-31')
  })

  it('this week (in progress) compares with the same weekdays of last week', () => {
    // Thursday 3 Dec 2026, weeks start Monday
    const r = resolveRange('thisWeek', '2026-12-03', MON)
    expect(r).toMatchObject({ from: '2026-11-30', to: '2026-12-03', inProgress: true })
    expect(r.previous).toEqual({ from: '2026-11-23', to: '2026-11-26' })
  })

  it('respects a Sunday week start', () => {
    const r = resolveRange('thisWeek', '2026-12-03', 0)
    expect(r.from).toBe('2026-11-29')
  })

  it('last week is a full week compared with the week before', () => {
    const r = resolveRange('lastWeek', '2026-12-03', MON)
    expect(r).toMatchObject({ from: '2026-11-23', to: '2026-11-29', inProgress: false })
    expect(r.previous).toEqual({ from: '2026-11-16', to: '2026-11-22' })
  })

  it('this month on the 10th compares with the first 10 days of last month', () => {
    const r = resolveRange('thisMonth', '2026-03-10', MON)
    expect(r).toMatchObject({ from: '2026-03-01', to: '2026-03-10' })
    expect(r.previous).toEqual({ from: '2026-02-01', to: '2026-02-10' })
  })

  it('this month on the 31st never spills past the end of a shorter previous month', () => {
    const r = resolveRange('thisMonth', '2026-03-31', MON)
    expect(r.previous).toEqual({ from: '2026-02-01', to: '2026-02-28' })
    const leap = resolveRange('thisMonth', '2028-03-30', MON)
    expect(leap.previous).toEqual({ from: '2028-02-01', to: '2028-02-29' })
  })

  it('last month across a year boundary', () => {
    const r = resolveRange('lastMonth', '2027-01-15', MON)
    expect(r).toMatchObject({ from: '2026-12-01', to: '2026-12-31' })
    expect(r.previous).toEqual({ from: '2026-11-01', to: '2026-11-30' })
  })

  it('custom range compares with the same length just before, and fixes reversed input', () => {
    const r = resolveRange('custom', '2026-11-30', MON, {
      custom: { from: '2026-11-20', to: '2026-11-11' },
    })
    expect(r).toMatchObject({ from: '2026-11-11', to: '2026-11-20' })
    expect(r.previous).toEqual({ from: '2026-11-01', to: '2026-11-10' })
  })

  it('all time starts at the first focus day and has no comparison', () => {
    const r = resolveRange('all', '2026-11-30', MON, { firstDay: '2026-01-05' })
    expect(r).toMatchObject({ from: '2026-01-05', to: '2026-11-30', previous: null })
    expect(resolveRange('all', '2026-11-30', MON).from).toBe('2026-11-30')
  })
})

describe('percentChange', () => {
  it('computes rounded change', () => {
    expect(percentChange(150, 100)).toBe(50)
    expect(percentChange(50, 100)).toBe(-50)
  })
  it('has no baseline when previous is zero', () => {
    expect(percentChange(10, 0)).toBeNull()
    expect(percentChange(0, 0)).toBe(0)
  })
})

describe('bucketFor', () => {
  it('chooses readable bucket sizes', () => {
    expect(bucketFor({ from: '2026-11-01', to: '2026-11-30' })).toBe('day')
    expect(bucketFor({ from: '2026-01-01', to: '2026-11-30' })).toBe('week')
    expect(bucketFor({ from: '2024-01-01', to: '2026-11-30' })).toBe('month')
  })
})
