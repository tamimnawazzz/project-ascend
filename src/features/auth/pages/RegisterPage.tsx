import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from 'react-router'
import { MailCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/form/Field'
import { getSupabase } from '@/lib/supabase'
import { authErrorText } from '@/lib/errors'
import { deviceTimezone } from '@/lib/dates'
import { AuthLayout } from '../AuthLayout'
import { registerSchema, type RegisterValues } from '../schemas'

export function RegisterPage() {
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({ resolver: zodResolver(registerSchema) })

  const onSubmit = async (values: RegisterValues) => {
    setFormError(null)
    const { error } = await getSupabase().auth.signUp({
      email: values.email,
      password: values.password,
      options: {
        emailRedirectTo: `${window.location.origin}/`,
        // Stored in sign-up metadata; the database validates the timezone before using it.
        data: { display_name: values.displayName || null, timezone: deviceTimezone() },
      },
    })
    if (error) {
      console.warn('[auth] sign-up failed', error.code, error.message)
      setFormError(
        error.code === 'weak_password' ? 'That password is too weak.' : authErrorText(error),
      )
      return
    }
    // Supabase returns success for existing emails too (to avoid revealing who has an account).
    setSentTo(values.email)
  }

  if (sentTo) {
    return (
      <AuthLayout title="Check your email">
        <div className="flex gap-3 text-sm">
          <MailCheck className="size-5 shrink-0 text-primary" aria-hidden />
          <p>
            We sent a verification link to <strong>{sentTo}</strong>. Open it to activate your
            account, then sign in.
          </p>
        </div>
        <Button asChild variant="outline" className="mt-6 w-full">
          <Link to="/login">Back to sign in</Link>
        </Button>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="Create your account"
      description="Plan your ambitions. Execute with focus."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-primary hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
        <Field label="Name (optional)" error={errors.displayName?.message}>
          {(a) => <Input autoComplete="nickname" {...a} {...register('displayName')} />}
        </Field>
        <Field label="Email" error={errors.email?.message}>
          {(a) => <Input type="email" autoComplete="email" {...a} {...register('email')} />}
        </Field>
        <Field
          label="Password"
          error={errors.password?.message}
          hint="8+ characters with upper- and lowercase letters and a number."
        >
          {(a) => (
            <Input type="password" autoComplete="new-password" {...a} {...register('password')} />
          )}
        </Field>
        <Field label="Confirm password" error={errors.confirm?.message}>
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
          {isSubmitting ? 'Creating account…' : 'Create account'}
        </Button>
      </form>
    </AuthLayout>
  )
}
