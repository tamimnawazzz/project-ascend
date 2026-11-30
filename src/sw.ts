/// <reference lib="webworker" />
/**
 * Ascend service worker (built by vite-plugin-pwa, injectManifest strategy).
 *
 * - Precaches the app shell (HTML, JS, CSS, icons) so the app opens offline.
 * - Never caches API data: Supabase lives on another origin and is always fetched live, so
 *   the app never shows stale numbers. Offline, data screens show their error states.
 * - Shows Web Push notifications and opens the linked page on click.
 * - Waits for the user to accept an update (the app shows a "Reload" prompt).
 */
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { clientsClaim } from 'workbox-core'

declare const self: ServiceWorkerGlobalScope

precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()
// Control already-open pages as soon as the worker first activates, so the first visit is
// covered offline. Updates still wait for the user's "Reload" (SKIP_WAITING message below).
clientsClaim()

// Single-page app: serve the cached index.html for in-app navigations (deep links offline).
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html')))

self.addEventListener('message', (event) => {
  if ((event.data as { type?: string } | undefined)?.type === 'SKIP_WAITING')
    void self.skipWaiting()
})

interface PushData {
  title?: string
  body?: string
  link?: string
  tag?: string
}

self.addEventListener('push', (event) => {
  let data: PushData
  try {
    data = (event.data?.json() as PushData | undefined) ?? {}
  } catch {
    data = { title: 'Ascend', body: event.data?.text() ?? '' }
  }
  const link = typeof data.link === 'string' && data.link.startsWith('/') ? data.link : '/'
  event.waitUntil(
    self.registration.showNotification(data.title || 'Ascend', {
      body: data.body || '',
      tag: data.tag,
      icon: '/pwa-192x192.png',
      badge: '/pwa-64x64.png',
      data: { link },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const link = (event.notification.data as { link?: string } | null)?.link ?? '/'
  const target = new URL(link, self.location.origin).href
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clients) => {
      for (const client of clients) {
        if (new URL(client.url).origin === self.location.origin) {
          await client.focus()
          return client.navigate(target)
        }
      }
      return self.clients.openWindow(target)
    }),
  )
})
