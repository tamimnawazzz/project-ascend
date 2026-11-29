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
    rpc: vi.fn().mockResolvedValue({ data: 0, error: null }),
  }
}
