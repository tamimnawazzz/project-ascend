// @vitest-environment node
/**
 * Integration test: real local Supabase + real Worker tick + real Web Push encryption,
 * delivered to a local HTTP "push service". Requires `npx supabase start`.
 * Run with: npm run test:integration
 */
import { execSync } from 'node:child_process'
import { createServer, type IncomingMessage, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { runTick, type Env } from './src/tick'

const RUN = process.env.INTEGRATION === '1'
const subtle = globalThis.crypto.subtle
const b64url = (b: ArrayBuffer | Uint8Array) => Buffer.from(b as ArrayBuffer).toString('base64url')

interface Captured {
  path: string
  headers: IncomingMessage['headers']
  body: Buffer
}

let api = ''
let serviceKey = ''
let server: Server
let pushBase = ''
const captured: Captured[] = []
let userId = ''

async function admin(path: string, init: RequestInit = {}) {
  const res = await fetch(`${api}${path}`, {
    ...init,
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(init.headers ?? {}),
    },
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${path} → ${res.status} ${text}`)
  return text ? JSON.parse(text) : null
}

/** Decrypts an aes128gcm Web Push body (RFC 8291 / RFC 8188) with the subscriber's keys. */
async function decryptPush(
  body: Buffer,
  uaPrivate: CryptoKey,
  uaPublicRaw: Uint8Array<ArrayBuffer>,
  authSecret: Uint8Array<ArrayBuffer>,
) {
  const u8 = (b: Uint8Array) => new Uint8Array(b) // ArrayBuffer-backed copy for Web Crypto
  const salt = u8(body.subarray(0, 16))
  const idlen = body[20]!
  const asPublic = u8(body.subarray(21, 21 + idlen))
  const ciphertext = u8(body.subarray(21 + idlen))
  const asKey = await subtle.importKey(
    'raw',
    asPublic,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  )
  const ecdh = await subtle.deriveBits({ name: 'ECDH', public: asKey }, uaPrivate, 256)
  const hkdf = async (
    saltB: Uint8Array<ArrayBuffer>,
    ikm: ArrayBuffer | Uint8Array<ArrayBuffer>,
    info: Uint8Array<ArrayBuffer>,
    bytes: number,
  ) => {
    const key = await subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits'])
    return new Uint8Array(
      await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: saltB, info }, key, bytes * 8),
    )
  }
  const enc = new TextEncoder()
  const keyInfo = u8(Buffer.concat([enc.encode('WebPush: info\0'), uaPublicRaw, asPublic]))
  const ikm = await hkdf(authSecret, ecdh, keyInfo, 32)
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12)
  const aes = await subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt'])
  const plain = new Uint8Array(
    await subtle.decrypt({ name: 'AES-GCM', iv: nonce }, aes, ciphertext),
  )
  let end = plain.length - 1
  while (end > 0 && plain[end] === 0) end--
  if (plain[end] !== 2) throw new Error('bad padding delimiter')
  return JSON.parse(new TextDecoder().decode(plain.subarray(0, end)))
}

describe.skipIf(!RUN)('reminder Worker against the local stack', () => {
  let uaPrivate: CryptoKey
  let uaPublicRaw: Uint8Array<ArrayBuffer>
  let authSecret: Uint8Array<ArrayBuffer>
  let env: Env

  beforeAll(async () => {
    const status = JSON.parse(
      execSync('npx supabase status -o json', { encoding: 'utf8' }).replace(/^[^{]*/, ''),
    )
    api = status.API_URL
    serviceKey = status.SERVICE_ROLE_KEY
    if (!api || !serviceKey) throw new Error('Local Supabase is not running (npx supabase start)')

    server = createServer((req, res) => {
      const chunks: Buffer[] = []
      req.on('data', (c: Buffer) => chunks.push(c))
      req.on('end', () => {
        captured.push({ path: req.url ?? '', headers: req.headers, body: Buffer.concat(chunks) })
        res.statusCode = req.url?.includes('gone') ? 410 : 201
        res.end()
      })
    })
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
    pushBase = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

    // Subscriber (browser) keys
    const ua = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
    uaPrivate = ua.privateKey
    uaPublicRaw = new Uint8Array(await subtle.exportKey('raw', ua.publicKey))
    authSecret = globalThis.crypto.getRandomValues(new Uint8Array(16))

    // Server VAPID keys (fresh, test-only)
    const vapid = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign'])
    env = {
      SUPABASE_URL: api,
      SUPABASE_SERVICE_ROLE_KEY: serviceKey,
      VAPID_PUBLIC_KEY: b64url(await subtle.exportKey('raw', vapid.publicKey)),
      VAPID_PRIVATE_KEY: (await subtle.exportKey('jwk', vapid.privateKey)).d!,
      VAPID_SUBJECT: 'mailto:integration@example.com',
      ALLOW_INSECURE_PUSH: 'true',
    }

    // A confirmed test user with two push subscriptions: one working, one expired
    const user = await admin('/auth/v1/admin/users', {
      method: 'POST',
      body: JSON.stringify({
        email: `worker-${Date.now()}@e2e.test`,
        password: 'Ascend-e2e-2026',
        email_confirm: true,
      }),
    })
    userId = user.id
    await admin('/rest/v1/push_subscriptions', {
      method: 'POST',
      body: JSON.stringify([
        {
          user_id: userId,
          endpoint: `${pushBase}/push/ok`,
          p256dh: b64url(uaPublicRaw),
          auth: b64url(authSecret),
        },
        {
          user_id: userId,
          endpoint: `${pushBase}/push/gone`,
          p256dh: b64url(uaPublicRaw),
          auth: b64url(authSecret),
        },
      ]),
    })
    // Clear anything already queued by other local use, so this test only sees its own reminder
    await runTick(env)
    captured.length = 0
  }, 60_000)

  afterAll(async () => {
    if (userId)
      await admin(`/auth/v1/admin/users/${userId}`, { method: 'DELETE' }).catch(() => undefined)
    server?.close()
  })

  it('pushes a due reminder, removes the expired subscription and never sends twice', async () => {
    const [reminder] = await admin('/rest/v1/reminders', {
      method: 'POST',
      body: JSON.stringify({
        user_id: userId,
        type: 'test',
        for_date: new Date().toISOString().slice(0, 10),
        fire_at: new Date(Date.now() - 60_000).toISOString(),
        title: 'Integration test',
        body: 'Hello from the Worker',
        link: '/settings',
        idempotency_key: `integration:${userId}:${Date.now()}`,
      }),
    })

    const first = await runTick(env)
    expect(first.claimed).toBeGreaterThanOrEqual(1)

    const mine = captured.filter((c) => c.path.startsWith('/push/'))
    expect(mine.map((c) => c.path).sort()).toEqual(['/push/gone', '/push/ok'])
    const ok = mine.find((c) => c.path === '/push/ok')!
    expect(ok.headers['content-encoding']).toBe('aes128gcm')
    expect(String(ok.headers.authorization)).toMatch(/^vapid t=.+, k=.+/)
    expect(ok.headers.ttl).toBe('3600')

    // The payload decrypts with the subscriber's private key → encryption is correct
    const payload = await decryptPush(ok.body, uaPrivate, uaPublicRaw, authSecret)
    expect(payload).toMatchObject({
      title: 'Integration test',
      body: 'Hello from the Worker',
      link: '/settings',
      tag: reminder.id,
    })

    // Database outcome
    const [after] = await admin(`/rest/v1/reminders?id=eq.${reminder.id}&select=status,sent_at`)
    expect(after.status).toBe('sent')
    expect(after.sent_at).not.toBeNull()
    const notes = await admin(`/rest/v1/notifications?reminder_id=eq.${reminder.id}&select=id`)
    expect(notes).toHaveLength(1)
    const subs = await admin(
      `/rest/v1/push_subscriptions?user_id=eq.${userId}&select=endpoint,last_success_at`,
    )
    expect(subs).toHaveLength(1)
    expect(subs[0].endpoint).toBe(`${pushBase}/push/ok`)
    expect(subs[0].last_success_at).not.toBeNull()

    // Idempotent: a second tick sends nothing for this reminder
    captured.length = 0
    await runTick(env)
    expect(captured.filter((c) => c.path.startsWith('/push/'))).toHaveLength(0)
    expect(
      await admin(`/rest/v1/notifications?reminder_id=eq.${reminder.id}&select=id`),
    ).toHaveLength(1)
  }, 60_000)

  it('retries on a server error and keeps the reminder for the next tick', async () => {
    // Keep exactly one device for this user and point it at an endpoint that fails with 500
    const devices = await admin(
      `/rest/v1/push_subscriptions?user_id=eq.${userId}&select=id&order=created_at`,
    )
    for (const d of devices.slice(1)) {
      await admin(`/rest/v1/push_subscriptions?id=eq.${d.id}`, { method: 'DELETE' })
    }
    await admin(`/rest/v1/push_subscriptions?id=eq.${devices[0].id}`, {
      method: 'PATCH',
      body: JSON.stringify({ endpoint: `${pushBase}/push/error500`, failure_count: 0 }),
    })
    server.removeAllListeners('request')
    server.on('request', (req, res) => {
      const chunks: Buffer[] = []
      req.on('data', (c: Buffer) => chunks.push(c))
      req.on('end', () => {
        captured.push({ path: req.url ?? '', headers: req.headers, body: Buffer.concat(chunks) })
        res.statusCode = 500
        res.end()
      })
    })
    const [reminder] = await admin('/rest/v1/reminders', {
      method: 'POST',
      body: JSON.stringify({
        user_id: userId,
        type: 'test',
        for_date: new Date().toISOString().slice(0, 10),
        fire_at: new Date(Date.now() - 60_000).toISOString(),
        title: 'Retry test',
        idempotency_key: `integration-retry:${userId}:${Date.now()}`,
      }),
    })
    await runTick(env)
    const [after] = await admin(
      `/rest/v1/reminders?id=eq.${reminder.id}&select=status,attempts,last_error`,
    )
    expect(after).toMatchObject({ status: 'push_due', attempts: 1, last_error: 'HTTP 500' })
    const [sub] = await admin(
      `/rest/v1/push_subscriptions?user_id=eq.${userId}&select=failure_count`,
    )
    expect(sub.failure_count).toBe(1)
  }, 60_000)
})
