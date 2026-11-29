/**
 * Level and rank maths — mirrors public.level_for_xp / rank_for_xp exactly (same rounding),
 * tested against the same fixtures as supabase/tests/phase4_progression.test.sql.
 * The server is authoritative; this is for display only.
 */
export interface LevelConfig {
  base: number
  exponent: number
}

export const DEFAULT_LEVEL_CONFIG: LevelConfig = { base: 100, exponent: 1.5 }

export interface LevelInfo {
  level: number
  levelStartXp: number
  nextLevelXp: number
  /** XP earned inside the current level */
  xpIntoLevel: number
  /** XP needed to complete the current level */
  xpForLevel: number
  /** 0–1 progress towards the next level */
  progress: number
}

/** XP needed to go from `level` to `level + 1`. */
export function stepXp(level: number, cfg: LevelConfig = DEFAULT_LEVEL_CONFIG): number {
  return Math.round(cfg.base * level ** cfg.exponent)
}

export function levelInfo(xp: number, cfg: LevelConfig = DEFAULT_LEVEL_CONFIG): LevelInfo {
  const total = Math.max(0, xp)
  let level = 1
  let start = 0
  while (level < 1000 && start + stepXp(level, cfg) <= total) {
    start += stepXp(level, cfg)
    level += 1
  }
  const step = stepXp(level, cfg)
  return {
    level,
    levelStartXp: start,
    nextLevelXp: start + step,
    xpIntoLevel: total - start,
    xpForLevel: step,
    progress: step > 0 ? (total - start) / step : 0,
  }
}

export interface RankTier {
  rank: string
  min_xp: number
  title: string
  sort_order: number
}

export const DEFAULT_RANKS: RankTier[] = [
  { rank: 'E', min_xp: 0, title: 'Initiate', sort_order: 1 },
  { rank: 'D', min_xp: 1000, title: 'Apprentice', sort_order: 2 },
  { rank: 'C', min_xp: 3000, title: 'Adept', sort_order: 3 },
  { rank: 'B', min_xp: 7000, title: 'Expert', sort_order: 4 },
  { rank: 'A', min_xp: 15000, title: 'Master', sort_order: 5 },
  { rank: 'S', min_xp: 30000, title: 'Legend', sort_order: 6 },
]

export function rankFor(xp: number, tiers: RankTier[] = DEFAULT_RANKS): RankTier {
  const sorted = [...tiers].sort((a, b) => a.min_xp - b.min_xp)
  let current = sorted[0]!
  for (const t of sorted) if (Math.max(0, xp) >= t.min_xp) current = t
  return current
}

export function nextRank(xp: number, tiers: RankTier[] = DEFAULT_RANKS): RankTier | null {
  return [...tiers].sort((a, b) => a.min_xp - b.min_xp).find((t) => t.min_xp > xp) ?? null
}
