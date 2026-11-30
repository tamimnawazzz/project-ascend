// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { endpointAllowed, runTick, type Deps, type Env } from './src/tick'

const env: Env = {
  SUPABASE_URL: 'http://db.test',
  SUPABASE_SERVICE_ROLE_KEY: 'service-key',
  VAPID_PUBLIC_KEY: 'pub',
  VAPID_PRIVATE_KEY: 'priv',
  VAPID_SUBJECT: 'mailto:test@example.com',
}

function mockDeps(batch: unknown[], pushStatus: (endpoint: string) => number) {
  const calls: { url: string; body?: unknown }[] = []
  const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url)
    calls.push({ url: u, body: init?.body })
    if (u.endsWith('/rpc/worker_tick')) return new Response(JSON.stringify(batch), { status: 200 })
    if (u.endsWith('/rpc/worker_report')) {
      return new Response(JSON.stringify({ sent: 1, subscriptions_removed: 1 }), { status: 200 })
    }
    return new Response(null, { status: pushStatus(u) })
  })
  const deps: Deps = {
    fetch: fetchMock as unknown as typeof fetch,
    buildPushPayload: vi.fn(async () => ({
      headers: { ttl: '3600', authorization: 'vapid t=x, k=y', 'content-encoding': 'aes128gcm' },
      method: 'POST',
      body: new Uint8Array([1, 2, 3]),
    })) as unknown as Deps['buildPushPayload'],
  }
  return { deps, calls, fetchMock }
}

const reminder = (subs: { id: string; endpoint: string }[]) => ({
  reminder_id: 'r1',
  title: 'Due today: Write report',
  body: null,
  link: '/tasks?view=today',
  type: 'task_due',
  subscriptions: subs.map((s) => ({ ...s, p256dh: 'p', auth: 'a' })),
})

describe('runTick', () => {
  it('sends each subscription and reports per-subscription status', async () => {
    const { deps, calls } = mockDeps(
      [
        reminder([
          { id: 's1', endpoint: 'https://push.ok/1' },
          { id: 's2', endpoint: 'https://push.gone/2' },
        ]),
      ],
      (u) => (u.includes('gone') ? 410 : 201),
    )
    const summary = await runTick(env, deps)
    expect(summary).toMatchObject({ claimed: 1, attempted: 2, sent: 1, subscriptions_removed: 1 })
    const report = JSON.parse(String(calls.find((c) => c.url.endsWith('/worker_report'))!.body))
    expect(report.p_results[0].subscriptions).toEqual([
      { id: 's1', status: 201 },
      { id: 's2', status: 410, error: 'HTTP 410' },
    ])
  })

  it('does not call worker_report when nothing was claimed', async () => {
    const { deps, calls } = mockDeps([], () => 201)
    expect(await runTick(env, deps)).toMatchObject({ claimed: 0, sent: 0 })
    expect(calls.some((c) => c.url.endsWith('/worker_report'))).toBe(false)
  })

  it('refuses non-https endpoints unless explicitly allowed for local tests', async () => {
    expect(endpointAllowed('http://127.0.0.1:9999/x', env)).toBe(false)
    expect(
      endpointAllowed('http://127.0.0.1:9999/x', { ...env, ALLOW_INSECURE_PUSH: 'true' }),
    ).toBe(true)
    expect(endpointAllowed('http://evil.example/x', { ...env, ALLOW_INSECURE_PUSH: 'true' })).toBe(
      false,
    )
    const { deps, calls } = mockDeps(
      [reminder([{ id: 's1', endpoint: 'http://127.0.0.1:9/x' }])],
      () => 201,
    )
    await runTick(env, deps)
    expect(calls.some((c) => c.url.startsWith('http://127.0.0.1'))).toBe(false)
  })

  it('a network error on one subscription is reported, not thrown', async () => {
    const { deps } = mockDeps(
      [reminder([{ id: 's1', endpoint: 'https://push.down/1' }])],
      () => 201,
    )
    const original = deps.fetch
    deps.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      if (String(url).includes('push.down')) throw new Error('connection reset')
      return original(url, init)
    }) as typeof fetch
    await expect(runTick(env, deps)).resolves.toMatchObject({ claimed: 1 })
  })

  it('fails fast with a clear message when settings are missing, without leaking secrets', async () => {
    const { deps } = mockDeps([], () => 201)
    await expect(runTick({ ...env, VAPID_PRIVATE_KEY: '' }, deps)).rejects.toThrow(
      'Missing Worker setting VAPID_PRIVATE_KEY',
    )
  })

  it('surfaces database errors without including the service key', async () => {
    const deps: Deps = {
      fetch: (async () =>
        new Response('permission denied', { status: 401 })) as unknown as typeof fetch,
      buildPushPayload: vi.fn() as unknown as Deps['buildPushPayload'],
    }
    const err = await runTick(env, deps).catch((e: Error) => e)
    expect(String(err)).toMatch(/worker_tick failed: HTTP 401/)
    expect(String(err)).not.toContain('service-key')
  })
})
