import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/form/Field'
import { FullPageSpinner } from '@/components/FullPageSpinner'
import { getSupabase } from '@/lib/supabase'
import { authErrorText } from '@/lib/errors'
import { AuthLayout } from '../AuthLayout'
import { useAuth } from '../context'
import { resetSchema, type ResetValues } from '../schemas'

/**
 * Reached from the recovery email. Supabase exchanges the link code for a session on load
 * (PASSWORD_RECOVERY event); without that session this page explains the link is invalid.
 */
export function ResetPasswordPage() {
  const { ready, user } = useAuth()
  const navigate = useNavigate()
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({ resolver: zodResolver(resetSchema) })

  if (!ready) return <FullPageSpinner label="Checking your link" />

  if (!user) {
    return (
      <AuthLayout title="Link expired or invalid">
        <p className="text-sm">Reset links work once and expire. Request a new one.</p>
        <Button asChild className="mt-6 w-full">
          <Link to="/forgot-password">Request a new link</Link>
        </Button>
      </AuthLayout>
    )
  }

  const onSubmit = async ({ password }: ResetValues) => {
    setFormError(null)
    const { error } = await getSupabase().auth.updateUser({ password })
    if (error) {
      console.warn('[auth] password update failed', error.code, error.message)
      setFormError(
        error.code === 'same_password'
          ? 'Choose a password you haven’t used.'
          : authErrorText(error),
      )
      return
    }
    toast.success('Password updated.')
    // Sign out so the user proves the new password works.
    await getSupabase().auth.signOut()
    navigate('/login', { replace: true })
  }

  return (
    <AuthLayout title="Choose a new password">
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
        <Field
          label="New password"
          error={errors.password?.message}
          hint="8+ characters with upper- and lowercase letters and a number."
        >
          {(a) => (
            <Input type="password" autoComplete="new-password" {...a} {...register('password')} />
          )}
        </Field>
        <Field label="Confirm new password" error={errors.confirm?.message}>
          {(a) => (
            <Input type="password" autoComplete="new-password" {...a} {...register('confirm')} />
          )}
        </Field>
        {formError && (
          <p role="alert" className="text-sm text-destructive">
            {formError}
          </p>
        )}
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Saving…' : 'Save password'}
        </Button>
      </form>
    </AuthLayout>
  )
}
