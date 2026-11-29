import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ChevronDown, Pause, Play, SkipForward, Square, Timer, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { ErrorState, EmptyState } from '@/components/States'
import { InlineSpinner } from '@/components/FullPageSpinner'
import { msSinceLocalMidnight } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { useGoals } from '@/features/goals/api'
import { useProjects } from '@/features/projects/api'
import { useCalendarContext } from '@/features/profile/api'
import { useTasks } from '@/features/tasks/api'
import { useDailyTotals, useFocusHistory } from './api'
import { ContextPicker } from './ContextPicker'
import { NO_CONTEXT, describeContext, type FocusContext } from './context'
import {
  formatClock,
  formatDuration,
  openSegment,
  openSegmentStart,
  type FocusMode,
} from './domain'
import { ReviewDialog } from './ReviewDialog'
import { SessionList } from './SessionList'
import { useFocusTimer } from './useFocusTimer'

export function FocusPage() {
  const t = useFocusTimer()
  const { data: tasks = [] } = useTasks()
  const { data: projects = [] } = useProjects()
  const { data: goals = [] } = useGoals()
  const { today, timezone } = useCalendarContext()
  const daily = useDailyTotals(today, today)
  const history = useFocusHistory(10)

  const [mode, setMode] = useState<FocusMode | null>(null)
  const [params] = useSearchParams()
  const [ctx, setCtx] = useState<FocusContext>(() => {
    const task = params.get('task')
    return task ? { taskId: task, projectId: null, goalId: null } : NO_CONTEXT
  })
  const [pickerOpen, setPickerOpen] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [reviewRequested, setReviewRequested] = useState(false)
  const [reviewDismissedFor, setReviewDismissedFor] = useState<string | null>(null)

  const { session, segments, view, now } = t
  const idle = view.phase === 'idle'
  const effectiveMode: FocusMode = session?.mode ?? mode ?? t.prefs?.default_mode ?? 'stopwatch'
  const activeCtx: FocusContext = session
    ? { taskId: session.task_id, projectId: session.project_id, goalId: session.goal_id }
    : ctx
  const label = describeContext(activeCtx, tasks, projects, goals)

  // --- Pomodoro transitions: auto-start the break when the interval ends (tab open). ---
  const autoBreakKey = useRef<string | null>(null)
  useEffect(() => {
    if (!session || view.mode !== 'pomodoro' || view.phase !== 'focus' || !view.intervalComplete)
      return
    const key = `${session.id}:${session.interval_index}`
    if (autoBreakKey.current === key || t.busy) return
    autoBreakKey.current = key
    navigator.vibrate?.(200)
    void t.run({ type: 'break', sessionId: session.id })
  }, [session, view.mode, view.phase, view.intervalComplete, t])

  const breakDoneKey = useRef<string | null>(null)
  useEffect(() => {
    if (!session || view.phase !== 'break' || !view.breakComplete) return
    const key = `${session.id}:${session.interval_index}`
    if (breakDoneKey.current === key) return
    breakDoneKey.current = key
    navigator.vibrate?.([150, 100, 150])
  }, [session, view.phase, view.breakComplete])

  // --- Tab title shows the timer while it runs. ---
  useEffect(() => {
    if (idle) {
      document.title = 'Project Ascend'
      return
    }
    const prefix = view.phase === 'break' ? 'Break' : view.phase === 'paused' ? 'Paused' : 'Focus'
    document.title = `${formatClock(view.displayMs)} · ${prefix} · Ascend`
    return () => {
      document.title = 'Project Ascend'
    }
  }, [idle, view.displayMs, view.phase])

  // --- Abandoned-session review ---
  const open = openSegment(segments)
  const showReview =
    !!session && !!open && (reviewRequested || view.abandoned) && reviewDismissedFor !== open.id

  // --- Today's total: finished segments (server, split at midnight) + live part since midnight. ---
  const closedToday = daily.data?.[0]?.focus_seconds ?? 0
  const liveToday = useMemo(() => {
    if (!open || view.phase !== 'focus') return 0
    const sinceMidnight = msSinceLocalMidnight(timezone, now)
    const openMs = now - Date.parse(open.started_at)
    // Pomodoro: never count past the interval end.
    const capped = view.mode === 'pomodoro' ? Math.min(openMs, view.focusMs) : openMs
    return Math.max(0, Math.min(capped, sinceMidnight)) / 1000
  }, [open, view.phase, view.mode, view.focusMs, timezone, now])
  const todaySeconds = closedToday + liveToday
  const target = t.prefs?.daily_target_minutes ?? null

  if (t.loading) return <InlineSpinner label="Loading timer" />
  if (t.error) return <ErrorState error={t.error} onRetry={() => void t.refetch()} />

  const start = () =>
    void t.run({
      type: 'start',
      mode: effectiveMode,
      taskId: ctx.taskId,
      projectId: ctx.projectId,
      goalId: ctx.goalId,
    })

  const finish = async () => {
    if (!session) return
    const result = await t.run({ type: 'finish', sessionId: session.id })
    if (result.state.needs_review) setReviewRequested(true)
  }

  const statusText =
    view.phase === 'idle'
      ? 'Ready'
      : view.phase === 'paused'
        ? 'Paused'
        : view.phase === 'break'
          ? view.breakComplete
            ? 'Break over'
            : `${view.breakKind === 'long' ? 'Long' : 'Short'} break`
          : view.mode === 'pomodoro'
            ? `Focus · interval ${view.intervalsDone + 1}`
            : 'Focusing'

  return (
    <div className="mx-auto grid max-w-xl gap-6">
      <h1 className="sr-only">Focus</h1>

      {/* Mode */}
      <div
        role="radiogroup"
        aria-label="Timer mode"
        className="mx-auto grid w-full max-w-xs grid-cols-2 rounded-lg bg-muted p-1"
      >
        {(['stopwatch', 'pomodoro'] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={effectiveMode === m}
            disabled={!idle}
            onClick={() => setMode(m)}
            className={cn(
              'rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors disabled:cursor-not-allowed',
              effectiveMode === m && 'bg-background text-foreground shadow-xs',
            )}
          >
            {m === 'stopwatch' ? 'Stopwatch' : 'Pomodoro'}
          </button>
        ))}
      </div>

      {/* What it's for */}
      <button
        type="button"
        onClick={() => setPickerOpen(true)}
        className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 text-left transition-colors hover:border-primary/40"
        aria-label={`Focusing on: ${label.title}. Change`}
      >
        <div className="min-w-0 flex-1">
          <p
            className={cn(
              'truncate font-medium',
              !activeCtx.taskId &&
                !activeCtx.projectId &&
                !activeCtx.goalId &&
                'text-muted-foreground',
            )}
          >
            {label.title}
          </p>
          {label.subtitle && (
            <p className="truncate text-xs text-muted-foreground">{label.subtitle}</p>
          )}
        </div>
        <ChevronDown className="size-4 text-muted-foreground" aria-hidden />
      </button>

      {/* Clock */}
      <section aria-label="Timer" className="grid justify-items-center gap-3 py-2">
        <p className="text-sm font-medium text-muted-foreground" aria-live="polite">
          {statusText}
        </p>
        <p
          className={cn(
            'text-7xl font-semibold tracking-tight tabular sm:text-8xl',
            view.phase === 'paused' && 'text-muted-foreground',
            view.phase === 'break' && 'text-success',
          )}
          role="timer"
          aria-label={`${view.countdown ? 'Remaining' : 'Elapsed'} ${formatClock(view.displayMs)}`}
        >
          {idle && effectiveMode === 'pomodoro'
            ? formatClock((t.prefs?.focus_minutes ?? 25) * 60_000)
            : formatClock(view.displayMs)}
        </p>
        {view.progress !== null && (
          <Progress
            value={view.progress * 100}
            className="h-1.5 w-56"
            aria-label="Interval progress"
          />
        )}
        {view.mode === 'pomodoro' && view.phase !== 'idle' && (
          <p className="text-xs text-muted-foreground">
            {formatDuration(view.focusMs / 1000)} focused this session
          </p>
        )}
      </section>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        {idle && (
          <Button
            size="lg"
            className="h-14 min-w-44 rounded-full bg-focus text-base text-focus-foreground hover:bg-focus/90"
            onClick={start}
            disabled={t.busy}
          >
            <Play aria-hidden className="size-5" /> Start
          </Button>
        )}
        {view.phase === 'focus' && session && (
          <Button
            size="lg"
            variant="secondary"
            className="h-14 min-w-36 rounded-full text-base"
            onClick={() => void t.run({ type: 'pause', sessionId: session.id })}
            disabled={t.busy}
          >
            <Pause aria-hidden className="size-5" /> Pause
          </Button>
        )}
        {view.phase === 'paused' && session && (
          <Button
            size="lg"
            className="h-14 min-w-36 rounded-full bg-focus text-base text-focus-foreground hover:bg-focus/90"
            onClick={() => void t.run({ type: 'resume', sessionId: session.id })}
            disabled={t.busy}
          >
            <Play aria-hidden className="size-5" /> Resume
          </Button>
        )}
        {view.phase === 'break' && session && (
          <Button
            size="lg"
            className="h-14 min-w-44 rounded-full bg-focus text-base text-focus-foreground hover:bg-focus/90"
            onClick={() => void t.run({ type: 'next', sessionId: session.id })}
            disabled={t.busy}
          >
            <SkipForward aria-hidden className="size-5" />{' '}
            {view.breakComplete ? 'Start next interval' : 'Skip break'}
          </Button>
        )}
        {!idle && session && (
          <>
            <Button
              size="lg"
              variant="outline"
              className="h-14 rounded-full"
              onClick={() => void finish()}
              disabled={t.busy}
            >
              <Square aria-hidden className="size-4" /> Finish
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="size-14 rounded-full text-muted-foreground"
              aria-label="Discard session"
              onClick={() => setConfirmDiscard(true)}
              disabled={t.busy}
            >
              <Trash2 aria-hidden className="size-5" />
            </Button>
          </>
        )}
      </div>

      {/* Today */}
      <section aria-labelledby="today-focus" className="rounded-xl border bg-card p-4">
        <div className="flex items-baseline justify-between">
          <h2 id="today-focus" className="text-sm font-medium">
            Focus today
          </h2>
          <p className="text-sm tabular">
            <span className="font-semibold">{formatDuration(todaySeconds)}</span>
            {target && (
              <span className="text-muted-foreground"> / {formatDuration(target * 60)}</span>
            )}
          </p>
        </div>
        {target ? (
          <Progress
            value={Math.min(100, (todaySeconds / (target * 60)) * 100)}
            className="mt-3 h-1.5"
            aria-label="Daily focus target"
          />
        ) : (
          <p className="mt-1 text-xs text-muted-foreground">
            Set a daily target in{' '}
            <Link to="/settings" className="underline">
              Settings
            </Link>
            .
          </p>
        )}
      </section>

      {/* Recent sessions */}
      <section aria-labelledby="recent-sessions">
        <h2 id="recent-sessions" className="mb-2 text-sm font-medium">
          Recent sessions
        </h2>
        {history.isPending ? (
          <InlineSpinner label="Loading sessions" />
        ) : (history.data ?? []).length === 0 ? (
          <EmptyState
            icon={Timer}
            title="No sessions yet"
            description="Finished sessions appear here."
          />
        ) : (
          <SessionList
            sessions={history.data ?? []}
            tasks={tasks}
            projects={projects}
            goals={goals}
            timezone={timezone}
          />
        )}
      </section>

      <ContextPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        tasks={tasks}
        projects={projects}
        goals={goals}
        value={activeCtx}
        onSelect={(next) => {
          if (session) void t.run({ type: 'context', sessionId: session.id, ...next })
          else setCtx(next)
        }}
      />
      <ConfirmDialog
        open={confirmDiscard}
        onOpenChange={setConfirmDiscard}
        title="Discard this session?"
        description="The time won’t be saved and earns no XP."
        confirmLabel="Discard"
        destructive
        onConfirm={() => session && void t.run({ type: 'discard', sessionId: session.id })}
      />
      {showReview && session && open && (
        <ReviewDialog
          key={open.id}
          open
          segmentStart={openSegmentStart(segments)}
          serverNowMs={now}
          thresholdMinutes={t.threshold}
          busy={t.busy}
          onCorrect={(endIso) => {
            void t.run({ type: 'finish', sessionId: session.id, correctedEnd: endIso })
            setReviewRequested(false)
          }}
          onConfirmLong={() => {
            void t.run({ type: 'finish', sessionId: session.id, confirmLong: true })
            setReviewRequested(false)
          }}
          onDiscard={() => {
            void t.run({ type: 'discard', sessionId: session.id })
            setReviewRequested(false)
          }}
          onKeepGoing={() => {
            setReviewDismissedFor(open.id)
            setReviewRequested(false)
          }}
        />
      )}
    </div>
  )
}
