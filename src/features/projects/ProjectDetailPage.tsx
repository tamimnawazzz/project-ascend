import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ArrowLeft, CalendarClock, ListTodo } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { StatusBadge } from '@/components/Badges'
import { ItemActions } from '@/components/ItemActions'
import { EmptyState, ErrorState } from '@/components/States'
import { InlineSpinner } from '@/components/FullPageSpinner'
import { formatDateKey } from '@/lib/dates'
import { useGoals } from '@/features/goals/api'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { useTasks } from '@/features/tasks/api'
import { QuickAdd } from '@/features/tasks/QuickAdd'
import { TaskList } from '@/features/tasks/TaskList'
import { taskItems } from '@/features/tasks/domain'
import { useDeleteProject, useProject, useSaveProject } from './api'
import { ProjectFormDialog } from './ProjectFormDialog'
import { ProjectFocusStats } from '@/features/analytics/FocusStats'

export function ProjectDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const project = useProject(id)
  const tasks = useTasks()
  const { data: goals = [] } = useGoals()
  const save = useSaveProject()
  const remove = useDeleteProject()
  const [editing, setEditing] = useState(false)
  const [showDone, setShowDone] = useState(false)

  if (project.isPending) return <InlineSpinner label="Loading project" />
  if (project.isError)
    return <ErrorState error={project.error} onRetry={() => void project.refetch()} />
  if (!project.data) return <NotFoundPage />

  const p = project.data
  const goal = goals.find((g) => g.id === p.goal_id)
  const own = (tasks.data ?? []).filter((t) => t.project_id === p.id && !t.parent_task_id)
  const open = own.filter((t) => t.status !== 'completed' && t.status !== 'cancelled')
  const done = own.filter((t) => t.status === 'completed')

  return (
    <>
      <Link
        to="/tasks?view=projects"
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> Projects
      </Link>
      <PageHeader
        title={p.title}
        description={p.description ?? undefined}
        actions={
          <ItemActions
            label="project"
            archived={p.status === 'archived'}
            onEdit={() => setEditing(true)}
            onArchiveToggle={() =>
              save.mutate({
                id: p.id,
                input: { status: p.status === 'archived' ? 'active' : 'archived' },
              })
            }
            onDelete={() =>
              remove.mutate(p.id, { onSuccess: () => navigate('/tasks?view=projects') })
            }
            deleteDescription="The project is deleted. Its tasks are kept and move to your inbox. This cannot be undone."
          />
        }
      />
      <div className="-mt-3 mb-6 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
        <StatusBadge status={p.status} />
        {goal ? (
          <Link to={`/goals/${goal.id}`} className="hover:underline">
            Goal: {goal.title}
          </Link>
        ) : (
          <span>No goal</span>
        )}
        {p.deadline && (
          <span className="inline-flex items-center gap-1">
            <CalendarClock className="size-4" aria-hidden />{' '}
            {formatDateKey(p.deadline, { dateStyle: 'medium' })}
          </span>
        )}
      </div>

      <section aria-label="Focus time" className="mb-6 rounded-xl border bg-card p-4">
        <ProjectFocusStats projectId={p.id} />
      </section>

      <div className="grid gap-4">
        <QuickAdd
          defaults={{ project_id: p.id, status: 'planned' }}
          placeholder={`Add a task to ${p.title}`}
        />
        {tasks.isPending ? (
          <InlineSpinner label="Loading tasks" />
        ) : open.length === 0 ? (
          <EmptyState
            icon={ListTodo}
            title="No open tasks"
            description="Add the next concrete step above."
          />
        ) : (
          <TaskList items={taskItems(open)} label="Open tasks" />
        )}
        {done.length > 0 && (
          <div>
            <button
              type="button"
              className="text-sm text-muted-foreground hover:text-foreground"
              aria-expanded={showDone}
              onClick={() => setShowDone((s) => !s)}
            >
              {showDone ? 'Hide' : 'Show'} completed ({done.length})
            </button>
            {showDone && (
              <div className="mt-2">
                <TaskList items={taskItems(done)} label="Completed tasks" />
              </div>
            )}
          </div>
        )}
      </div>

      <ProjectFormDialog open={editing} onOpenChange={setEditing} project={p} />
    </>
  )
}
