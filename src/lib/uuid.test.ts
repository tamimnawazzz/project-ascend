import { afterEach, describe, expect, it, vi } from 'vitest'
import { uuidv4 } from './uuid'

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

describe('uuidv4', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('produces v4 UUIDs', () => {
    expect(uuidv4()).toMatch(V4)
  })

  it('works without crypto.randomUUID (insecure context, e.g. phone on http://192.168.x.x)', () => {
    const real = globalThis.crypto
    vi.stubGlobal('crypto', { getRandomValues: real.getRandomValues.bind(real) })
    const ids = new Set(Array.from({ length: 1000 }, () => uuidv4()))
    expect(ids.size).toBe(1000)
    for (const id of ids) expect(id).toMatch(V4)
  })
})
