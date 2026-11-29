import { useState } from 'react'
import { Link } from 'react-router'
import { CalendarClock, Plus, Target } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { PriorityBadge, StatusBadge } from '@/components/Badges'
import { EmptyState, ErrorState } from '@/components/States'
import { InlineSpinner } from '@/components/FullPageSpinner'
import { relativeDateLabel } from '@/lib/dates'
import type { Goal } from '@/lib/types'
import { useCalendarContext } from '@/features/profile/api'
import { goalProgress, useAllMilestones, useGoals } from './api'
import { GoalFormDialog } from './GoalFormDialog'

type Filter = 'current' | 'completed' | 'archived' | 'all'

const matches: Record<Filter, (g: Goal) => boolean> = {
  current: (g) => g.status === 'active' || g.status === 'not_started',
  completed: (g) => g.status === 'completed',
  archived: (g) => g.status === 'archived',
  all: () => true,
}

export function GoalsPage() {
  const [filter, setFilter] = useState<Filter>('current')
  const [creating, setCreating] = useState(false)
  const goals = useGoals()
  const milestones = useAllMilestones()
  const { today } = useCalendarContext()

  const list = (goals.data ?? []).filter(matches[filter])

  return (
    <>
      <PageHeader
        title="Goals"
        description="Your long-term ambitions."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus aria-hidden /> New goal
          </Button>
        }
      />

      <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)} className="mb-4">
        <TabsList>
          <TabsTrigger value="current">Current</TabsTrigger>
          <TabsTrigger value="completed">Completed</TabsTrigger>
          <TabsTrigger value="archived">Archived</TabsTrigger>
          <TabsTrigger value="all">All</TabsTrigger>
        </TabsList>
      </Tabs>

      {goals.isPending ? (
        <InlineSpinner label="Loading goals" />
      ) : goals.isError ? (
        <ErrorState error={goals.error} onRetry={() => void goals.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState
          icon={Target}
          title={filter === 'current' ? 'No current goals' : 'Nothing here'}
          description="Goals give your projects and focus time a purpose."
          action={
            filter === 'current' && (
              <Button onClick={() => setCreating(true)}>
                <Plus aria-hidden /> Create your first goal
              </Button>
            )
          }
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {list.map((g) => {
            const pct = goalProgress(
              g,
              milestones.data?.filter((m) => m.goal_id === g.id),
            )
            return (
              <li key={g.id}>
                <Link
                  to={`/goals/${g.id}`}
                  className="block rounded-xl border bg-card p-4 transition-colors hover:border-primary/40"
                >
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="leading-snug font-medium">{g.title}</h2>
                    <StatusBadge status={g.status} className="shrink-0" />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <PriorityBadge priority={g.priority} />
                    {g.category && <span>{g.category}</span>}
                    {g.deadline && (
                      <span className="inline-flex items-center gap-1">
                        <CalendarClock className="size-3.5" aria-hidden />
                        {relativeDateLabel(g.deadline, today)}
                      </span>
                    )}
                  </div>
                  <div className="mt-4 flex items-center gap-3">
                    <Progress value={pct} aria-label={`${g.title} progress`} className="h-1.5" />
                    <span className="text-xs text-muted-foreground tabular">{pct}%</span>
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      )}

      <GoalFormDialog open={creating} onOpenChange={setCreating} />
    </>
  )
}
