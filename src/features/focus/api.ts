import { useEffect, useSyncExternalStore } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { getSupabase } from '@/lib/supabase'
import { toAppError, unwrap, unwrapMaybe } from '@/lib/errors'
import { uuidv4 } from '@/lib/uuid'
import type { DateKey } from '@/lib/dates'
import { clockOffsetMs, type FocusMode, type FocusSession, type FocusState } from './domain'

export const focusKeys = {
  all: ['focus'] as const,
  active: ['focus', 'active'] as const,
  daily: (from: DateKey, to: DateKey) => ['focus', 'daily', from, to] as const,
  history: ['focus', 'history'] as const,
  prefs: ['focus', 'prefs'] as const,
}

export interface ActiveFocus {
  state: FocusState
  /** server clock − device clock (ms) */
  offsetMs: number
}

// ---------------------------------------------------------------------------
// Cross-tab sync: any tab that changes the session tells the others immediately.
// Other devices catch up by polling (below) and on focus/reconnect.
// ---------------------------------------------------------------------------
const CHANNEL = 'ascend-focus'

function broadcast() {
  try {
    const bc = new BroadcastChannel(CHANNEL)
    bc.postMessage('changed')
    bc.close()
  } catch {
    // BroadcastChannel unsupported: other tabs still resync on focus/poll.
  }
}

export function useFocusSync() {
  const qc = useQueryClient()
  useEffect(() => {
    let bc: BroadcastChannel | null = null
    try {
      bc = new BroadcastChannel(CHANNEL)
      bc.onmessage = () => void qc.invalidateQueries({ queryKey: focusKeys.all })
    } catch {
      bc = null
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible')
        void qc.invalidateQueries({ queryKey: focusKeys.active })
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      bc?.close()
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [qc])
}

// ---------------------------------------------------------------------------
// Active session (the source of truth for the timer display)
// ---------------------------------------------------------------------------
async function fetchActive(): Promise<ActiveFocus> {
  const sentAt = Date.now()
  const state = unwrap(await getSupabase().rpc('focus_get_active')) as unknown as FocusState
  const receivedAt = Date.now()
  return { state, offsetMs: clockOffsetMs(state.server_now, sentAt, receivedAt) }
}

export function useActiveFocus() {
  return useQuery({
    queryKey: focusKeys.active,
    queryFn: fetchActive,
    // Other devices may change the session: poll while the page is visible.
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    staleTime: 5_000,
    retry: 3,
  })
}

// One shared 4 Hz clock for every ticking timer UI. It only triggers re-renders; elapsed
// time is always recomputed from server timestamps.
let lastTick = Date.now()
const tickListeners = new Set<() => void>()
let tickTimer: number | undefined

function subscribeTick(listener: () => void) {
  tickListeners.add(listener)
  if (tickTimer === undefined) {
    tickTimer = window.setInterval(() => {
      lastTick = Date.now()
      tickListeners.forEach((l) => l())
    }, 250)
  }
  return () => {
    tickListeners.delete(listener)
    if (tickListeners.size === 0 && tickTimer !== undefined) {
      window.clearInterval(tickTimer)
      tickTimer = undefined
    }
  }
}
const noSubscribe = () => () => {}
const getTick = () => lastTick

/** Estimated SERVER time, re-rendering 4×/s while `active`. Never accumulates time. */
export function useServerNow(offsetMs: number, active: boolean): number {
  const tick = useSyncExternalStore(active ? subscribeTick : noSubscribe, getTick)
  return tick + offsetMs
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------
export type FocusAction =
  | {
      type: 'start'
      mode: FocusMode
      taskId?: string | null
      projectId?: string | null
      goalId?: string | null
    }
  | { type: 'pause' | 'resume' | 'break' | 'next' | 'discard'; sessionId: string }
  | { type: 'finish'; sessionId: string; correctedEnd?: string | null; confirmLong?: boolean }
  | {
      type: 'context'
      sessionId: string
      taskId?: string | null
      projectId?: string | null
      goalId?: string | null
    }

/** Every action carries a request id, created once per tap and reused on retries. */
export type FocusActionInput = FocusAction & { requestId: string }

function rpcFor(a: FocusActionInput): { fn: string; args: Record<string, unknown> } {
  const base = { p_request_id: a.requestId }
  switch (a.type) {
    case 'start':
      return {
        fn: 'focus_start',
        args: {
          ...base,
          p_mode: a.mode,
          p_task_id: a.taskId ?? null,
          p_project_id: a.projectId ?? null,
          p_goal_id: a.goalId ?? null,
        },
      }
    case 'pause':
      return { fn: 'focus_pause', args: { ...base, p_session_id: a.sessionId } }
    case 'resume':
      return { fn: 'focus_resume', args: { ...base, p_session_id: a.sessionId } }
    case 'break':
      return { fn: 'focus_start_break', args: { ...base, p_session_id: a.sessionId } }
    case 'next':
      return { fn: 'focus_next_interval', args: { ...base, p_session_id: a.sessionId } }
    case 'discard':
      return { fn: 'focus_discard', args: { ...base, p_session_id: a.sessionId } }
    case 'finish':
      return {
        fn: 'focus_finish',
        args: {
          ...base,
          p_session_id: a.sessionId,
          p_corrected_end: a.correctedEnd ?? null,
          p_confirm_long: a.confirmLong ?? false,
        },
      }
    case 'context':
      return {
        fn: 'focus_set_context',
        args: {
          ...base,
          p_session_id: a.sessionId,
          p_task_id: a.taskId ?? null,
          p_project_id: a.projectId ?? null,
          p_goal_id: a.goalId ?? null,
        },
      }
  }
}

function isNetworkError(error: unknown) {
  return toAppError(error).code === 'network'
}

export function useFocusAction() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: FocusActionInput): Promise<ActiveFocus> => {
      const { fn, args } = rpcFor(input)
      const sentAt = Date.now()
      const state = unwrap(await getSupabase().rpc(fn, args)) as unknown as FocusState
      return { state, offsetMs: clockOffsetMs(state.server_now, sentAt, Date.now()) }
    },
    // Safe to retry: the same request id is replayed, so the server applies it at most once.
    retry: (count, error) => count < 3 && isNetworkError(error),
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 5000),
    onSuccess: (result) => {
      const s = result.state.session
      const ended = !s || s.status === 'completed' || s.status === 'discarded'
      qc.setQueryData<ActiveFocus>(focusKeys.active, {
        offsetMs: result.offsetMs,
        state:
          ended && !result.state.needs_review
            ? { ...result.state, session: null, segments: [] }
            : result.state,
      })
      if (!result.state.applied && !result.state.needs_review) {
        toast.info('Timer updated from another tab or device')
      }
      if (result.state.xp_awarded && result.state.xp_awarded > 0) {
        toast.success(`Session saved · +${result.state.xp_awarded} XP`)
      }
      void qc.invalidateQueries({ queryKey: ['focus', 'daily'] })
      void qc.invalidateQueries({ queryKey: focusKeys.history })
      void qc.invalidateQueries({ queryKey: ['xp-total'] })
      void qc.invalidateQueries({ queryKey: ['status'] })
      broadcast()
    },
    onError: () => {
      // Our view may be stale (e.g. another device finished the session): resync.
      void qc.invalidateQueries({ queryKey: focusKeys.active })
    },
  })
}

