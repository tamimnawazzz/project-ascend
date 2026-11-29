import { describe, expect, it } from 'vitest'
import { parseEnv } from './env'

const validKey = 'sb_publishable_abcdefghijklmnopqrstuvwxyz'

describe('parseEnv', () => {
  it('accepts a URL and a publishable key', () => {
    const result = parseEnv({
      VITE_SUPABASE_URL: 'https://example.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: validKey,
    })
    expect(result.ok).toBe(true)
  })

  it('reports missing values', () => {
    const result = parseEnv({})
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.problems).toHaveLength(2)
  })

  it('refuses a secret key so it can never be shipped to browsers', () => {
    const result = parseEnv({
      VITE_SUPABASE_URL: 'https://example.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_abcdefghijklmnopqrstuvwxyz',
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.problems.join(' ')).toMatch(/SECRET key/)
  })

  it('rejects a malformed URL', () => {
    const result = parseEnv({
      VITE_SUPABASE_URL: 'not a url',
      VITE_SUPABASE_PUBLISHABLE_KEY: validKey,
    })
    expect(result.ok).toBe(false)
  })
})
