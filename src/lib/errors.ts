/**
 * Turns Supabase/Postgres errors into messages a person can act on.
 * The original error is always kept (cause) and logged by the caller — never swallowed.
 */
interface PgLikeError {
  code?: string
  message?: string
  details?: string | null
  hint?: string | null
}

export class AppError extends Error {
  readonly code: string | undefined
  constructor(message: string, code?: string, cause?: unknown) {
    super(message, { cause })
    this.name = 'AppError'
    this.code = code
  }
}

const byCode: Record<string, string> = {
  '42501': 'You don’t have permission to do that.',
  '23503': 'That item no longer exists or isn’t yours.',
  '23505': 'That already exists.',
  P0002: 'That item could not be found. It may have been deleted.',
  P0429: 'Too many requests. Please wait a bit and try again.',
  PGRST116: 'That item could not be found.',
}

export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error
  if (error && typeof error === 'object') {
    const e = error as PgLikeError
    // Check-constraint and trigger messages written in our migrations are already readable.
    if (e.code === '23514' || e.code === 'P0001') {
      return new AppError(e.message ?? 'Invalid value.', e.code, error)
    }
    if (e.code && byCode[e.code]) return new AppError(byCode[e.code]!, e.code, error)
    if (e.message) {
      if (/fetch|network/i.test(e.message)) {
        return new AppError('Can’t reach the server. Check your connection.', 'network', error)
      }
      return new AppError(e.message, e.code, error)
    }
  }
  return new AppError('Something went wrong.', undefined, error)
}

/**
 * Unwraps a Supabase `{ data, error }` result, throwing a friendly AppError on failure.
 * Supabase types successful data as nullable; for selects/RPCs a success always has data.
 * (Deletes without `.select()` return null data — callers ignore the value.)
 */
export function unwrap<T>(result: { data: T | null; error: unknown }): T {
  if (result.error) throw toAppError(result.error)
  return result.data as T
}

/** Like unwrap, for `.maybeSingle()` where "no row" is a valid answer. */
export function unwrapMaybe<T>(result: { data: T | null; error: unknown }): T | null {
  if (result.error) throw toAppError(result.error)
  return result.data
}

/** Readable message for a Supabase Auth error (network failures included). */
export function authErrorText(error: { message: string; name?: string; status?: number }): string {
  if (
    error.name === 'AuthRetryableFetchError' ||
    /failed to fetch|network|load failed/i.test(error.message)
  ) {
    return 'Can’t reach the server. Check your connection and try again.'
  }
  if (error.status === 429) return 'Too many attempts. Please wait a minute and try again.'
  return error.message
}
