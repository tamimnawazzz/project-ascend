/* Ascend service worker — Web Push (Phase 5).
 * Offline caching is added in Phase 6 (PWA). This worker deliberately caches nothing yet.
 */
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { title: 'Ascend', body: event.data ? event.data.text() : '' }
  }
  const title = data.title || 'Ascend'
  const link = typeof data.link === 'string' && data.link.startsWith('/') ? data.link : '/'
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      tag: data.tag || undefined,
      icon: '/favicon.svg',
      badge: '/favicon.svg',
      data: { link },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const link = (event.notification.data && event.notification.data.link) || '/'
  const target = new URL(link, self.location.origin).href
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (new URL(client.url).origin === self.location.origin) {
          client.focus()
          return client.navigate(target)
        }
      }
      return self.clients.openWindow(target)
    }),
  )
})
