import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { CalendarCheck, ChevronLeft, ChevronRight, Inbox, ListTodo } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { EmptyState, ErrorState } from '@/components/States'
import { InlineSpinner } from '@/components/FullPageSpinner'
import { NativeSelect } from '@/components/form/Field'
import { addDays, formatDateKey, relativeDateLabel, weekDays, type DateKey } from '@/lib/dates'
import { TASK_STATUSES, humanize, type TaskStatus } from '@/lib/types'
import { cn } from '@/lib/utils'
import { useCalendarContext } from '@/features/profile/api'
import { ProjectsPanel } from '@/features/projects/ProjectsPanel'
import { inboxTasks, isOpen, itemsForDay, overdueTasks, taskItems } from './domain'
import { useOccurrences, useSaveTask, useSchedules, useTasks } from './api'
import { QuickAdd } from './QuickAdd'
import { TaskList } from './TaskList'

const VIEWS = ['today', 'week', 'inbox', 'projects', 'all'] as const
type View = (typeof VIEWS)[number]

export function TasksPage() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('view')
  const view: View = (VIEWS as readonly string[]).includes(raw ?? '') ? (raw as View) : 'today'

  return (
    <>
      <PageHeader title="Projects & Tasks" description="Plan the day, then execute." />
      <Tabs value={view} onValueChange={(v) => setParams({ view: v }, { replace: true })}>
        <TabsList className="mb-4 w-full sm:w-auto">
          <TabsTrigger value="today">Today</TabsTrigger>
          <TabsTrigger value="week">Week</TabsTrigger>
          <TabsTrigger value="inbox">Inbox</TabsTrigger>
          <TabsTrigger value="projects">Projects</TabsTrigger>
          <TabsTrigger value="all">All</TabsTrigger>
        </TabsList>
        <TabsContent value="today">
          <TodayView />
        </TabsContent>
        <TabsContent value="week">
          <WeekView />
        </TabsContent>
        <TabsContent value="inbox">
          <InboxView />
        </TabsContent>
        <TabsContent value="projects">
          <ProjectsPanel />
        </TabsContent>
        <TabsContent value="all">
          <AllView />
        </TabsContent>
      </Tabs>
    </>
  )
}

function useTaskData(from: DateKey, to: DateKey) {
  const tasks = useTasks()
  const schedules = useSchedules()
  const occurrences = useOccurrences(from, to)
  const recurringIds = useMemo(
    () => new Set((schedules.data ?? []).map((s) => s.task_id)),
    [schedules.data],
  )
  const pending = tasks.isPending || schedules.isPending || occurrences.isPending
  const error = tasks.error ?? schedules.error ?? occurrences.error
  const refetch = () => {
    void tasks.refetch()
    void schedules.refetch()
    void occurrences.refetch()
  }
  return {
    tasks: tasks.data ?? [],
    occurrences: occurrences.data ?? [],
    recurringIds,
    pending,
    error,
    refetch,
  }
}

function TodayView() {
  const { today, ready } = useCalendarContext()
  const d = useTaskData(today, today)
  if (!ready || d.pending) return <InlineSpinner label="Loading today" />
  if (d.error) return <ErrorState error={d.error} onRetry={d.refetch} />

  const items = itemsForDay(today, d.tasks, d.occurrences, d.recurringIds)
  const overdue = overdueTasks(today, d.tasks, d.recurringIds)
  const open = items.filter((i) => !i.done).length

  return (
    <div className="grid gap-5">
      <QuickAdd defaults={{ planned_date: today }} placeholder="Add a task for today" />
      {overdue.length > 0 && (
        <section aria-labelledby="overdue-h">
          <h2 id="overdue-h" className="mb-2 text-sm font-medium text-destructive">
            Overdue · {overdue.length}
          </h2>
          <TaskList items={taskItems(overdue)} label="Overdue tasks" />
        </section>
      )}
      <section aria-labelledby="today-h">
        <h2 id="today-h" className="mb-2 text-sm font-medium">
          {formatDateKey(today, { weekday: 'long', day: 'numeric', month: 'long' })}
          <span className="ml-2 text-muted-foreground">{open} open</span>
        </h2>
        {items.length === 0 ? (
          <EmptyState
            icon={CalendarCheck}
            title="Nothing planned for today"
            description="Add a task above, or plan some from your inbox."
          />
        ) : (
          <TaskList items={items} label="Today’s tasks" />
        )}
      </section>
    </div>
  )
}

