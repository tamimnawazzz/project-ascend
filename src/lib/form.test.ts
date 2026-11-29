import { describe, expect, it } from 'vitest'
import { optionalDate, optionalInt, optionalText, optionalUuid, requiredTitle } from './form'

describe('form helpers', () => {
  it('turns blanks into null', () => {
    expect(optionalText(10).parse('  ')).toBeNull()
    expect(optionalDate.parse('')).toBeNull()
    expect(optionalUuid.parse('')).toBeNull()
    expect(optionalInt(1, 10).parse('')).toBeNull()
  })
  it('validates values', () => {
    expect(optionalDate.safeParse('2026-13').success).toBe(false)
    expect(optionalInt(1, 10).safeParse('11').success).toBe(false)
    expect(optionalInt(1, 10).parse('7')).toBe(7)
    expect(optionalUuid.safeParse('nope').success).toBe(false)
    expect(requiredTitle(5).safeParse('   ').success).toBe(false)
    expect(requiredTitle(5).parse('  ok ')).toBe('ok')
  })
})
