/**
 * Browser side of Web Push: service-worker registration and push subscription.
 * Push needs a secure context (HTTPS or localhost) and a VAPID public key.
 */
import { getSupabase } from '@/lib/supabase'
import { unwrap } from '@/lib/errors'
import { envResult } from '@/lib/env'

export type PushState =
  | { kind: 'unsupported'; reason: string }
  | { kind: 'denied' }
  | { kind: 'off' }
  | { kind: 'on'; endpoint: string }

const vapidPublicKey = (): string | null =>
  envResult.ok ? (envResult.env.VITE_VAPID_PUBLIC_KEY ?? null) : null

export function pushUnsupportedReason(): string | null {
  if (typeof window === 'undefined') return 'Not in a browser'
  if (!window.isSecureContext) return 'Push needs a secure connection (HTTPS or localhost).'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window))
    return 'This browser does not support push notifications.'
  if (!vapidPublicKey()) return 'Push is not configured for this app yet (missing VAPID key).'
  return null
}

/** base64url → bytes (for applicationServerKey). */
export function base64UrlToBytes(b64url: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (b64url.length % 4)) % 4)
  const b64 = (b64url + pad).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(b64)
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration('/')
  return existing ?? navigator.serviceWorker.register('/sw.js', { scope: '/' })
}

export async function getPushState(): Promise<PushState> {
  const reason = pushUnsupportedReason()
  if (reason) return { kind: 'unsupported', reason }
  if (Notification.permission === 'denied') return { kind: 'denied' }
  const reg = await navigator.serviceWorker.getRegistration('/')
  const sub = await reg?.pushManager.getSubscription()
  return sub ? { kind: 'on', endpoint: sub.endpoint } : { kind: 'off' }
}

export async function enablePush(): Promise<PushState> {
  const reason = pushUnsupportedReason()
  if (reason) return { kind: 'unsupported', reason }
  const permission = await Notification.requestPermission()
  if (permission !== 'granted')
    return permission === 'denied' ? { kind: 'denied' } : { kind: 'off' }
  const reg = await registration()
  await navigator.serviceWorker.ready
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: base64UrlToBytes(vapidPublicKey()!),
    }))
  const json = sub.toJSON() as { endpoint: string; keys?: { p256dh?: string; auth?: string } }
  if (!json.keys?.p256dh || !json.keys.auth)
    throw new Error('The browser returned an incomplete push subscription.')
  unwrap(
    await getSupabase().rpc('save_push_subscription', {
      p_endpoint: json.endpoint,
      p_p256dh: json.keys.p256dh,
      p_auth: json.keys.auth,
      p_user_agent: navigator.userAgent.slice(0, 400),
    }),
  )
  return { kind: 'on', endpoint: json.endpoint }
}

export async function disablePush(): Promise<PushState> {
  const reg = await navigator.serviceWorker.getRegistration('/')
  const sub = await reg?.pushManager.getSubscription()
  if (sub) {
    unwrap(await getSupabase().rpc('delete_push_subscription', { p_endpoint: sub.endpoint }))
    await sub.unsubscribe()
  }
  return { kind: 'off' }
}
