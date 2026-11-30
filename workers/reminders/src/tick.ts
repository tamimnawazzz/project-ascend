/**
 * One reminder tick: plan + fire reminders in the database, send Web Push for the claimed
 * batch, report outcomes. Pure of platform globals (fetch and the push builder are injected)
 * so it runs unchanged in the Cloudflare Worker and in the Node integration test.
 *
 * Secrets: the Supabase service-role key and VAPID private key live only in Worker secrets
 * (or a gitignored .dev.vars locally). They are never logged or returned.
 */
import { buildPushPayload as defaultBuild } from '@block65/webcrypto-web-push'

export interface Env {
  SUPABASE_URL: string
  SUPABASE_SERVICE_ROLE_KEY: string
  VAPID_PUBLIC_KEY: string
  VAPID_PRIVATE_KEY: string
  /** mailto: or https: contact for push services, e.g. "mailto:admin@example.com" */
  VAPID_SUBJECT: string
  /** Local testing only: allow http://localhost push endpoints. Never set in production. */
  ALLOW_INSECURE_PUSH?: string
}

export interface Deps {
  fetch: typeof fetch
  buildPushPayload: typeof defaultBuild
}

interface ClaimedReminder {
  reminder_id: string
  title: string
  body: string | null
  link: string | null
  type: string
  subscriptions: { id: string; endpoint: string; p256dh: string; auth: string }[]
}

export interface SubscriptionResult {
  id: string
  status: number
  error?: string
}

export interface TickSummary {
  claimed: number
  attempted: number
  sent: number
  subscriptions_removed: number
}

async function rpc<T>(env: Env, deps: Deps, fn: string, args: unknown): Promise<T> {
  const res = await deps.fetch(`${env.SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  })
  if (!res.ok) {
    // Never include request headers (secrets) in errors.
    const text = (await res.text()).slice(0, 300)
    throw new Error(`Supabase RPC ${fn} failed: HTTP ${res.status} ${text}`)
  }
  return (await res.json()) as T
}

export function endpointAllowed(endpoint: string, env: Env): boolean {
  if (endpoint.startsWith('https://')) return true
  return (
    env.ALLOW_INSECURE_PUSH === 'true' &&
    /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(endpoint)
  )
}

async function sendOne(
  env: Env,
  deps: Deps,
  r: ClaimedReminder,
  sub: ClaimedReminder['subscriptions'][number],
): Promise<SubscriptionResult> {
  if (!endpointAllowed(sub.endpoint, env)) {
    return { id: sub.id, status: 0, error: 'endpoint refused (not https)' }
  }
  try {
    const payload = await deps.buildPushPayload(
      {
        data: {
          title: r.title,
          body: r.body ?? '',
          link: r.link ?? '/',
          tag: r.reminder_id,
          type: r.type,
        },
        options: { ttl: 60 * 60, urgency: 'normal' },
      },
      {
        // The push library only accepts https endpoints. For local integration tests
        // (ALLOW_INSECURE_PUSH + localhost, enforced by endpointAllowed above) the payload is
        // built for the https form of the same URL and delivered to the local http receiver.
        // Encryption and signing are identical; production endpoints are always https.
        endpoint: sub.endpoint.startsWith('http://')
          ? `https://${sub.endpoint.slice(7)}`
          : sub.endpoint,
        expirationTime: null,
        keys: { p256dh: sub.p256dh, auth: sub.auth },
      },
      {
        subject: env.VAPID_SUBJECT,
        publicKey: env.VAPID_PUBLIC_KEY,
        privateKey: env.VAPID_PRIVATE_KEY,
      },
    )
    const res = await deps.fetch(sub.endpoint, {
      method: payload.method,
      headers: payload.headers as unknown as HeadersInit,
      body: payload.body,
    })
    return res.ok
      ? { id: sub.id, status: res.status }
      : { id: sub.id, status: res.status, error: `HTTP ${res.status}` }
  } catch (err) {
    return {
      id: sub.id,
      status: 0,
      error: err instanceof Error ? err.message.slice(0, 200) : 'send failed',
    }
  }
}

// Workers require the global fetch to be called unbound ("Illegal invocation" otherwise), so
// the default dependency wraps it instead of storing the function reference.
const defaultDeps: Deps = {
  fetch: (input, init) => fetch(input, init),
  buildPushPayload: defaultBuild,
}

export async function runTick(env: Env, deps: Deps = defaultDeps): Promise<TickSummary> {
  for (const k of [
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
    'VAPID_PUBLIC_KEY',
    'VAPID_PRIVATE_KEY',
    'VAPID_SUBJECT',
  ] as const) {
    if (!env[k]) throw new Error(`Missing Worker setting ${k}`)
  }
  const batch = await rpc<ClaimedReminder[]>(env, deps, 'worker_tick', { p_limit: 100 })
  let attempted = 0
  const results = await Promise.all(
    batch.map(async (r) => {
      attempted += r.subscriptions.length
      const subs = await Promise.all(r.subscriptions.map((s) => sendOne(env, deps, r, s)))
      return { reminder_id: r.reminder_id, subscriptions: subs }
    }),
  )
  const report =
    results.length > 0
      ? await rpc<{ sent: number; subscriptions_removed: number }>(env, deps, 'worker_report', {
          p_results: results,
        })
      : { sent: 0, subscriptions_removed: 0 }
  return { claimed: batch.length, attempted, ...report }
}
