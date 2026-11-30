import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import {
  CalendarDays,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Flag,
  Milestone,
  Plus,
  Sprout,
  Timer,
  type LucideIcon,
} from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { InlineSpinner } from '@/components/FullPageSpinner'
import {
  addDays,
  formatDateKey,
  formatTimeInTimezone,
  relativeDateLabel,
  todayInTimezone,
  weekDays,
  type DateKey,
} from '@/lib/dates'
import { cn } from '@/lib/utils'
import { useAllMilestones, useGoals } from '@/features/goals/api'
import { useProjects } from '@/features/projects/api'
import { useCalendarContext } from '@/features/profile/api'
import { useTasks } from '@/features/tasks/api'
import { useHabitLogs, useHabits } from '@/features/habits/api'
import { formatDuration } from '@/features/focus/domain'
import { useEvents, useSessionsInRange } from './api'
import {
  buildCalendar,
  monthGrid,
  shiftMonth,
  type CalendarEvent,
  type CalItem,
  type CalKind,
} from './domain'
import { EventDialog } from './EventDialog'

type View = 'month' | 'week' | 'day' | 'agenda'

const KIND_ICON: Record<CalKind, LucideIcon> = {
  event: CalendarDays,
  task: CheckSquare,
  deadline: Flag,
  milestone: Milestone,
  habit: Sprout,
  focus: Timer,
}
const KIND_LABEL: Record<CalKind, string> = {
  event: 'Event',
  task: 'Task',
  deadline: 'Deadline',
  milestone: 'Milestone',
  habit: 'Habit',
  focus: 'Focus',
}

