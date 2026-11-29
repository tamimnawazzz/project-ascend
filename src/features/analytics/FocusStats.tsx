import { Progress } from '@/components/ui/progress'
import { addDays } from '@/lib/dates'
import { useCalendarContext } from '@/features/profile/api'
import { useGoalTargets } from '@/features/goals/api'
import { formatDuration } from '@/features/focus/domain'
import { NO_FILTERS, useSummary, type AnalyticsFilters } from './api'
import { resolveRange } from './periods'

function useWindows(filters: AnalyticsFilters) {
  const { today, weekStart, ready } = useCalendarContext()
  const week = resolveRange('thisWeek', today, weekStart)
  const month = resolveRange('thisMonth', today, weekStart)
  const all = { from: addDays(today, -3650), to: today }
  return {
    week: useSummary(ready ? week : null, filters),
    month: useSummary(ready ? month : null, filters),
    all: useSummary(ready ? all : null, filters),
  }
}

function Stat({
  label,
  seconds,
  targetMinutes,
}: {
  label: string
  seconds: number | undefined
  targetMinutes?: number
}) {
  const pct = targetMinutes ? Math.min(100, ((seconds ?? 0) / (targetMinutes * 60)) * 100) : null
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-lg font-semibold tabular">
        {seconds === undefined ? '…' : formatDuration(seconds)}
        {targetMinutes && (
          <span className="text-sm font-normal text-muted-foreground">
            {' '}
            / {formatDuration(targetMinutes * 60)}
          </span>
        )}
      </p>
      {pct !== null && (
        <Progress value={pct} className="mt-1.5 h-1.5" aria-label={`${label} target progress`} />
      )}
    </div>
  )
}

/** Focus time invested in a goal: this week, this month and all time, against its targets. */
export function GoalFocusStats({ goalId }: { goalId: string }) {
  const w = useWindows({ ...NO_FILTERS, goalId })
  const { data: targets = [] } = useGoalTargets(goalId)
  const t = (p: string) => targets.find((x) => x.period === p)?.target_minutes
  return (
    <div className="grid grid-cols-3 gap-4">
      <Stat label="This week" seconds={w.week.data?.total_seconds} targetMinutes={t('week')} />
      <Stat label="This month" seconds={w.month.data?.total_seconds} targetMinutes={t('month')} />
      <Stat label="All time" seconds={w.all.data?.total_seconds} targetMinutes={t('total')} />
    </div>
  )
}

/** Focus time invested in a project. */
export function ProjectFocusStats({ projectId }: { projectId: string }) {
  const w = useWindows({ ...NO_FILTERS, projectId })
  return (
    <div className="grid grid-cols-3 gap-4">
      <Stat label="This week" seconds={w.week.data?.total_seconds} />
      <Stat label="This month" seconds={w.month.data?.total_seconds} />
      <Stat label="All time" seconds={w.all.data?.total_seconds} />
    </div>
  )
}
