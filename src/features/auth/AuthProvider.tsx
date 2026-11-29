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

    const restore = async () => {
      const { data, error } = await supabase.auth.getSession()
      if (error) {
        console.error('[auth] getSession failed', error)
        toast.error('Could not restore your session. Please sign in again.')
      }
      let restored = data.session
      // The stored session is only a local copy: confirm with the server that it is still
      // valid (the account may have been deleted, or the session revoked on another device).
      if (restored) {
        const check = await supabase.auth.getUser()
        const status = check.error?.status
        if (check.error && (status === 401 || status === 403 || status === 404)) {
          console.warn('[auth] stored session rejected by server', status, check.error.code)
          await supabase.auth.signOut({ scope: 'local' })
          toast.info('Your session has ended. Please sign in again.')
          restored = null
        } else if (check.error) {
          // Offline or server unreachable: keep the local session; requests will retry.
          console.warn('[auth] could not verify session', check.error.message)
        }
      }
      if (!active) return
      setSession(restored)
      setReady(true)
    }
    restore().catch((err: unknown) => {
      console.error('[auth] session restore threw', err)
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
