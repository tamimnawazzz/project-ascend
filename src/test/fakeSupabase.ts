/**
 * Minimal in-memory stand-in for the Supabase client, for component/route tests only.
 * Every query resolves to an empty list (or a fake profile for `.single()` on profiles).
 * Real database behaviour is covered by the pgTAP tests in supabase/tests.
 */
import { vi } from 'vitest'

export const fakeUser = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'tester@example.com',
}

export const fakeProfile = {
  id: fakeUser.id,
  display_name: 'Tester',
  timezone: 'UTC',
  week_start: 1,
  onboarding_done: false,
  created_at: '2026-11-30T00:00:00Z',
  updated_at: '2026-11-30T00:00:00Z',
}

type Result = { data: unknown; error: null }

/** Realistic empty results for RPCs whose shape the UI depends on. */
const RPC_RESULTS: Record<string, unknown> = {
  status_overview: {
    total_xp: 0,
    level: 1,
    level_start_xp: 0,
    next_level_xp: 100,
    rank: { rank: 'E', min_xp: 0, title: 'Initiate', sort_order: 1 },
    next_rank: { rank: 'D', min_xp: 1000, title: 'Apprentice', sort_order: 2 },
    lifetime_focus_seconds: 0,
    challenges: [],
    achievements: [],
    recent_xp: [],
    week_start: '2026-11-30',
    today: '2026-11-30',
  },
  focus_get_active: {
    applied: true,
    server_now: '2026-11-30T10:00:00Z',
    session: null,
    segments: [],
  },
  analytics_series: [],
  analytics_breakdown: [],
  analytics_summary: {
    total_seconds: 0,
    sessions: 0,
    active_days: 0,
    best_day: null,
    longest_session_seconds: 0,
  },
  analytics_records: {
    total_seconds: 0,
    total_sessions: 0,
    first_day: null,
    active_days: 0,
    best_day: null,
    longest_session: null,
    current_streak: 0,
    longest_streak: 0,
  },
  focus_daily_totals: [],
  sync_notifications: { unread: 0 },
}

function query(table: string) {
  let single = false
  const result = (): Result => {
    if (single) return { data: table === 'profiles' ? fakeProfile : null, error: null }
    return { data: [], error: null }
  }
  const builder: Record<string, unknown> = {}
  const chain = new Proxy(builder, {
    get(_t, prop: string) {
      if (prop === 'then') {
        return (resolve: (r: Result) => unknown) => Promise.resolve(result()).then(resolve)
      }
      if (prop === 'single' || prop === 'maybeSingle') {
        return () => {
          single = true
          return chain
        }
      }
      return () => chain
    },
  })
  return chain
}

export function createFakeSupabase(signedIn: boolean, revoked = false) {
  const session = signedIn ? { user: fakeUser, access_token: 'x' } : null
  return {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session }, error: null }),
      getUser: vi.fn().mockResolvedValue(
        revoked
          ? {
              data: { user: null },
              error: { status: 403, code: 'bad_jwt', message: 'invalid JWT' },
            }
          : { data: { user: session?.user ?? null }, error: null },
      ),
      onAuthStateChange: vi
        .fn()
        .mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } }),
      signOut: vi.fn().mockResolvedValue({ error: null }),
    },
    from: vi.fn((table: string) => query(table)),
    rpc: vi.fn((fn: string) =>
      Promise.resolve({ data: fn in RPC_RESULTS ? RPC_RESULTS[fn] : 0, error: null }),
    ),
  }
}
