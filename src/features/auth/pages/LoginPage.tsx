import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/form/Field'
import { getSupabase } from '@/lib/supabase'
import { authErrorText } from '@/lib/errors'
import { AuthLayout } from '../AuthLayout'
import { loginSchema, safeRedirectPath, type LoginValues } from '../schemas'

export function LoginPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [formError, setFormError] = useState<string | null>(null)
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) })

  const onSubmit = async (values: LoginValues) => {
    setFormError(null)
    setUnconfirmedEmail(null)
    const { error } = await getSupabase().auth.signInWithPassword(values)
    if (error) {
      console.warn('[auth] sign-in failed', error.code, error.message)
      if (error.code === 'email_not_confirmed') {
        setUnconfirmedEmail(values.email)
        setFormError('Please verify your email first. Check your inbox for the link.')
      } else if (error.code === 'invalid_credentials') {
        setFormError('Email or password is incorrect.')
      } else {
        setFormError(authErrorText(error))
      }
      return
    }
    navigate(safeRedirectPath(params.get('from')), { replace: true })
  }

  const resend = async () => {
    if (!unconfirmedEmail) return
    const { error } = await getSupabase().auth.resend({
      type: 'signup',
      email: unconfirmedEmail,
      options: { emailRedirectTo: `${window.location.origin}/` },
    })
    if (error) toast.error(authErrorText(error))
    else toast.success('Verification email sent.')
  }

  return (
    <AuthLayout
      title="Sign in"
      description="Welcome back."
      footer={
        <>
          New here?{' '}
          <Link to="/register" className="font-medium text-primary hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
        <Field label="Email" error={errors.email?.message}>
          {(a) => <Input type="email" autoComplete="email" {...a} {...register('email')} />}
        </Field>
        <Field label="Password" error={errors.password?.message}>
          {(a) => (
            <Input
              type="password"
              autoComplete="current-password"
              {...a}
              {...register('password')}
            />
          )}
        </Field>
        {formError && (
          <div role="alert" className="text-sm text-destructive">
            {formError}
            {unconfirmedEmail && (
              <Button type="button" variant="link" className="h-auto px-1 py-0" onClick={resend}>
                Resend email
              </Button>
            )}
          </div>
        )}
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </Button>
        <Link
          to="/forgot-password"
          className="text-center text-sm text-muted-foreground hover:underline"
        >
          Forgot your password?
        </Link>
      </form>
    </AuthLayout>
  )
}