/** Runs a focus action with a fresh request id. */
export function newRequestId(): string {
  return uuidv4()
}

// ---------------------------------------------------------------------------
// History, daily totals, preferences
// ---------------------------------------------------------------------------
export function useFocusHistory(limit = 50) {
  return useQuery({
    queryKey: focusKeys.history,
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from('focus_sessions')
          .select('*')
          .in('status', ['completed'])
          .order('started_at', { ascending: false })
          .limit(limit)
          .returns<FocusSession[]>(),
      ),
  })
}

export function useDailyTotals(from: DateKey, to: DateKey, enabled = true) {
  return useQuery({
    queryKey: focusKeys.daily(from, to),
    enabled,
    queryFn: async () =>
      unwrap(
        await getSupabase().rpc('focus_daily_totals', { p_from: from, p_to: to }),
      ) as unknown as { day: DateKey; focus_seconds: number }[],
  })
}

export function useTrimSession() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ sessionId, seconds }: { sessionId: string; seconds: number }) =>
      unwrap(
        await getSupabase().rpc('focus_trim_session', {
          p_request_id: newRequestId(),
          p_session_id: sessionId,
          p_focus_seconds: seconds,
        }),
      ) as unknown as FocusState,
    onSuccess: (s) => {
      toast.success(s.xp_removed ? `Session shortened · −${s.xp_removed} XP` : 'Session shortened')
      void qc.invalidateQueries({ queryKey: focusKeys.all })
      void qc.invalidateQueries({ queryKey: ['xp-total'] })
      void qc.invalidateQueries({ queryKey: ['status'] })
      broadcast()
    },
  })
}

export function useDeleteSession() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (sessionId: string) =>
      unwrap(
        await getSupabase().rpc('focus_delete_session', {
          p_request_id: newRequestId(),
          p_session_id: sessionId,
        }),
      ) as unknown as { xp_removed?: number },
    onSuccess: (r) => {
      toast.success(r.xp_removed ? `Session deleted · −${r.xp_removed} XP` : 'Session deleted')
      void qc.invalidateQueries({ queryKey: focusKeys.all })
      void qc.invalidateQueries({ queryKey: ['xp-total'] })
      void qc.invalidateQueries({ queryKey: ['status'] })
      broadcast()
    },
  })
}

export interface FocusPreferences {
  user_id: string
  focus_minutes: number
  short_break_minutes: number
  long_break_minutes: number
  long_break_every: number
  daily_target_minutes: number | null
  abandoned_threshold_minutes: number
  default_mode: FocusMode
}

export const DEFAULT_FOCUS_PREFS: Omit<FocusPreferences, 'user_id'> = {
  focus_minutes: 25,
  short_break_minutes: 5,
  long_break_minutes: 15,
  long_break_every: 4,
  daily_target_minutes: null,
  abandoned_threshold_minutes: 240,
  default_mode: 'stopwatch',
}

export function useFocusPrefs() {
  return useQuery({
    queryKey: focusKeys.prefs,
    queryFn: async () => {
      const row = unwrapMaybe(
        await getSupabase().from('focus_preferences').select('*').maybeSingle<FocusPreferences>(),
      )
      return row ?? { user_id: '', ...DEFAULT_FOCUS_PREFS }
    },
  })
}

export function useSaveFocusPrefs() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (prefs: Omit<FocusPreferences, 'user_id'>) =>
      unwrap(
        await getSupabase()
          .from('focus_preferences')
          .upsert(prefs, { onConflict: 'user_id' })
          .select('*')
          .single<FocusPreferences>(),
      ),
    onSuccess: (p) => qc.setQueryData(focusKeys.prefs, p),
  })
}
