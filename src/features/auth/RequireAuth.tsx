import { Navigate, Outlet, useLocation } from 'react-router'
import { isSupabaseConfigured } from '@/lib/supabase'
import { FullPageSpinner } from '@/components/FullPageSpinner'
import { SetupRequired } from './SetupRequired'
import { useAuth } from './context'

/** Renders child routes only for signed-in users; otherwise redirects to sign-in. */
export function RequireAuth() {
  const { ready, user, recovering } = useAuth()
  const location = useLocation()

  if (!isSupabaseConfigured) return <SetupRequired />
  if (!ready) return <FullPageSpinner label="Loading your account" />
  if (recovering) return <Navigate to="/reset-password" replace />
  if (!user) {
    const from = location.pathname + location.search
    return <Navigate to={`/login?from=${encodeURIComponent(from)}`} replace />
  }
  return <Outlet />
}

/** Auth screens: signed-in users are sent into the app. */
export function GuestOnly() {
  const { ready, user, recovering } = useAuth()
  if (!isSupabaseConfigured) return <SetupRequired />
  if (!ready) return <FullPageSpinner label="Loading" />
  if (user && !recovering) return <Navigate to="/" replace />
  return <Outlet />
}
