import { z } from 'zod'

export const emailSchema = z.email({ message: 'Enter a valid email address' }).max(254)

/** Mirrors supabase/config.jsonc: min 8 chars with lower, upper and a digit. */
export const passwordSchema = z
  .string()
  .min(8, { message: 'At least 8 characters' })
  .max(72, { message: 'At most 72 characters' })
  .regex(/[a-z]/, { message: 'Include a lowercase letter' })
  .regex(/[A-Z]/, { message: 'Include an uppercase letter' })
  .regex(/\d/, { message: 'Include a number' })

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, { message: 'Enter your password' }),
})

export const registerSchema = z
  .object({
    displayName: z.string().trim().max(80).optional(),
    email: emailSchema,
    password: passwordSchema,
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: 'Passwords do not match', path: ['confirm'] })

export const forgotSchema = z.object({ email: emailSchema })

export const resetSchema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: 'Passwords do not match', path: ['confirm'] })

export type LoginValues = z.infer<typeof loginSchema>
export type RegisterValues = z.infer<typeof registerSchema>
export type ForgotValues = z.infer<typeof forgotSchema>
export type ResetValues = z.infer<typeof resetSchema>

/** Only same-site paths are allowed as post-login destinations (prevents open redirects). */
export function safeRedirectPath(from: string | null): string {
  if (!from || !from.startsWith('/') || from.startsWith('//') || from.startsWith('/\\')) return '/'
  return from
}
