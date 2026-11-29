import { describe, expect, it } from 'vitest'
import { levelInfo, nextRank, rankFor, stepXp } from './progression'

// Same fixtures as supabase/tests/phase4_progression.test.sql
describe('levelInfo', () => {
  it.each([
    [0, 1, 0, 100],
    [99, 1, 0, 100],
    [100, 2, 100, 383],
    [382, 2, 100, 383],
    [383, 3, 383, 903],
    [902, 3, 383, 903],
    [903, 4, 903, 1703],
    [1703, 5, 1703, 2821],
    [2820, 5, 1703, 2821],
    [2821, 6, 2821, 4291],
  ])('%i XP → level %i (%i–%i)', (xp, level, start, next) => {
    const info = levelInfo(xp)
    expect([info.level, info.levelStartXp, info.nextLevelXp]).toEqual([level, start, next])
  })

  it('XP to the next level is 100 × level^1.5', () => {
    expect(stepXp(1)).toBe(100)
    expect(stepXp(2)).toBe(283)
    expect(stepXp(4)).toBe(800)
  })

  it('reports progress inside the level', () => {
    const info = levelInfo(241) // level 2: 100 → 383
    expect(info.xpIntoLevel).toBe(141)
    expect(info.xpForLevel).toBe(283)
    expect(info.progress).toBeCloseTo(141 / 283)
  })

  it('negative XP is level 1', () => {
    expect(levelInfo(-10).level).toBe(1)
  })

  it('honours a different configuration', () => {
    expect(levelInfo(199, { base: 200, exponent: 1.5 }).level).toBe(1)
    expect(levelInfo(200, { base: 200, exponent: 1.5 }).level).toBe(2)
  })
})

describe('ranks', () => {
  it.each([
    [0, 'E'],
    [999, 'E'],
    [1000, 'D'],
    [2999, 'D'],
    [3000, 'C'],
    [6999, 'C'],
    [7000, 'B'],
    [14999, 'B'],
    [15000, 'A'],
    [29999, 'A'],
    [30000, 'S'],
    [1_000_000, 'S'],
  ])('%i XP → rank %s', (xp, rank) => {
    expect(rankFor(xp).rank).toBe(rank)
  })

  it('next rank', () => {
    expect(nextRank(500)?.rank).toBe('D')
    expect(nextRank(30000)).toBeNull()
  })
})
