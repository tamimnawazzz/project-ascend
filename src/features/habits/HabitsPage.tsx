import { useMemo, useState } from 'react'
import { Check, Flame, Plus, Sprout } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { EmptyState, ErrorState } from '@/components/States'
import { InlineSpinner } from '@/components/FullPageSpinner'
import { ItemActions } from '@/components/ItemActions'
import { addDays, formatDateKey, todayInTimezone, WEEKDAY_LABELS, type DateKey } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { useGoals } from '@/features/goals/api'
import { useCalendarContext } from '@/features/profile/api'
import {
  useDeleteHabit,
  useHabitLogs,
  useHabits,
  useSaveHabit,
  useToggleHabit,
  type Habit,
} from './api'
import { habitStats, recentDays, type HabitLike } from './domain'
import { HabitFormDialog } from './HabitFormDialog'

export function HabitsPage() {
  const { today, timezone, ready } = useCalendarContext()
  const habits = useHabits()
  const logs = useHabitLogs(today, 400, ready)
  const { data: goals = [] } = useGoals()
  const [show, setShow] = useState<'active' | 'archived'>('active')
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<Habit | null>(null)

  const doneByHabit = useMemo(() => {
    const m = new Map<string, Set<DateKey>>()
    for (const l of logs.data ?? []) {
      if (!m.has(l.habit_id)) m.set(l.habit_id, new Set())
      m.get(l.habit_id)!.add(l.log_date)
    }
    return m
  }, [logs.data])

  if (habits.isPending || !ready) return <InlineSpinner label="Loading habits" />
  if (habits.isError)
    return <ErrorState error={habits.error} onRetry={() => void habits.refetch()} />

  const list = habits.data.filter((h) => h.status === show)
  const like = (h: Habit): HabitLike => ({
    schedule: h.schedule,
    weekdays: h.weekdays,
    createdDay: todayInTimezone(timezone, new Date(h.created_at)),
  })
  const todayList = list.filter(
    (h) => show === 'active' && habitStats(like(h), new Set(), today).scheduledToday,
  )
  const doneToday = todayList.filter((h) => doneByHabit.get(h.id)?.has(today)).length

  return (
    <>
      <PageHeader
        title="Habits"
        description={
          show === 'active' && todayList.length > 0
            ? `${doneToday} of ${todayList.length} done today`
            : 'Small things, done consistently.'
        }
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus aria-hidden /> New habit
          </Button>
        }
      />
      <Tabs value={show} onValueChange={(v) => setShow(v as typeof show)} className="mb-4">
        <TabsList>
          <TabsTrigger value="active">Active</TabsTrigger>
          <TabsTrigger value="archived">Archived</TabsTrigger>
        </TabsList>
      </Tabs>

      {list.length === 0 ? (
        <EmptyState
          icon={Sprout}
          title={show === 'active' ? 'No habits yet' : 'No archived habits'}
          description="Start with one small habit you can do every day."
          action={
            show === 'active' && (
              <Button onClick={() => setCreating(true)}>
                <Plus aria-hidden /> Create a habit
              </Button>
            )
          }
        />
      ) : (
        <ul className="grid gap-3">
          {list.map((h) => (
            <HabitCard
              key={h.id}
              habit={h}
              like={like(h)}
              done={doneByHabit.get(h.id) ?? new Set()}
              today={today}
              goalTitle={goals.find((g) => g.id === h.goal_id)?.title}
              onEdit={() => setEditing(h)}
            />
          ))}
        </ul>
      )}

      <HabitFormDialog open={creating} onOpenChange={setCreating} />
      <HabitFormDialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        habit={editing ?? undefined}
      />
    </>
  )
}

