import { describe, expect, it } from 'vitest'
import { passwordSchema, registerSchema, safeRedirectPath } from './schemas'

describe('passwordSchema', () => {
  it('accepts a strong password', () => {
    expect(passwordSchema.safeParse('Ascend2026').success).toBe(true)
  })
  it.each(['short1A', 'alllowercase1', 'ALLUPPERCASE1', 'NoDigitsHere'])('rejects %s', (pw) => {
    expect(passwordSchema.safeParse(pw).success).toBe(false)
  })
})

describe('registerSchema', () => {
  it('requires matching passwords', () => {
    const r = registerSchema.safeParse({ email: 'a@b.co', password: 'Ascend2026', confirm: 'nope' })
    expect(r.success).toBe(false)
  })
})

describe('safeRedirectPath', () => {
  it('allows same-site paths', () => {
    expect(safeRedirectPath('/goals?x=1')).toBe('/goals?x=1')
  })
  it.each([null, '', 'https://evil.example', '//evil.example', '/\\evil.example'])(
    'blocks %s',
    (from) => {
      expect(safeRedirectPath(from)).toBe('/')
    },
  )
})