function WeekView() {
  const { today, weekStart, ready } = useCalendarContext()
  const [offset, setOffset] = useState(0)
  const anchor = addDays(today, offset * 7)
  const days = weekDays(anchor, weekStart)
  const d = useTaskData(days[0]!, days[6]!)
  const save = useSaveTask()

  if (!ready || d.pending) return <InlineSpinner label="Loading week" />
  if (d.error) return <ErrorState error={d.error} onRetry={d.refetch} />

  const unscheduled = d.tasks.filter(
    (t) => !t.parent_task_id && !d.recurringIds.has(t.id) && isOpen(t) && !t.planned_date,
  )

  return (
    <div className="grid gap-5">
      <div className="flex items-center justify-between">
        <Button
          variant="outline"
          size="icon"
          aria-label="Previous week"
          onClick={() => setOffset((o) => o - 1)}
        >
          <ChevronLeft aria-hidden />
        </Button>
        <div className="text-center text-sm font-medium">
          {formatDateKey(days[0]!)} – {formatDateKey(days[6]!)}
          {offset !== 0 && (
            <Button
              variant="link"
              size="sm"
              className="ml-1 h-auto p-0"
              onClick={() => setOffset(0)}
            >
              This week
            </Button>
          )}
        </div>
        <Button
          variant="outline"
          size="icon"
          aria-label="Next week"
          onClick={() => setOffset((o) => o + 1)}
        >
          <ChevronRight aria-hidden />
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {days.map((day) => {
          const items = itemsForDay(day, d.tasks, d.occurrences, d.recurringIds)
          return (
            <section key={day} aria-labelledby={`day-${day}`}>
              <h2
                id={`day-${day}`}
                className={cn('mb-2 text-sm font-medium', day === today && 'text-primary')}
              >
                {relativeDateLabel(day, today) === formatDateKey(day, { weekday: 'long' })
                  ? formatDateKey(day, { weekday: 'long', day: 'numeric', month: 'short' })
                  : `${relativeDateLabel(day, today)} · ${formatDateKey(day, { weekday: 'short', day: 'numeric', month: 'short' })}`}
              </h2>
              {items.length === 0 ? (
                <p className="rounded-xl border border-dashed px-3 py-3 text-xs text-muted-foreground">
                  Free
                </p>
              ) : (
                <TaskList items={items} label={`Tasks for ${day}`} />
              )}
            </section>
          )
        })}
      </div>

      <section aria-labelledby="unscheduled-h">
        <h2 id="unscheduled-h" className="mb-2 text-sm font-medium">
          Not yet planned · {unscheduled.length}
        </h2>
        {unscheduled.length === 0 ? (
          <p className="text-sm text-muted-foreground">Everything open has a day.</p>
        ) : (
          <ul className="divide-y rounded-xl border bg-card">
            {unscheduled.map((t) => (
              <li key={t.id} className="flex items-center gap-3 px-3 py-2">
                <span className="min-w-0 flex-1 truncate text-sm">{t.title}</span>
                <NativeSelect
                  aria-label={`Plan "${t.title}" for a day`}
                  className="h-8 w-36 text-xs"
                  value=""
                  disabled={save.isPending}
                  onChange={(e) =>
                    e.target.value &&
                    save.mutate({
                      id: t.id,
                      input: {
                        planned_date: e.target.value,
                        ...(t.status === 'inbox' ? { status: 'planned' } : {}),
                      },
                    })
                  }
                >
                  <option value="">Plan for…</option>
                  {days.map((day) => (
                    <option key={day} value={day}>
                      {formatDateKey(day, { weekday: 'short', day: 'numeric', month: 'short' })}
                    </option>
                  ))}
                </NativeSelect>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function InboxView() {
  const tasks = useTasks()
  const schedules = useSchedules()
  if (tasks.isPending || schedules.isPending) return <InlineSpinner label="Loading inbox" />
  if (tasks.isError) return <ErrorState error={tasks.error} onRetry={() => void tasks.refetch()} />
  const recurring = new Set((schedules.data ?? []).map((s) => s.task_id))
  const inbox = inboxTasks(tasks.data, recurring)
  return (
    <div className="grid gap-5">
      <QuickAdd defaults={{ status: 'inbox' }} placeholder="Capture a task" />
      {inbox.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="Inbox zero"
          description="Capture anything here, then plan it into your days."
        />
      ) : (
        <TaskList items={taskItems(inbox)} label="Inbox" />
      )}
    </div>
  )
}

function AllView() {
  const [status, setStatus] = useState<'open' | TaskStatus>('open')
  const includeArchived = status === 'archived'
  const tasks = useTasks(includeArchived)
  if (tasks.isPending) return <InlineSpinner label="Loading tasks" />
  if (tasks.isError) return <ErrorState error={tasks.error} onRetry={() => void tasks.refetch()} />
  const list = tasks.data
    .filter((t) => !t.parent_task_id)
    .filter((t) => (status === 'open' ? isOpen(t) : t.status === status))
  return (
    <div className="grid gap-4">
      <NativeSelect
        aria-label="Filter by status"
        className="w-48"
        value={status}
        onChange={(e) => setStatus(e.target.value as typeof status)}
      >
        <option value="open">All open</option>
        {TASK_STATUSES.map((s) => (
          <option key={s} value={s}>
            {humanize(s)}
          </option>
        ))}
      </NativeSelect>
      {list.length === 0 ? (
        <EmptyState icon={ListTodo} title="No tasks" />
      ) : (
        <TaskList items={taskItems(list)} label="Tasks" />
      )}
    </div>
  )
}
