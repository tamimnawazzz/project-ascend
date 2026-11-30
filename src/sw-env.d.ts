// The precache manifest injected by vite-plugin-pwa at build time.
interface ServiceWorkerGlobalScope {
  __WB_MANIFEST: Array<import('workbox-precaching').PrecacheEntry | string>
}
