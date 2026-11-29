import { Link } from 'react-router'
import { CalendarClock } from 'lucide-react'
import { Progress } from '@/components/ui/progress'
import { StatusBadge } from '@/components/Badges'
import { relativeDateLabel, type DateKey } from '@/lib/dates'
import type { Goal, Project, Task } from '@/lib/types'

/** Grid of project cards with task-completion counts. */
export function ProjectCards({
  projects,
  tasks,
  goals,
  today,
}: {
  projects: Project[]
  tasks: Task[]
  goals: Goal[]
  today: DateKey
}) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {projects.map((p) => {
        const own = tasks.filter(
          (t) => t.project_id === p.id && !t.parent_task_id && t.status !== 'cancelled',
        )
        const done = own.filter((t) => t.status === 'completed').length
        const goal = goals.find((g) => g.id === p.goal_id)
        return (
          <li key={p.id}>
            <Link
              to={`/projects/${p.id}`}
              className="block rounded-xl border bg-card p-4 transition-colors hover:border-primary/40"
            >
              <div className="flex items-start justify-between gap-3">
                <h3 className="leading-snug font-medium">{p.title}</h3>
                <StatusBadge status={p.status} className="shrink-0" />
              </div>
              <div className="mt-2 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                {goal && <span>{goal.title}</span>}
                {p.deadline && (
                  <span className="inline-flex items-center gap-1">
                    <CalendarClock className="size-3.5" aria-hidden />
                    {relativeDateLabel(p.deadline, today)}
                  </span>
                )}
              </div>
              <div className="mt-4 flex items-center gap-3">
                <Progress
                  value={own.length ? (done / own.length) * 100 : 0}
                  className="h-1.5"
                  aria-label={`${p.title} tasks completed`}
                />
                <span className="text-xs text-muted-foreground tabular">
                  {done}/{own.length}
                </span>
              </div>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