export function CalendarPage() {
  const { today, weekStart, timezone, ready } = useCalendarContext()
  const [view, setView] = useState<View>('month')
  const [anchor, setAnchor] = useState<DateKey | null>(null)
  const [editing, setEditing] = useState<{ event?: CalendarEvent; day: DateKey } | null>(null)
  const a = anchor ?? today

  const range = useMemo(() => {
    if (view === 'month') {
      const g = monthGrid(a, weekStart)
      return { from: g[0]!, to: g[41]! }
    }
    if (view === 'week') {
      const d = weekDays(a, weekStart)
      return { from: d[0]!, to: d[6]! }
    }
    if (view === 'day') return { from: a, to: a }
    return { from: a, to: addDays(a, 29) }
  }, [view, a, weekStart])

  const events = useEvents(range.from, range.to, ready)
  const sessions = useSessionsInRange(range.from, range.to, ready)
  const { data: tasks = [] } = useTasks()
  const { data: goals = [] } = useGoals()
  const { data: projects = [] } = useProjects()
  const { data: milestones = [] } = useAllMilestones()
  const { data: habits = [] } = useHabits()
  const logs = useHabitLogs(today, 62, ready)

  const items = useMemo(() => {
    const habitDone = new Map<string, Set<DateKey>>()
    for (const l of logs.data ?? []) {
      if (!habitDone.has(l.habit_id)) habitDone.set(l.habit_id, new Set())
      habitDone.get(l.habit_id)!.add(l.log_date)
    }
    return buildCalendar(
      range.from,
      range.to,
      {
        events: events.data ?? [],
        tasks,
        goals,
        projects,
        milestones,
        habits: habits
          .filter((h) => h.status === 'active')
          .map((h) => ({ ...h, createdDay: todayInTimezone(timezone, new Date(h.created_at)) })),
        habitDone,
        sessions: sessions.data ?? [],
      },
      timezone,
      { includeHabits: view !== 'month' },
    )
  }, [
    range,
    events.data,
    sessions.data,
    tasks,
    goals,
    projects,
    milestones,
    habits,
    logs.data,
    timezone,
    view,
  ])

  const step = (dir: -1 | 1) => {
    if (view === 'month') setAnchor(shiftMonth(a, dir))
    else if (view === 'week') setAnchor(addDays(a, 7 * dir))
    else if (view === 'day') setAnchor(addDays(a, dir))
    else setAnchor(addDays(a, 30 * dir))
  }
  const title =
    view === 'month'
      ? formatDateKey(a, { month: 'long', year: 'numeric' })
      : view === 'day'
        ? formatDateKey(a, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
        : `${formatDateKey(range.from, { day: 'numeric', month: 'short' })} – ${formatDateKey(range.to, { day: 'numeric', month: 'short', year: 'numeric' })}`

  const openItem = (i: CalItem) => {
    if (i.event) setEditing({ event: i.event, day: i.day })
  }
  const openDay = (d: DateKey) => {
    setAnchor(d)
    setView('day')
  }

  if (!ready) return <InlineSpinner label="Loading calendar" />

  return (
    <>
      <PageHeader
        title="Calendar"
        actions={
          <Button onClick={() => setEditing({ day: view === 'month' ? today : a })}>
            <Plus aria-hidden /> New event
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs value={view} onValueChange={(v) => setView(v as View)}>
          <TabsList>
            <TabsTrigger value="month">Month</TabsTrigger>
            <TabsTrigger value="week">Week</TabsTrigger>
            <TabsTrigger value="day">Day</TabsTrigger>
            <TabsTrigger value="agenda">Agenda</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" aria-label="Previous" onClick={() => step(-1)}>
            <ChevronLeft aria-hidden />
          </Button>
          <Button
            variant="outline"
            onClick={() => setAnchor(null)}
            disabled={anchor === null || anchor === today}
          >
            Today
          </Button>
          <Button variant="outline" size="icon" aria-label="Next" onClick={() => step(1)}>
            <ChevronRight aria-hidden />
          </Button>
        </div>
      </div>
      <h2 className="mb-3 text-lg font-medium" aria-live="polite">
        {title}
      </h2>

      {events.isPending || sessions.isPending ? (
        <InlineSpinner label="Loading calendar" />
      ) : view === 'month' ? (
        <MonthView anchor={a} weekStart={weekStart} today={today} items={items} onDay={openDay} />
      ) : view === 'week' ? (
        <div className="grid gap-3 lg:grid-cols-7">
          {weekDays(a, weekStart).map((d) => (
            <DayColumn
              key={d}
              day={d}
              today={today}
              items={items.get(d) ?? []}
              timezone={timezone}
              onItem={openItem}
              onDay={openDay}
              compact
            />
          ))}
        </div>
      ) : view === 'day' ? (
        <DayColumn
          day={a}
          today={today}
          items={items.get(a) ?? []}
          timezone={timezone}
          onItem={openItem}
        />
      ) : (
        <Agenda
          items={items}
          from={range.from}
          to={range.to}
          today={today}
          timezone={timezone}
          onItem={openItem}
        />
      )}

      {editing && (
        <EventDialog
          open
          onOpenChange={(o) => !o && setEditing(null)}
          event={editing.event}
          defaultDay={editing.day}
        />
      )}
    </>
  )
}

function ItemRow({
  item,
  timezone,
  onItem,
}: {
  item: CalItem
  timezone: string
  onItem: (i: CalItem) => void
}) {
  const Icon = KIND_ICON[item.kind]
  const time = item.time ? formatTimeInTimezone(item.time, timezone) : null
  const content = (
    <>
      <Icon
        className={cn(
          'mt-0.5 size-4 shrink-0',
          item.kind === 'focus' ? 'text-focus' : 'text-muted-foreground',
        )}
        aria-hidden
      />
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            'block truncate text-sm',
            item.done && 'text-muted-foreground line-through',
          )}
        >
          {item.title}
        </span>
        <span className="text-xs text-muted-foreground">
          <span className="sr-only">{KIND_LABEL[item.kind]}. </span>
          {time ?? 'All day'}
          {item.seconds !== undefined && ` · ${formatDuration(item.seconds)}`}
          {item.event?.location && ` · ${item.event.location}`}
        </span>
      </span>
    </>
  )
  const cls = 'flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left hover:bg-muted'
  if (item.event) {
    return (
      <button type="button" className={cls} onClick={() => onItem(item)}>
        {content}
      </button>
    )
  }
  return item.link ? (
    <Link to={item.link} className={cls}>
      {content}
    </Link>
  ) : (
    <div className={cls}>{content}</div>
  )
}

