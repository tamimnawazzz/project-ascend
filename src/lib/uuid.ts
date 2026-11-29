/**
 * RFC 4122 version-4 UUID.
 *
 * `crypto.randomUUID()` only exists in secure contexts (HTTPS or localhost). On a phone
 * opening the dev server over the local network (http://192.168.x.x) it is undefined, so we
 * fall back to `crypto.getRandomValues()`, which is available in every context and is still a
 * cryptographically strong source.
 */
export function uuidv4(): string {
  const c = globalThis.crypto
  if (typeof c?.randomUUID === 'function') return c.randomUUID()
  const bytes = new Uint8Array(16)
  c.getRandomValues(bytes)
  bytes[6] = (bytes[6]! & 0x0f) | 0x40 // version 4
  bytes[8] = (bytes[8]! & 0x3f) | 0x80 // variant 10
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
