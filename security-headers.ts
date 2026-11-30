/**
 * HTTP security headers — one source for production (dist/_headers, read by Cloudflare Pages)
 * and for `vite preview`, so end-to-end tests run under the same Content Security Policy.
 */
export function contentSecurityPolicy(supabaseUrl: string): string {
  const api = new URL(supabaseUrl)
  const ws = `${api.protocol === 'https:' ? 'wss:' : 'ws:'}//${api.host}`
  return [
    "default-src 'self'",
    "script-src 'self'",
    // React style attributes and the toast/dialog libraries set inline styles.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    // Vite inlines small fonts as data: URLs; fonts cannot run code.
    "font-src 'self' data:",
    `connect-src 'self' ${api.origin} ${ws}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ')
}

export function securityHeaders(supabaseUrl: string, https: boolean): Record<string, string> {
  return {
    'Content-Security-Policy': contentSecurityPolicy(supabaseUrl),
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
    ...(https ? { 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains' } : {}),
  }
}

/** Cloudflare Pages `_headers` file contents. */
export function cloudflareHeadersFile(supabaseUrl: string): string {
  const lines = ['/*']
  for (const [k, v] of Object.entries(securityHeaders(supabaseUrl, true)))
    lines.push(`  ${k}: ${v}`)
  lines.push(
    '',
    '# The service worker, page and manifest must always be revalidated so updates reach users.',
    '/sw.js',
    '  Cache-Control: no-cache',
    '/index.html',
    '  Cache-Control: no-cache',
    '/manifest.webmanifest',
    '  Cache-Control: no-cache',
    '# Hashed build assets never change.',
    '/assets/*',
    '  Cache-Control: public, max-age=31536000, immutable',
  )
  return lines.join('\n') + '\n'
}
