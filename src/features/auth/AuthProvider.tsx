import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase'
import { AuthContext, type AuthState } from './context'

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient()
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(!isSupabaseConfigured)
  const [recovering, setRecovering] = useState(false)

  useEffect(() => {
    if (!isSupabaseConfigured) return
    const supabase = getSupabase()
    let active = true

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active) return
        if (error) {
          console.error('[auth] getSession failed', error)
          toast.error('Could not restore your session. Please sign in again.')
        }
        setSession(data.session)
        setReady(true)
      })
      .catch((err: unknown) => {
        console.error('[auth] getSession threw', err)
        if (active) setReady(true)
      })

    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next)
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
      if (event === 'SIGNED_OUT') {
        setRecovering(false)
        // Never leave one user's cached data visible to the next.
        queryClient.clear()
      }
    })

    return () => {
      active = false
      data.subscription.unsubscribe()
    }
  }, [queryClient])

  const signOut = useCallback(async () => {
    const { error } = await getSupabase().auth.signOut()
    if (error) {
      console.error('[auth] signOut failed', error)
      toast.error('Sign-out failed. Please try again.')
      return
    }
    setRecovering(false)
  }, [])

  const value = useMemo<AuthState>(
    () => ({ ready, session, user: session?.user ?? null, recovering, signOut }),
    [ready, session, recovering, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
