import { useCallback } from 'react'
import {
  useActiveFocus,
  useFocusAction,
  useFocusPrefs,
  useServerNow,
  newRequestId,
  type FocusAction,
} from './api'
import { timerView } from './domain'

/** Everything a timer UI needs: server-derived state, a ticking view and actions. */
export function useFocusTimer() {
  const active = useActiveFocus()
  const prefs = useFocusPrefs()
  const action = useFocusAction()

  const state = active.data?.state
  const session = state?.session ?? null
  const segments = state?.segments ?? []
  const offsetMs = active.data?.offsetMs ?? 0
  const live = !!session && (session.status === 'running' || session.status === 'break')
  const now = useServerNow(offsetMs, live)
  const threshold = prefs.data?.abandoned_threshold_minutes ?? 240
  const view = timerView(session, segments, now, threshold)

  const run = useCallback(
    (a: FocusAction) => action.mutateAsync({ ...a, requestId: newRequestId() }),
    [action],
  )

  return {
    loading: active.isPending,
    error: active.error,
    refetch: active.refetch,
    session,
    segments,
    view,
    now,
    threshold,
    prefs: prefs.data,
    run,
    busy: action.isPending,
  }
}
