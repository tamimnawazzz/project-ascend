import { describe, expect, it } from 'vitest'
import { AppError, toAppError, unwrap } from './errors'

describe('toAppError', () => {
  it('maps permission errors', () => {
    expect(
      toAppError({ code: '42501', message: 'new row violates row-level security' }).message,
    ).toBe('You don’t have permission to do that.')
  })
  it('keeps readable check-constraint messages from our triggers', () => {
    expect(toAppError({ code: '23514', message: 'Subtasks cannot have subtasks' }).message).toBe(
      'Subtasks cannot have subtasks',
    )
  })
  it('keeps the original error as the cause', () => {
    const original = { code: 'P0002', message: 'Task not found' }
    expect(toAppError(original).cause).toBe(original)
  })
  it('handles unknown values', () => {
    expect(toAppError(null)).toBeInstanceOf(AppError)
  })
})

describe('unwrap', () => {
  it('returns data or throws', () => {
    expect(unwrap({ data: 5, error: null })).toBe(5)
    expect(() => unwrap({ data: null, error: { code: '23505', message: 'dup' } })).toThrow(
      'That already exists.',
    )
  })
})
