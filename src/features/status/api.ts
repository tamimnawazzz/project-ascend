import { useQuery } from '@tanstack/react-query'
import { getSupabase } from '@/lib/supabase'
import { unwrap } from '@/lib/errors'
import type { DateKey } from '@/lib/dates'
import type { RankTier } from './progression'

export interface ChallengeStatus {
  code: string
  period: 'daily' | 'weekly'
  title: string
  description: string
  progress: number
  target: number
  completed_at: string | null
  xp: number
}

export interface AchievementStatus {
  code: string
  title: string
  description: string
  icon: string
  metric: string
  threshold: number
  unlocked_at: string | null
}

export interface StatusOverview {
  total_xp: number
  level: number
  level_start_xp: number
  next_level_xp: number
  rank: RankTier
  next_rank: RankTier | null
  lifetime_focus_seconds: number
  challenges: ChallengeStatus[]
  achievements: AchievementStatus[]
  recent_xp: { event_type: string; amount: number; created_at: string }[]
  week_start: DateKey
  today: DateKey
}

/** Evaluates quests/achievements on the server, then returns the player's status. */
export function useStatus() {
  return useQuery({
    queryKey: ['status'],
    queryFn: async () =>
      unwrap(await getSupabase().rpc('status_overview')) as unknown as StatusOverview,
    staleTime: 10_000,
  })
}
