import { msSinceLocalMidnight } from '@/lib/dates'
import { useCalendarContext } from '@/features/profile/api'
import { useDailyTotals } from './api'
import { openSegment } from './domain'
import type { useFocusTimer } from './useFocusTimer'

/**
 * Focus seconds today: finished segments (server, split at local midnight) plus the live part
 * of a running segment since local midnight (Pomodoro capped at the interval end).
 */
export function useTodayFocus(timer: ReturnType<typeof useFocusTimer>) {
  const { today, timezone } = useCalendarContext()
  const daily = useDailyTotals(today, today)
  const closed = daily.data?.[0]?.focus_seconds ?? 0
  const open = openSegment(timer.segments)
  let live = 0
  if (open && timer.view.phase === 'focus') {
    const openMs = timer.now - Date.parse(open.started_at)
    const capped =
      timer.view.mode === 'pomodoro'
        ? Math.min(openMs, Math.max(0, timer.view.focusMs - closedBefore(timer)))
        : openMs
    live = Math.max(0, Math.min(capped, msSinceLocalMidnight(timezone, timer.now))) / 1000
  }
  return { seconds: closed + live, loading: daily.isPending }
}

/** Focus in closed segments of the active session (ms). */
function closedBefore(timer: ReturnType<typeof useFocusTimer>): number {
  return timer.segments.reduce(
    (sum, s) => (s.ended_at ? sum + (Date.parse(s.ended_at) - Date.parse(s.started_at)) : sum),
    0,
  )
}
