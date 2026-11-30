import { z } from 'zod'

/**
 * Public (browser-safe) configuration only.
 * NEVER add the Supabase service-role / secret key here — anything prefixed VITE_ is shipped to browsers.
 */
const envSchema = z.object({
  VITE_SUPABASE_URL: z.url({
    message: 'must be the Supabase project URL, e.g. https://xyz.supabase.co',
  }),
  VITE_SUPABASE_PUBLISHABLE_KEY: z
    .string()
    .min(20, { message: 'must be the Supabase publishable (or legacy anon) key' })
    .refine((key) => !key.startsWith('sb_secret_'), {
      message:
        'is a SECRET key. Use the publishable key instead — secret keys must never reach the browser',
    }),
  /** Public VAPID key for Web Push (optional; push is disabled without it). Never the private key. */
  VITE_VAPID_PUBLIC_KEY: z
    .string()
    .regex(/^[A-Za-z0-9_-]{80,100}$/, { message: 'must be a base64url VAPID public key' })
    .optional(),
})

export type PublicEnv = z.infer<typeof envSchema>

export type EnvResult = { ok: true; env: PublicEnv } | { ok: false; problems: string[] }

export function parseEnv(source: Record<string, unknown>): EnvResult {
  const result = envSchema.safeParse(source)
  if (result.success) return { ok: true, env: result.data }
  return {
    ok: false,
    problems: result.error.issues.map((issue) => `${issue.path.join('.')} ${issue.message}`),
  }
}

export const envResult = parseEnv(import.meta.env)

if (!envResult.ok) {
  console.error(
    '[Project Ascend] Supabase is not configured. Copy .env.example to .env.local and fill it in.\n' +
      envResult.problems.join('\n'),
  )
}
