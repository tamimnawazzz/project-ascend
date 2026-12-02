import { useMemo, useState } from 'react'
import { PageHeader } from '@/components/PageHeader'
import { ErrorState } from '@/components/States'
import { InlineSpinner } from '@/components/FullPageSpinner'
import { NativeSelect } from '@/components/form/Field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { addDays, formatDateKey, type DateKey } from '@/lib/dates'
import { useGoals } from '@/features/goals/api'
import { useProjects } from '@/features/projects/api'
import { useCalendarContext } from '@/features/profile/api'
import { useTasks } from '@/features/tasks/api'
import { formatDuration } from '@/features/focus/domain'
import {
  NO_FILTERS,
  useBreakdown,
  useRecords,
  useSeries,
  useSummary,
  type AnalyticsFilters,
} from './api'
import { ChartCard, ChartEmpty, DataTable } from './charts/ChartCard'
import { AllocationDonut, FocusBars, RankedBars, TrendLine } from './charts/charts'
import { Heatmap } from './charts/Heatmap'
import { bucketFor, daysInRange, PRESET_LABELS, resolveRange, type RangePreset } from './periods'
import { alignSeries, goalSlices, namedRows } from './shape'
import { StatTile } from './StatTile'

/** Encodes the scope filter as one select value: all | assigned | unassigned | goal:id | project:id | task:id */
function scopeToFilters(scope: string): AnalyticsFilters {
  const [kind, id] = scope.split(':')
  if (kind === 'goal') return { ...NO_FILTERS, goalId: id ?? null }
  if (kind === 'project') return { ...NO_FILTERS, projectId: id ?? null }
  if (kind === 'task') return { ...NO_FILTERS, taskId: id ?? null }
  if (kind === 'assigned' || kind === 'unassigned') return { ...NO_FILTERS, assignment: kind }
  return NO_FILTERS
}

