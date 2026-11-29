import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/form/Field'
import { getSupabase } from '@/lib/supabase'
import { authErrorText } from '@/lib/errors'
import { AuthLayout } from '../AuthLayout'
import { forgotSchema, type ForgotValues } from '../schemas'

export function ForgotPasswordPage() {
  const [sent, setSent] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotValues>({ resolver: zodResolver(forgotSchema) })

  const onSubmit = async ({ email }: ForgotValues) => {
    setFormError(null)
    const { error } = await getSupabase().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    if (error) {
      console.warn('[auth] reset request failed', error.code, error.message)
      setFormError(authErrorText(error))
      return
    }
    setSent(true)
  }

  return (
    <AuthLayout
      title="Reset your password"
      description={sent ? undefined : 'We’ll email you a link to choose a new password.'}
      footer={
        <Link to="/login" className="hover:underline">
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <p className="text-sm">
          If an account exists for that email, a reset link is on its way. The link works once.
        </p>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
          <Field label="Email" error={errors.email?.message}>
            {(a) => <Input type="email" autoComplete="email" {...a} {...register('email')} />}
          </Field>
          {formError && (
            <p role="alert" className="text-sm text-destructive">
              {formError}
            </p>
          )}
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Sending…' : 'Send reset link'}
          </Button>
        </form>
      )}
    </AuthLayout>
  )
}
