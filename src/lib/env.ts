/**
 * Public (browser-safe) configuration only.
 * NEVER add the Supabase service-role / secret key here — anything prefixed VITE_ is shipped to browsers.
 *
 * Checked by hand rather than with Zod so the schema library stays out of the first page load.
 */
export interface PublicEnv {
  VITE_SUPABASE_URL: string
  VITE_SUPABASE_PUBLISHABLE_KEY: string
  /** Public VAPID key for Web Push (optional; push is disabled without it). Never the private key. */
  VITE_VAPID_PUBLIC_KEY?: string
}

export type EnvResult = { ok: true; env: PublicEnv } | { ok: false; problems: string[] }

function isHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false
  try {
    const u = new URL(value)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

export function parseEnv(source: Record<string, unknown>): EnvResult {
  const problems: string[] = []
  const url = source.VITE_SUPABASE_URL
  const key = source.VITE_SUPABASE_PUBLISHABLE_KEY
  const vapid = source.VITE_VAPID_PUBLIC_KEY

  if (!isHttpUrl(url))
    problems.push(
      'VITE_SUPABASE_URL must be the Supabase project URL, e.g. https://xyz.supabase.co',
    )
  if (typeof key !== 'string' || key.length < 20)
    problems.push(
      'VITE_SUPABASE_PUBLISHABLE_KEY must be the Supabase publishable (or legacy anon) key',
    )
  else if (key.startsWith('sb_secret_'))
    problems.push(
      'VITE_SUPABASE_PUBLISHABLE_KEY is a SECRET key. Use the publishable key instead — secret keys must never reach the browser',
    )
  if (vapid !== undefined && (typeof vapid !== 'string' || !/^[A-Za-z0-9_-]{80,100}$/.test(vapid)))
    problems.push('VITE_VAPID_PUBLIC_KEY must be a base64url VAPID public key')

  if (problems.length > 0) return { ok: false, problems }
  return {
    ok: true,
    env: {
      VITE_SUPABASE_URL: url as string,
      VITE_SUPABASE_PUBLISHABLE_KEY: key as string,
      ...(vapid !== undefined ? { VITE_VAPID_PUBLIC_KEY: vapid as string } : {}),
    },
  }
}

export const envResult = parseEnv(import.meta.env)

if (!envResult.ok) {
  console.error(
    '[Project Ascend] Supabase is not configured. Copy .env.example to .env.local and fill it in.\n' +
      envResult.problems.join('\n'),
  )
}
