/**
 * Focus timer logic — pure functions, no React, no I/O (unit tested in domain.test.ts).
 *
 * The displayed time is ALWAYS derived from server timestamps:
 *   elapsed = Σ closed segments + (estimated server now − open segment start)
 * A UI tick only re-renders; it never accumulates time.
 */

export type FocusMode = 'stopwatch' | 'pomodoro'
export type FocusStatus = 'running' | 'paused' | 'break' | 'completed' | 'discarded'

export interface PomodoroConfig {
  focus_minutes: number
  short_break_minutes: number
  long_break_minutes: number
  long_break_every: number
}

export interface FocusSession {
  id: string
  user_id: string
  mode: FocusMode
  status: FocusStatus
  task_id: string | null
  project_id: string | null
  goal_id: string | null
  config: Partial<PomodoroConfig>
  interval_index: number
  interval_focus_base: number
  break_kind: 'short' | 'long' | null
  break_started_at: string | null
  started_at: string
  ended_at: string | null
  total_focus_seconds: number
  note: string | null
  created_at: string
  updated_at: string
}

export interface FocusSegment {
  id: string
  started_at: string
  ended_at: string | null
}

/** Shape returned by every focus RPC. */
export interface FocusState {
  applied: boolean
  server_now: string
  session: FocusSession | null
  segments: FocusSegment[]
  needs_review?: boolean
  threshold_minutes?: number
  xp_awarded?: number
  xp_removed?: number
}

const ms = (iso: string) => Date.parse(iso)

/**
 * Estimated (server clock − device clock), using the midpoint of the request round trip.
 * Add it to Date.now() to get the server's "now".
 */
export function clockOffsetMs(
  serverNowIso: string,
  sentAtMs: number,
  receivedAtMs: number,
): number {
  return ms(serverNowIso) - (sentAtMs + receivedAtMs) / 2
}

export function openSegment(segments: FocusSegment[]): FocusSegment | undefined {
  return segments.find((s) => s.ended_at === null)
}

export function closedFocusMs(segments: FocusSegment[]): number {
  return segments.reduce(
    (sum, s) => (s.ended_at ? sum + Math.max(0, ms(s.ended_at) - ms(s.started_at)) : sum),
    0,
  )
}

export function openFocusMs(segments: FocusSegment[], nowMs: number): number {
  const open = openSegment(segments)
  return open ? Math.max(0, nowMs - ms(open.started_at)) : 0
}

export type TimerPhase = 'idle' | 'focus' | 'paused' | 'break'

export interface TimerView {
  phase: TimerPhase
  mode: FocusMode | null
  /** Total verified focus so far (Pomodoro open part capped at the interval end). */
  focusMs: number
  /** The big number: elapsed for stopwatch, remaining for Pomodoro focus/break. */
  displayMs: number
  countdown: boolean
  /** 0–1 progress of the current Pomodoro interval or break. */
  progress: number | null
  intervalComplete: boolean
  breakComplete: boolean
  breakKind: 'short' | 'long' | null
  /** Current open segment is longer than the abandoned-session threshold. */
  abandoned: boolean
  /** Completed Pomodoro focus intervals. */
  intervalsDone: number
}

const IDLE: TimerView = {
  phase: 'idle',
  mode: null,
  focusMs: 0,
  displayMs: 0,
  countdown: false,
  progress: null,
  intervalComplete: false,
  breakComplete: false,
  breakKind: null,
  abandoned: false,
  intervalsDone: 0,
}

export function timerView(
  session: FocusSession | null,
  segments: FocusSegment[],
  nowMs: number,
  abandonedThresholdMinutes = 240,
): TimerView {
  if (!session || session.status === 'completed' || session.status === 'discarded') return IDLE

  const closed = closedFocusMs(segments)
  const open = openFocusMs(segments, nowMs)
  const openSeg = openSegment(segments)
  const abandoned = !!openSeg && nowMs - ms(openSeg.started_at) > abandonedThresholdMinutes * 60_000
  const phase: TimerPhase =
    session.status === 'running' ? 'focus' : session.status === 'paused' ? 'paused' : 'break'

  if (session.mode === 'stopwatch') {
    const focusMs = closed + open
    return {
      ...IDLE,
      phase,
      mode: 'stopwatch',
      focusMs,
      displayMs: focusMs,
      abandoned,
    }
  }

  const cfg = session.config
  const intervalMs = (cfg.focus_minutes ?? 25) * 60_000

  if (session.status === 'break') {
    const kind = session.break_kind ?? 'short'
    const breakMs =
      (kind === 'long' ? (cfg.long_break_minutes ?? 15) : (cfg.short_break_minutes ?? 5)) * 60_000
    const elapsed = session.break_started_at ? Math.max(0, nowMs - ms(session.break_started_at)) : 0
    return {
      ...IDLE,
      phase,
      mode: 'pomodoro',
      focusMs: closed,
      displayMs: Math.max(0, breakMs - elapsed),
      countdown: true,
      progress: Math.min(1, elapsed / breakMs),
      breakComplete: elapsed >= breakMs,
      breakKind: kind,
      intervalsDone: session.interval_index,
    }
  }

  const before = session.interval_focus_base * 1000
  const intervalClosed = Math.max(0, closed - before)
  const remainingBeforeOpen = Math.max(0, intervalMs - intervalClosed)
  const openCapped = Math.min(open, remainingBeforeOpen)
  const intervalElapsed = intervalClosed + openCapped
  return {
    ...IDLE,
    phase,
    mode: 'pomodoro',
    focusMs: closed + openCapped,
    displayMs: Math.max(0, intervalMs - intervalElapsed),
    countdown: true,
    progress: Math.min(1, intervalElapsed / intervalMs),
    intervalComplete: intervalElapsed >= intervalMs,
    abandoned,
    intervalsDone: session.interval_index,
  }
}

/** 05:07 · 1:05:07 */
export function formatClock(totalMs: number): string {
  const total = Math.max(0, Math.floor(totalMs / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const mm = String(m).padStart(2, '0')
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

/** 0m · 45s · 25m · 1h 5m · 12h */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  if (s < 60) return s === 0 ? '0m' : `${s}s`
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (h === 0) return `${m}m`
  return m === 0 ? `${h}h` : `${h}h ${m}m`
}

/** Start of the open segment (for "When did you stop?" defaults). */
export function openSegmentStart(segments: FocusSegment[]): Date | null {
  const open = openSegment(segments)
  return open ? new Date(open.started_at) : null
}
