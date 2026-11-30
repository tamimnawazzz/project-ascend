import { lazy, Suspense } from 'react'
import { Link } from 'react-router'
import { ArrowRight, CalendarCheck, Flame, Play, Sparkles, Target, Timer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { EmptyState } from '@/components/States'
import { InlineSpinner } from '@/components/FullPageSpinner'
import { addDays, formatDateKey } from '@/lib/dates'
import { useProfile, useCalendarContext } from '@/features/profile/api'
import { goalProgress, useAllMilestones, useGoals } from '@/features/goals/api'
import { useOccurrences, useSchedules, useTasks, useXpTotal } from '@/features/tasks/api'
import { itemsForDay } from '@/features/tasks/domain'
import { TaskList } from '@/features/tasks/TaskList'
import { formatClock, formatDuration } from '@/features/focus/domain'
import { useFocusTimer } from '@/features/focus/useFocusTimer'
import { useTodayFocus } from '@/features/focus/useTodayFocus'
import { useBreakdown, useRecords, useSeries, NO_FILTERS } from '@/features/analytics/api'
import { alignSeries } from '@/features/analytics/shape'

// The chart library is large; load it after the rest of the dashboard has rendered.
const FocusBars = lazy(async () => ({
  default: (await import('@/features/analytics/charts/charts')).FocusBars,
}))

function greeting(hour: number): string {
  if (hour < 5) return 'Good night'
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

export function HomePage() {
  const { data: profile } = useProfile()
  const { today, timezone, ready } = useCalendarContext()
  const timer = useFocusTimer()
  const todayFocus = useTodayFocus(timer)
  const records = useRecords()
  const xp = useXpTotal()
  const last7 = { from: addDays(today, -6), to: today }
  const week = useSeries(ready ? last7 : null, 'day', NO_FILTERS)
  const goalWeek = useBreakdown(ready ? last7 : null, 'goal', NO_FILTERS)
  const tasks = useTasks()
  const schedules = useSchedules()
  const occurrences = useOccurrences(today, today, ready)
  const { data: goals = [] } = useGoals()
  const { data: milestones } = useAllMilestones()

  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      hour: '2-digit',
      hourCycle: 'h23',
    }).format(new Date()),
  )
  const name = profile?.display_name
  const target = timer.prefs?.daily_target_minutes ?? null
  const recurring = new Set((schedules.data ?? []).map((s) => s.task_id))
  const plan = itemsForDay(today, tasks.data ?? [], occurrences.data ?? [], recurring)
  const openPlan = plan.filter((i) => !i.done)
  const active = timer.view.phase !== 'idle'
  const activeGoals = goals
    .filter((g) => g.status === 'active')
    .sort((a, b) => (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999'))
    .slice(0, 4)
  const goalSeconds = new Map((goalWeek.data ?? []).map((r) => [r.id, r.focus_seconds]))

  return (
    <div className="grid gap-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
          {greeting(hour)}
          {name ? `, ${name}` : ''}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {formatDateKey(today, { weekday: 'long', day: 'numeric', month: 'long' })}
        </p>
      </div>

      {/* Focus today + quick start */}
      <section aria-labelledby="focus-today" className="rounded-xl border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 id="focus-today" className="text-sm text-muted-foreground">
              Focus today
            </h2>
            <p className="mt-1 text-3xl font-semibold tracking-tight tabular">
              {formatDuration(todayFocus.seconds)}
              {target && (
                <span className="text-base font-normal text-muted-foreground">
                  {' '}
                  / {formatDuration(target * 60)}
                </span>
              )}
            </p>
          </div>
          <Button
            asChild
            size="lg"
            className="h-12 rounded-full bg-focus px-6 text-focus-foreground hover:bg-focus/90"
          >
            <Link to="/focus">
              {active ? (
                <>
                  <Timer aria-hidden /> {timer.view.phase === 'paused' ? 'Paused' : 'Focusing'} ·{' '}
                  <span className="tabular">{formatClock(timer.view.displayMs)}</span>
                </>
              ) : (
                <>
                  <Play aria-hidden /> Start focus
                </>
              )}
            </Link>
          </Button>
        </div>
        {target ? (
          <Progress
            value={Math.min(100, (todayFocus.seconds / (target * 60)) * 100)}
            className="mt-4 h-2"
            aria-label="Daily focus target"
          />
        ) : (
          <p className="mt-2 text-xs text-muted-foreground">
            Set a daily target in{' '}
            <Link to="/settings" className="underline">
              Settings
            </Link>
            .
          </p>
        )}
      </section>

      {/* Key numbers */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl border bg-card p-4">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Flame className="size-3.5" aria-hidden /> Streak
          </p>
          <p className="mt-1 text-xl font-semibold tabular">
            {records.data?.current_streak ?? 0}
            <span className="text-sm font-normal text-muted-foreground"> days</span>
          </p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Timer className="size-3.5" aria-hidden /> 7 days
          </p>
          <p className="mt-1 text-xl font-semibold tabular">
            {formatDuration((week.data ?? []).reduce((s, d) => s + d.focus_seconds, 0))}
          </p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Sparkles className="size-3.5" aria-hidden /> Total XP
          </p>
          <p className="mt-1 text-xl font-semibold tabular">{xp.data ?? 0}</p>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Today's plan */}
        <section aria-labelledby="plan-h">
          <div className="mb-2 flex items-baseline justify-between">
            <h2 id="plan-h" className="text-sm font-medium">
              Today’s plan <span className="text-muted-foreground">· {openPlan.length} open</span>
            </h2>
            <Link
              to="/tasks?view=today"
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              All tasks <ArrowRight className="size-3" aria-hidden />
            </Link>
          </div>
          {tasks.isPending || occurrences.isPending ? (
            <InlineSpinner label="Loading plan" />
          ) : plan.length === 0 ? (
            <EmptyState
              icon={CalendarCheck}
              title="Nothing planned yet"
              description="Plan a few tasks for today, then focus on them one by one."
              action={
                <Button asChild variant="outline" size="sm">
                  <Link to="/tasks?view=today">Plan today</Link>
                </Button>
              }
            />
          ) : (
            <TaskList items={plan.slice(0, 6)} label="Today’s plan" />
          )}
        </section>

        {/* Last 7 days */}
        <section aria-labelledby="week-h" className="rounded-xl border bg-card p-4">
          <div className="mb-2 flex items-baseline justify-between">
            <h2 id="week-h" className="text-sm font-medium">
              Focus, last 7 days
            </h2>
            <Link
              to="/analytics"
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              Analytics <ArrowRight className="size-3" aria-hidden />
            </Link>
          </div>
          {week.isPending ? (
            <InlineSpinner />
          ) : (
            <Suspense fallback={<div style={{ height: 180 }} aria-hidden />}>
              <FocusBars
                data={alignSeries(week.data ?? [], undefined, 'day')}
                currentLabel="Focus per day"
                height={180}
              />
            </Suspense>
          )}
        </section>
      </div>

      {/* Goals */}
      <section aria-labelledby="goals-h">
        <div className="mb-2 flex items-baseline justify-between">
          <h2 id="goals-h" className="text-sm font-medium">
            Active goals
          </h2>
          <Link
            to="/goals"
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            All goals <ArrowRight className="size-3" aria-hidden />
          </Link>
        </div>
        {activeGoals.length === 0 ? (
          <EmptyState
            icon={Target}
            title="No active goals"
            description="Goals give your focus time a direction."
            action={
              <Button asChild variant="outline" size="sm">
                <Link to="/goals">Create a goal</Link>
              </Button>
            }
          />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {activeGoals.map((g) => {
              const pct = goalProgress(
                g,
                milestones?.filter((m) => m.goal_id === g.id),
              )
              return (
                <li key={g.id}>
                  <Link
                    to={`/goals/${g.id}`}
                    className="block rounded-xl border bg-card p-4 hover:border-primary/40"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate font-medium">{g.title}</p>
                      <p className="shrink-0 text-xs text-muted-foreground tabular">
                        {formatDuration(goalSeconds.get(g.id) ?? 0)} · 7 days
                      </p>
                    </div>
                    <div className="mt-3 flex items-center gap-3">
                      <Progress value={pct} className="h-1.5" aria-label={`${g.title} progress`} />
                      <span className="text-xs text-muted-foreground tabular">{pct}%</span>
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