export function AnalyticsPage() {
  const { today, weekStart, ready } = useCalendarContext()
  const { data: goals = [] } = useGoals()
  const { data: projects = [] } = useProjects()
  const { data: tasks = [] } = useTasks(true)
  const records = useRecords()

  const [preset, setPreset] = useState<RangePreset>('last7')
  const [custom, setCustom] = useState({ from: addDays(today, -13), to: today })
  const [scope, setScope] = useState('all')
  const [compare, setCompare] = useState(true)

  const filters = useMemo(() => scopeToFilters(scope), [scope])
  const range = resolveRange(preset, today, weekStart, {
    custom,
    firstDay: records.data?.first_day ?? null,
  })
  const bucket = bucketFor(range)
  const comparing = compare && range.previous !== null

  const series = useSeries(ready ? range : null, bucket, filters)
  const prevSeries = useSeries(comparing && ready ? range.previous : null, bucket, filters)
  const summary = useSummary(ready ? range : null, filters)
  const prevSummary = useSummary(comparing && ready ? range.previous : null, filters)
  const byGoal = useBreakdown(ready ? range : null, 'goal', filters)
  const byProject = useBreakdown(ready ? range : null, 'project', filters)
  const byTask = useBreakdown(ready ? range : null, 'task', filters)

  // Fixed windows for the trend views (with the same scope filter).
  const weeksRange = { from: addDays(today, -7 * 12 + 1), to: today }
  const monthsRange = { from: `${addDays(today, -365).slice(0, 7)}-01` as DateKey, to: today }
  const yearRange = { from: addDays(today, -364), to: today }
  const weekly = useSeries(ready ? weeksRange : null, 'week', filters)
  const monthly = useSeries(ready ? monthsRange : null, 'month', filters)
  const yearDaily = useSeries(ready ? yearRange : null, 'day', filters)

  const goalById = useMemo(() => new Map(goals.map((g) => [g.id, g])), [goals])
  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects])
  const taskById = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks])

  if (!ready) return <InlineSpinner label="Loading analytics" />
  const firstError = series.error ?? summary.error ?? byGoal.error ?? records.error
  const days = daysInRange(range)
  const s = summary.data
  const p = prevSummary.data
  const prevLabel =
    range.preset === 'thisMonth' || range.preset === 'thisWeek'
      ? 'same days last period'
      : 'previous period'
  const bars = series.data
    ? alignSeries(series.data, comparing ? prevSeries.data : undefined, bucket)
    : []
  const slices = byGoal.data ? goalSlices(byGoal.data, goals) : []
  const sliceTotal = slices.reduce((a, b) => a + b.value, 0)
  const heat = new Map((yearDaily.data ?? []).map((d) => [d.bucket_start, d.focus_seconds]))
  const rangeText = `${formatDateKey(range.from, { day: 'numeric', month: 'short', year: 'numeric' })} – ${formatDateKey(range.to, { day: 'numeric', month: 'short', year: 'numeric' })}`

  return (
    <>
      <PageHeader title="Focus Analytics" description="Where your focus time actually goes." />

      {/* Filters: one row above the charts */}
      <div className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border bg-card p-3">
        <div className="grid gap-1">
          <Label htmlFor="range">Period</Label>
          <NativeSelect
            id="range"
            className="w-40"
            value={preset}
            onChange={(e) => setPreset(e.target.value as RangePreset)}
          >
            {(Object.keys(PRESET_LABELS) as RangePreset[]).map((k) => (
              <option key={k} value={k}>
                {PRESET_LABELS[k]}
              </option>
            ))}
          </NativeSelect>
        </div>
        {preset === 'custom' && (
          <>
            <div className="grid gap-1">
              <Label htmlFor="from">From</Label>
              <Input
                id="from"
                type="date"
                className="w-40"
                value={custom.from}
                max={today}
                onChange={(e) =>
                  e.target.value && setCustom((c) => ({ ...c, from: e.target.value }))
                }
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="to">To</Label>
              <Input
                id="to"
                type="date"
                className="w-40"
                value={custom.to}
                max={today}
                onChange={(e) => e.target.value && setCustom((c) => ({ ...c, to: e.target.value }))}
              />
            </div>
          </>
        )}
        <div className="grid gap-1">
          <Label htmlFor="scope">Show</Label>
          <NativeSelect
            id="scope"
            className="w-52"
            value={scope}
            onChange={(e) => setScope(e.target.value)}
          >
            <option value="all">All focus</option>
            <option value="assigned">Assigned sessions</option>
            <option value="unassigned">Unassigned sessions</option>
            {goals.length > 0 && (
              <optgroup label="Goal">
                {goals.map((g) => (
                  <option key={g.id} value={`goal:${g.id}`}>
                    {g.title}
                  </option>
                ))}
              </optgroup>
            )}
            {projects.length > 0 && (
              <optgroup label="Project">
                {projects.map((pr) => (
                  <option key={pr.id} value={`project:${pr.id}`}>
                    {pr.title}
                  </option>
                ))}
              </optgroup>
            )}
            {tasks.some((t) => !t.parent_task_id) && (
              <optgroup label="Task">
                {tasks
                  .filter((t) => !t.parent_task_id)
                  .map((t) => (
                    <option key={t.id} value={`task:${t.id}`}>
                      {t.title}
                    </option>
                  ))}
              </optgroup>
            )}
          </NativeSelect>
        </div>
        <label className="flex h-9 items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-[var(--primary)]"
            checked={compare && range.previous !== null}
            disabled={range.previous === null}
            onChange={(e) => setCompare(e.target.checked)}
          />
          Compare with previous period
        </label>
        <p className="ml-auto self-center text-xs text-muted-foreground">{rangeText}</p>
      </div>

      {firstError ? (
        <ErrorState error={firstError} onRetry={() => void series.refetch()} />
      ) : (
        <div className="grid gap-4">
          {/* Summary */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile
              label="Total focus"
              value={formatDuration(s?.total_seconds ?? 0)}
              compare={
                comparing && p
                  ? {
                      current: s?.total_seconds ?? 0,
                      previous: p.total_seconds,
                      previousLabel: prevLabel,
                    }
                  : undefined
              }
            />
            <StatTile
              label="Daily average"
              value={formatDuration((s?.total_seconds ?? 0) / days)}
              hint={`over ${days} day${days === 1 ? '' : 's'}`}
              compare={
                comparing && p
                  ? {
                      current: (s?.total_seconds ?? 0) / days,
                      previous: p.total_seconds / days,
                      previousLabel: prevLabel,
                    }
                  : undefined
              }
            />
            <StatTile
              label="Sessions"
              value={String(s?.sessions ?? 0)}
              compare={
                comparing && p
                  ? { current: s?.sessions ?? 0, previous: p.sessions, previousLabel: prevLabel }
                  : undefined
              }
            />
            <StatTile
              label="Active days"
              value={`${s?.active_days ?? 0} / ${days}`}
              hint={
                s?.best_day
                  ? `Best: ${formatDateKey(s.best_day.day, { weekday: 'short', day: 'numeric', month: 'short' })} · ${formatDuration(s.best_day.seconds)}`
                  : undefined
              }
              compare={
                comparing && p
                  ? {
                      current: s?.active_days ?? 0,
                      previous: p.active_days,
                      previousLabel: prevLabel,
                    }
                  : undefined
              }
            />
          </div>

          {/* 1. Focus over the selected period */}
          <ChartCard
            title={`Focus per ${bucket}`}
            description={PRESET_LABELS[preset]}
            table={
              <DataTable
                caption={`Focus per ${bucket}`}
                columns={
                  comparing
                    ? [
                        bucket === 'day' ? 'Day' : bucket === 'week' ? 'Week of' : 'Month',
                        'Focus',
                        'Previous',
                      ]
                    : [bucket === 'day' ? 'Day' : bucket === 'week' ? 'Week of' : 'Month', 'Focus']
                }
                rows={bars.map((b) =>
                  comparing
                    ? [b.title, formatDuration(b.value), formatDuration(b.previous ?? 0)]
                    : [b.title, formatDuration(b.value)],
                )}
              />
            }
          >
            {series.isPending ? (
              <InlineSpinner label="Loading chart" />
            ) : (s?.total_seconds ?? 0) === 0 && !(comparing && (p?.total_seconds ?? 0) > 0) ? (
              <ChartEmpty />
            ) : (
              <FocusBars
                data={bars}
                currentLabel={PRESET_LABELS[preset]}
                previousLabel={comparing ? 'Previous period' : undefined}
              />
            )}
          </ChartCard>

          <div className="grid gap-4 lg:grid-cols-2">
            {/* 2. Weekly trend */}
            <ChartCard
              title="Weekly trend"
              description="Last 12 weeks"
              table={
                <DataTable
                  caption="Weekly focus"
                  columns={['Week of', 'Focus']}
                  rows={(weekly.data ?? []).map((w) => [
                    formatDateKey(w.bucket_start),
                    formatDuration(w.focus_seconds),
                  ])}
                />
              }
            >
              {weekly.isPending ? (
                <InlineSpinner />
              ) : (
                <TrendLine
                  data={alignSeries(weekly.data ?? [], undefined, 'week')}
                  label="Focus per week"
                />
              )}
            </ChartCard>
            {/* 3. Monthly bars */}
            <ChartCard
              title="Monthly focus"
              description="Last 12 months"
              table={
                <DataTable
                  caption="Monthly focus"
                  columns={['Month', 'Focus']}
                  rows={(monthly.data ?? []).map((m) => [
                    formatDateKey(m.bucket_start, { month: 'long', year: 'numeric' }),
                    formatDuration(m.focus_seconds),
                  ])}
                />
              }
            >
              {monthly.isPending ? (
                <InlineSpinner />
              ) : (
                <FocusBars
                  data={alignSeries(monthly.data ?? [], undefined, 'month')}
                  currentLabel="Focus per month"
                  height={200}
                />
              )}
            </ChartCard>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {/* 9 + 4. Goal allocation and distribution */}
            <ChartCard
              title="Time by goal"
              description={PRESET_LABELS[preset]}
              table={
                <DataTable
                  caption="Focus by goal"
                  columns={['Goal', 'Focus', 'Share']}
                  rows={slices.map((sl) => [
                    sl.label,
                    formatDuration(sl.value),
                    `${sliceTotal ? Math.round((sl.value / sliceTotal) * 100) : 0}%`,
                  ])}
                />
              }
            >
              {byGoal.isPending ? (
                <InlineSpinner />
              ) : slices.length === 0 ? (
                <ChartEmpty />
              ) : (
                <AllocationDonut data={slices} total={sliceTotal} />
              )}
            </ChartCard>
            {/* 5. Projects */}
            <ChartCard title="Time by project" description={PRESET_LABELS[preset]}>
              {byProject.isPending ? (
                <InlineSpinner />
              ) : (
                <RankedBars rows={namedRows(byProject.data ?? [], projectById, 'No project')} />
              )}
            </ChartCard>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {/* 6. Tasks */}
            <ChartCard title="Time by task" description={`Top 10 · ${PRESET_LABELS[preset]}`}>
              {byTask.isPending ? (
                <InlineSpinner />
              ) : (
                <RankedBars rows={namedRows(byTask.data ?? [], taskById, 'No task')} />
              )}
            </ChartCard>
            {/* Goals as ranked bars (values always visible) */}
            <ChartCard title="Goals ranked" description={PRESET_LABELS[preset]}>
              {byGoal.isPending ? (
                <InlineSpinner />
              ) : (
                <RankedBars rows={namedRows(byGoal.data ?? [], goalById, 'No goal')} />
              )}
            </ChartCard>
          </div>

          {/* 8. Consistency heatmap */}
          <ChartCard
            title="Consistency"
            description="Daily focus over the last year"
            table={
              <DataTable
                caption="Daily focus, last year (days with focus)"
                columns={['Day', 'Focus']}
                rows={(yearDaily.data ?? [])
                  .filter((d) => d.focus_seconds > 0)
                  .reverse()
                  .map((d) => [
                    formatDateKey(d.bucket_start, { dateStyle: 'medium' }),
                    formatDuration(d.focus_seconds),
                  ])}
              />
            }
          >
            {yearDaily.isPending ? (
              <InlineSpinner />
            ) : (
              <Heatmap
                values={heat}
                from={yearRange.from}
                to={yearRange.to}
                weekStart={weekStart}
              />
            )}
          </ChartCard>

          {/* 7 + 10. Lifetime and personal records */}
          <section aria-labelledby="records-h">
            <h2 id="records-h" className="mb-2 text-sm font-medium">
              Lifetime &amp; personal records
            </h2>
            {records.isPending ? (
              <InlineSpinner />
            ) : (
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatTile
                  label="Lifetime focus"
                  value={formatDuration(records.data?.total_seconds ?? 0)}
                  hint={`${records.data?.total_sessions ?? 0} sessions`}
                />
                <StatTile
                  label="Best day"
                  value={
                    records.data?.best_day ? formatDuration(records.data.best_day.seconds) : '—'
                  }
                  hint={
                    records.data?.best_day
                      ? formatDateKey(records.data.best_day.day, { dateStyle: 'medium' })
                      : 'No focus yet'
                  }
                />
                <StatTile
                  label="Longest session"
                  value={
                    records.data?.longest_session
                      ? formatDuration(records.data.longest_session.seconds)
                      : '—'
                  }
                  hint={
                    records.data?.longest_session
                      ? new Date(records.data.longest_session.started_at).toLocaleDateString(
                          undefined,
                          {
                            dateStyle: 'medium',
                          },
                        )
                      : undefined
                  }
                />
                <StatTile
                  label="Streak"
                  value={`${records.data?.current_streak ?? 0} day${records.data?.current_streak === 1 ? '' : 's'}`}
                  hint={`Longest ${records.data?.longest_streak ?? 0} day${records.data?.longest_streak === 1 ? '' : 's'}`}
                />
              </div>
            )}
          </section>
        </div>
      )}
    </>
  )
}
