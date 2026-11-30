#!/usr/bin/env node
/**
 * Generates a VAPID key pair (P-256) for Web Push and writes it to gitignored files:
 *   .env.local                     VITE_VAPID_PUBLIC_KEY   (public — shipped to browsers)
 *   workers/reminders/.dev.vars    VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY (+ local Supabase settings)
 * The private key is never printed. Existing keys are kept unless --force is passed.
 * For production, put the private key in Cloudflare with `wrangler secret put VAPID_PRIVATE_KEY`.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { webcrypto } from 'node:crypto'

const force = process.argv.includes('--force')
const b64url = (buf) => Buffer.from(buf).toString('base64url')

function readEnv(path) {
  if (!existsSync(path)) return {}
  return Object.fromEntries(
    readFileSync(path, 'utf8')
      .split(/\r?\n/)
      .filter((l) => /^[A-Z0-9_]+=/.test(l))
      .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
  )
}

function upsertEnv(path, values, header) {
  const lines = existsSync(path) ? readFileSync(path, 'utf8').split(/\r?\n/) : [header]
  for (const [k, v] of Object.entries(values)) {
    const i = lines.findIndex((l) => l.startsWith(`${k}=`))
    if (i >= 0) lines[i] = `${k}=${v}`
    else lines.push(`${k}=${v}`)
  }
  writeFileSync(
    path,
    lines.filter((l, i, a) => !(l === '' && i === a.length - 1)).join('\n') + '\n',
  )
}

const devVarsPath = 'workers/reminders/.dev.vars'
const existing = readEnv(devVarsPath)
if (existing.VAPID_PRIVATE_KEY && !force) {
  console.log(
    'VAPID keys already exist in',
    devVarsPath,
    '— keeping them (use --force to replace).',
  )
  upsertEnv('.env.local', { VITE_VAPID_PUBLIC_KEY: existing.VAPID_PUBLIC_KEY }, '')
  process.exit(0)
}

const { publicKey, privateKey } = await webcrypto.subtle.generateKey(
  { name: 'ECDSA', namedCurve: 'P-256' },
  true,
  ['sign', 'verify'],
)
const pub = b64url(await webcrypto.subtle.exportKey('raw', publicKey)) // 65-byte uncompressed point
const priv = (await webcrypto.subtle.exportKey('jwk', privateKey)).d // 32-byte scalar, base64url

upsertEnv('.env.local', { VITE_VAPID_PUBLIC_KEY: pub }, '')
upsertEnv(
  devVarsPath,
  {
    SUPABASE_URL: existing.SUPABASE_URL ?? 'http://127.0.0.1:54321',
    SUPABASE_SERVICE_ROLE_KEY:
      existing.SUPABASE_SERVICE_ROLE_KEY ?? 'paste-local-service-role-key-from-supabase-status',
    VAPID_PUBLIC_KEY: pub,
    VAPID_PRIVATE_KEY: priv,
    VAPID_SUBJECT: existing.VAPID_SUBJECT ?? 'mailto:admin@example.com',
  },
  '# Local Worker settings (gitignored). Never commit. Production uses `wrangler secret put`.',
)
console.log('VAPID key pair generated.')
console.log('  public key  → .env.local (VITE_VAPID_PUBLIC_KEY)')
console.log('  private key → workers/reminders/.dev.vars (not printed)')
