import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { envResult } from './env'

export class SupabaseConfigError extends Error {
  constructor(problems: string[]) {
    super(`Supabase is not configured: ${problems.join('; ')}`)
    this.name = 'SupabaseConfigError'
  }
}

let client: SupabaseClient | null = null

export const isSupabaseConfigured = envResult.ok

/** Returns the shared Supabase client. Throws SupabaseConfigError if env vars are missing/invalid. */
export function getSupabase(): SupabaseClient {
  if (!envResult.ok) throw new SupabaseConfigError(envResult.problems)
  client ??= createClient(
    envResult.env.VITE_SUPABASE_URL,
    envResult.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
    },
  )
  return client
}