function DayColumn({
  day,
  today,
  items,
  timezone,
  onItem,
  onDay,
  compact,
}: {
  day: DateKey
  today: DateKey
  items: CalItem[]
  timezone: string
  onItem: (i: CalItem) => void
  onDay?: (d: DateKey) => void
  compact?: boolean
}) {
  return (
    <section
      aria-label={formatDateKey(day, { weekday: 'long', day: 'numeric', month: 'long' })}
      className="min-w-0 rounded-xl border bg-card p-2"
    >
      {compact && (
        <button
          type="button"
          onClick={() => onDay?.(day)}
          className={cn(
            'mb-1 w-full rounded px-2 py-1 text-left text-sm font-medium hover:bg-muted',
            day === today && 'text-primary',
          )}
        >
          {formatDateKey(day, { weekday: 'short', day: 'numeric' })}
        </button>
      )}
      {items.length === 0 ? (
        <p className="px-2 py-2 text-xs text-muted-foreground">Nothing scheduled</p>
      ) : (
        <ul className="grid gap-0.5">
          {items.map((i) => (
            <li key={i.key}>
              <ItemRow item={i} timezone={timezone} onItem={onItem} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function MonthView({
  anchor,
  weekStart,
  today,
  items,
  onDay,
}: {
  anchor: DateKey
  weekStart: number
  today: DateKey
  items: Map<DateKey, CalItem[]>
  onDay: (d: DateKey) => void
}) {
  const days = monthGrid(anchor, weekStart)
  const month = anchor.slice(0, 7)
  return (
    <div role="grid" aria-label="Month" className="overflow-hidden rounded-xl border bg-card">
      <div
        role="row"
        className="grid grid-cols-7 border-b text-center text-xs text-muted-foreground"
      >
        {days.slice(0, 7).map((d) => (
          <div role="columnheader" key={d} className="py-2">
            {formatDateKey(d, { weekday: 'short' })}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d) => {
          const all = items.get(d) ?? []
          // Month cells summarise focus as one line (sessions are listed in week/day/agenda).
          const focus = all.filter((i) => i.kind === 'focus')
          const focusSeconds = focus.reduce((sum, i) => sum + (i.seconds ?? 0), 0)
          const list: CalItem[] = [
            ...all.filter((i) => i.kind !== 'focus'),
            ...(focus.length > 0
              ? [
                  {
                    key: `focus-sum:${d}`,
                    kind: 'focus' as const,
                    title: `Focus · ${formatDuration(focusSeconds)}`,
                    day: d,
                    time: null,
                  },
                ]
              : []),
          ]
          const outside = d.slice(0, 7) !== month
          return (
            <button
              key={d}
              type="button"
              role="gridcell"
              onClick={() => onDay(d)}
              aria-label={`${relativeDateLabel(d, today)}, ${formatDateKey(d, { day: 'numeric', month: 'long' })}: ${list.length} item${list.length === 1 ? '' : 's'}`}
              className={cn(
                'min-h-16 border-r border-b p-1 text-left align-top last:border-r-0 hover:bg-muted/60 sm:min-h-24 [&:nth-child(7n)]:border-r-0',
                outside && 'bg-muted/30 text-muted-foreground',
              )}
            >
              <span
                className={cn(
                  'inline-grid size-6 place-items-center rounded-full text-xs tabular',
                  d === today && 'bg-primary font-semibold text-primary-foreground',
                )}
              >
                {Number(d.slice(8))}
              </span>
              <span className="mt-0.5 hidden gap-0.5 sm:grid">
                {list.slice(0, 3).map((i) => {
                  const Icon = KIND_ICON[i.kind]
                  return (
                    <span
                      key={i.key}
                      className={cn(
                        'flex items-center gap-1 truncate text-[11px]',
                        i.done && 'line-through opacity-60',
                      )}
                    >
                      <Icon className="size-3 shrink-0 text-muted-foreground" aria-hidden />
                      <span className="truncate">{i.title}</span>
                    </span>
                  )
                })}
                {list.length > 3 && (
                  <span className="text-[11px] text-muted-foreground">+{list.length - 3} more</span>
                )}
              </span>
              {list.length > 0 && (
                <span className="mt-1 flex gap-0.5 sm:hidden" aria-hidden>
                  {list.slice(0, 4).map((i) => (
                    <span key={i.key} className="size-1.5 rounded-full bg-primary/70" />
                  ))}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Agenda({
  items,
  from,
  to,
  today,
  timezone,
  onItem,
}: {
  items: Map<DateKey, CalItem[]>
  from: DateKey
  to: DateKey
  today: DateKey
  timezone: string
  onItem: (i: CalItem) => void
}) {
  const days: DateKey[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) if ((items.get(d) ?? []).length > 0) days.push(d)
  if (days.length === 0)
    return <p className="text-sm text-muted-foreground">Nothing in the next 30 days.</p>
  return (
    <div className="grid gap-4">
      {days.map((d) => (
        <section
          key={d}
          aria-label={formatDateKey(d, { weekday: 'long', day: 'numeric', month: 'long' })}
        >
          <h3 className={cn('mb-1 text-sm font-medium', d === today && 'text-primary')}>
            {relativeDateLabel(d, today)} ·{' '}
            {formatDateKey(d, { weekday: 'short', day: 'numeric', month: 'short' })}
          </h3>
          <ul className="grid gap-0.5 rounded-xl border bg-card p-2">
            {(items.get(d) ?? []).map((i) => (
              <li key={i.key}>
                <ItemRow item={i} timezone={timezone} onItem={onItem} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
