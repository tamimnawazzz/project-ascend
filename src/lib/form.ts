import { z } from 'zod'

/** Form helpers: inputs give strings; the database wants null for "empty". */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { message: `At most ${max} characters` })
    .transform((v) => (v === '' ? null : v))

export const optionalDate = z
  .string()
  .refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), { message: 'Invalid date' })
  .transform((v) => (v === '' ? null : v))

export const optionalUuid = z
  .string()
  .transform((v) => (v === '' ? null : v))
  .pipe(z.uuid().nullable())

/** Optional whole number within [min, max]; empty string -> null. */
export const optionalInt = (min: number, max: number) =>
  z
    .string()
    .trim()
    .refine((v) => v === '' || (/^\d+$/.test(v) && Number(v) >= min && Number(v) <= max), {
      message: `Enter a whole number from ${min} to ${max}`,
    })
    .transform((v) => (v === '' ? null : Number(v)))

export const requiredTitle = (max: number) =>
  z
    .string()
    .trim()
    .min(1, { message: 'Required' })
    .max(max, { message: `At most ${max} characters` })

/** Turns a nullable DB value into a form string. */
export const str = (v: string | number | null | undefined) => (v == null ? '' : String(v))