function HabitCard({
  habit,
  like,
  done,
  today,
  goalTitle,
  onEdit,
}: {
  habit: Habit
  like: HabitLike
  done: Set<DateKey>
  today: DateKey
  goalTitle?: string
  onEdit: () => void
}) {
  const toggle = useToggleHabit()
  const save = useSaveHabit()
  const remove = useDeleteHabit()
  const stats = habitStats(like, done, today)
  const cells = recentDays(like, done, today, 7)
  const archived = habit.status === 'archived'
  const scheduleText =
    habit.schedule === 'daily'
      ? 'Every day'
      : habit.weekdays.map((d) => WEEKDAY_LABELS[d]).join(', ')

  const canToggle = (day: DateKey) => !archived && day >= addDays(today, -1) && day <= today

  return (
    <li className="rounded-xl border bg-card p-4">
      <div className="flex items-start gap-3">
        <button
          type="button"
          disabled={!stats.scheduledToday || archived || toggle.isPending}
          onClick={() =>
            toggle.mutate({ habitId: habit.id, day: today, complete: !stats.doneToday })
          }
          aria-pressed={stats.doneToday}
          aria-label={
            stats.scheduledToday
              ? `${stats.doneToday ? 'Undo' : 'Check in'} "${habit.title}" for today`
              : `"${habit.title}" is not scheduled today`
          }
          className={cn(
            'grid size-11 shrink-0 place-items-center rounded-full border-2 transition-colors disabled:cursor-not-allowed disabled:opacity-40',
            stats.doneToday
              ? 'border-success bg-success text-white'
              : 'border-muted-foreground/30 hover:border-success hover:text-success',
          )}
        >
          <Check className="size-5" aria-hidden />
        </button>
        <div className="min-w-0 flex-1">
          <p className="leading-snug font-medium">{habit.title}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {scheduleText}
            {goalTitle && ` · ${goalTitle}`}
            {!stats.scheduledToday && !archived && ' · not today'}
          </p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Flame className={cn('size-3.5', stats.current > 0 && 'text-warning')} aria-hidden />
              <span className="font-medium text-foreground tabular">{stats.current}</span> streak
            </span>
            <span>
              Best <span className="font-medium text-foreground tabular">{stats.longest}</span>
            </span>
            {stats.rate !== null && (
              <span>
                <span className="font-medium text-foreground tabular">
                  {Math.round(stats.rate * 100)}%
                </span>{' '}
                last 30 days
              </span>
            )}
          </div>
        </div>
        <ItemActions
          label="habit"
          archived={archived}
          onEdit={onEdit}
          onArchiveToggle={() =>
            save.mutate({ id: habit.id, input: { status: archived ? 'active' : 'archived' } })
          }
          onDelete={() => remove.mutate(habit.id)}
          deleteDescription="The habit and its check-in history are deleted. XP already earned is kept. This cannot be undone — consider archiving instead."
        />
      </div>

      {/* Last 7 days */}
      <ol aria-label="Last 7 days" className="mt-3 grid grid-cols-7 gap-1.5">
        {cells.map((c) => {
          const label = `${formatDateKey(c.day, { weekday: 'long', day: 'numeric', month: 'short' })}: ${
            !c.scheduled
              ? 'not scheduled'
              : c.done
                ? 'done'
                : c.day === today
                  ? 'not yet'
                  : 'missed'
          }`
          return (
            <li key={c.day} className="grid justify-items-center gap-1">
              <span className="text-[10px] text-muted-foreground">
                {formatDateKey(c.day, { weekday: 'narrow' })}
              </span>
              <button
                type="button"
                title={label}
                aria-label={label}
                disabled={!c.scheduled || !canToggle(c.day) || toggle.isPending}
                onClick={() => toggle.mutate({ habitId: habit.id, day: c.day, complete: !c.done })}
                className={cn(
                  'grid size-7 place-items-center rounded-md border text-[10px] disabled:cursor-default',
                  !c.scheduled && 'border-dashed border-border/60 bg-transparent',
                  c.scheduled && c.done && 'border-success bg-success/20 text-success',
                  c.scheduled && !c.done && c.day !== today && 'border-border bg-muted/50',
                  c.scheduled && !c.done && c.day === today && 'border-primary/60',
                )}
              >
                {c.done ? <Check className="size-3.5" aria-hidden /> : null}
              </button>
            </li>
          )
        })}
      </ol>
    </li>
  )
}
