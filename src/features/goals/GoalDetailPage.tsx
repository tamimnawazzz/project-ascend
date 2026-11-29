import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ArrowLeft, CalendarClock, Plus } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { PriorityBadge, StatusBadge } from '@/components/Badges'
import { ItemActions } from '@/components/ItemActions'
import { ErrorState } from '@/components/States'
import { InlineSpinner } from '@/components/FullPageSpinner'
import { formatDateKey } from '@/lib/dates'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { useCalendarContext } from '@/features/profile/api'
import { useProjects } from '@/features/projects/api'
import { ProjectCards } from '@/features/projects/ProjectCards'
import { ProjectFormDialog } from '@/features/projects/ProjectFormDialog'
import { useTasks } from '@/features/tasks/api'
import { QuickAdd } from '@/features/tasks/QuickAdd'
import { TaskList } from '@/features/tasks/TaskList'
import { taskItems } from '@/features/tasks/domain'
import { goalProgress, useDeleteGoal, useGoal, useMilestones, useSaveGoal } from './api'
import { GoalFormDialog } from './GoalFormDialog'
import { GoalTargets } from './GoalTargets'
import { GoalFocusStats } from '@/features/analytics/FocusStats'
import { MilestoneList } from './MilestoneList'

function Section({
  title,
  children,
  action,
}: {
  title: string
  children: React.ReactNode
  action?: React.ReactNode
}) {
  const id = `sec-${title.toLowerCase().replace(/\W+/g, '-')}`
  return (
    <section aria-labelledby={id} className="rounded-xl border bg-card p-4 md:p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id={id} className="font-medium">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export function GoalDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const goal = useGoal(id)
  const { data: milestones } = useMilestones(id ?? '')
  const { data: projects = [] } = useProjects()
  const { data: tasks = [] } = useTasks()
  const { today } = useCalendarContext()
  const save = useSaveGoal()
  const remove = useDeleteGoal()
  const [editing, setEditing] = useState(false)
  const [addingProject, setAddingProject] = useState(false)

  if (goal.isPending) return <InlineSpinner label="Loading goal" />
  if (goal.isError) return <ErrorState error={goal.error} onRetry={() => void goal.refetch()} />
  if (!goal.data) return <NotFoundPage />

  const g = goal.data
  const pct = goalProgress(g, milestones)
  const goalProjects = projects.filter((p) => p.goal_id === g.id && p.status !== 'archived')
  const directTasks = tasks.filter(
    (t) =>
      t.goal_id === g.id &&
      !t.project_id &&
      !t.parent_task_id &&
      t.status !== 'completed' &&
      t.status !== 'cancelled',
  )

  return (
    <>
      <Link
        to="/goals"
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> Goals
      </Link>
      <PageHeader
        title={g.title}
        description={g.description ?? undefined}
        actions={
          <ItemActions
            label="goal"
            archived={g.status === 'archived'}
            onEdit={() => setEditing(true)}
            onArchiveToggle={() =>
              save.mutate({
                id: g.id,
                input: { status: g.status === 'archived' ? 'active' : 'archived' },
              })
            }
            onDelete={() => remove.mutate(g.id, { onSuccess: () => navigate('/goals') })}
            deleteDescription="The goal and its milestones and targets are deleted. Its projects and tasks are kept without a goal. This cannot be undone — consider archiving instead."
          />
        }
      />

      <div className="grid gap-4">
        <section aria-label="Overview" className="rounded-xl border bg-card p-4 md:p-5">
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <StatusBadge status={g.status} />
            <PriorityBadge priority={g.priority} />
            {g.category && <span>{g.category}</span>}
            {g.start_date && (
              <span>Started {formatDateKey(g.start_date, { dateStyle: 'medium' })}</span>
            )}
            {g.deadline && (
              <span className="inline-flex items-center gap-1">
                <CalendarClock className="size-4" aria-hidden /> Deadline{' '}
                {formatDateKey(g.deadline, { dateStyle: 'medium' })}
              </span>
            )}
          </div>
          <div className="mt-4 grid gap-5">
            <div>
              <p className="text-xs text-muted-foreground">
                Achievement progress (
                {g.progress_mode === 'manual' ? 'your estimate' : 'milestones'})
              </p>
              <div className="mt-2 flex items-center gap-3">
                <Progress value={pct} className="h-2" aria-label="Achievement progress" />
                <span className="text-sm font-medium tabular">{pct}%</span>
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs text-muted-foreground">
                Focus time invested (measured separately from progress)
              </p>
              <GoalFocusStats goalId={g.id} />
            </div>
          </div>
        </section>

        <Section title="Milestones">
          <MilestoneList goalId={g.id} />
        </Section>

        <Section
          title="Projects"
          action={
            <Button size="sm" variant="outline" onClick={() => setAddingProject(true)}>
              <Plus aria-hidden /> Project
            </Button>
          }
        >
          {goalProjects.length === 0 ? (
            <p className="text-sm text-muted-foreground">No projects under this goal yet.</p>
          ) : (
            <ProjectCards projects={goalProjects} tasks={tasks} goals={[]} today={today} />
          )}
        </Section>

        <Section title="Tasks linked directly to this goal">
          <div className="grid gap-3">
            <QuickAdd
              defaults={{ goal_id: g.id, status: 'planned' }}
              placeholder="Add a task for this goal"
            />
            {directTasks.length > 0 && (
              <TaskList items={taskItems(directTasks)} label="Goal tasks" />
            )}
          </div>
        </Section>

        <Section title="Focus-time targets">
          <p className="mb-3 text-sm text-muted-foreground">
            Optional. Time is measured separately from achievement progress.
          </p>
          <GoalTargets goalId={g.id} />
        </Section>
      </div>

      <GoalFormDialog open={editing} onOpenChange={setEditing} goal={g} />
      <ProjectFormDialog
        open={addingProject}
        onOpenChange={setAddingProject}
        defaultGoalId={g.id}
      />
    </>
  )
}
