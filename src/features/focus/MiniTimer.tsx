import { Link, useLocation } from 'react-router'
import { Pause, Play, Timer } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatClock } from './domain'
import { useFocusSync } from './api'
import { useFocusTimer } from './useFocusTimer'

/**
 * Floating pill shown on every screen (except Focus itself) while a session is active.
 * Also mounts cross-tab sync for the whole signed-in app.
 */
export function MiniTimer() {
  useFocusSync()
  const { pathname } = useLocation()
  const t = useFocusTimer()
  const { session, view } = t
  if (!session || view.phase === 'idle' || pathname === '/focus') return null

  const label = view.phase === 'break' ? 'Break' : view.phase === 'paused' ? 'Paused' : 'Focus'

  return (
    <div className="fixed inset-x-0 bottom-20 z-40 flex justify-center px-4 md:bottom-6 md:left-60">
      <div className="flex items-center gap-1 rounded-full border bg-popover p-1 shadow-lg">
        <Link
          to="/focus"
          className="flex items-center gap-2 rounded-full px-3 py-1.5 text-sm"
          aria-label={`${label} ${formatClock(view.displayMs)}. Open timer`}
        >
          <Timer
            className={cn(
              'size-4',
              view.phase === 'focus' ? 'text-focus' : 'text-muted-foreground',
            )}
            aria-hidden
          />
          <span className="text-muted-foreground">{label}</span>
          <span className="font-semibold tabular">{formatClock(view.displayMs)}</span>
        </Link>
        {(view.phase === 'focus' || view.phase === 'paused') && (
          <button
            type="button"
            disabled={t.busy}
            onClick={() =>
              void t.run({
                type: view.phase === 'focus' ? 'pause' : 'resume',
                sessionId: session.id,
              })
            }
            className="grid size-8 place-items-center rounded-full bg-muted hover:bg-accent"
            aria-label={view.phase === 'focus' ? 'Pause timer' : 'Resume timer'}
          >
            {view.phase === 'focus' ? (
              <Pause className="size-4" aria-hidden />
            ) : (
              <Play className="size-4" aria-hidden />
            )}
          </button>
        )}
      </div>
    </div>
  )
}
