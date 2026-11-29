import { useMemo, useState } from 'react'
import { CircleSlash, FolderKanban, ListTodo, Plus, Search, Target } from 'lucide-react'
import { toast } from 'sonner'
import { Input } from '@/components/ui/input'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import type { Goal, Project, Task } from '@/lib/types'
import { useCalendarContext } from '@/features/profile/api'
import { useSaveTask } from '@/features/tasks/api'
import { isOpen } from '@/features/tasks/domain'
import type { FocusContext } from './context'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  tasks: Task[]
  projects: Project[]
  goals: Goal[]
  value: FocusContext
  onSelect: (ctx: FocusContext) => void
}

/** Pick what this session is for: a task (goal/project inherited), a project, a goal or nothing. */
export function ContextPicker({
  open,
  onOpenChange,
  tasks,
  projects,
  goals,
  value,
  onSelect,
}: Props) {
  const [query, setQuery] = useState('')
  const save = useSaveTask()
  const { today } = useCalendarContext()
  const q = query.trim().toLowerCase()
  const match = (s: string) => !q || s.toLowerCase().includes(q)

  const openTasks = useMemo(
    () =>
      tasks
        .filter((t) => isOpen(t) && !t.parent_task_id)
        // Today's plan first, then by priority-ish recency.
        .sort(
          (a, b) =>
            Number(b.planned_date === today) - Number(a.planned_date === today) ||
            b.updated_at.localeCompare(a.updated_at),
        ),
    [tasks, today],
  )
  const projectById = new Map(projects.map((p) => [p.id, p]))
  const liveProjects = projects.filter((p) => p.status !== 'archived' && p.status !== 'completed')
  const liveGoals = goals.filter((g) => g.status === 'active' || g.status === 'not_started')

  const choose = (ctx: FocusContext) => {
    onSelect(ctx)
    onOpenChange(false)
    setQuery('')
  }

  const quickCreate = () => {
    const title = query.trim()
    if (!title) return
    save.mutate(
      { input: { title, status: 'planned', planned_date: today } },
      {
        onSuccess: (task) => {
          toast.success('Task created and planned for today')
          choose({ taskId: task.id, projectId: null, goalId: null })
        },
      },
    )
  }

  const item = (selected: boolean) =>
    cn(
      'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm hover:bg-muted',
      selected && 'bg-accent text-accent-foreground',
    )

  const tasksShown = openTasks.filter((t) => match(t.title)).slice(0, 50)
  const projectsShown = liveProjects.filter((p) => match(p.title))
  const goalsShown = liveGoals.filter((g) => match(g.title))

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-2xl pb-safe">
        <SheetHeader>
          <SheetTitle>What are you focusing on?</SheetTitle>
          <SheetDescription>Goal and project are filled in from the task.</SheetDescription>
        </SheetHeader>
        <div className="grid gap-4 px-4 pb-6">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (tasksShown.length === 0) quickCreate()
            }}
            className="relative"
          >
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search or type a new task"
              aria-label="Search tasks, projects and goals, or type a new task"
              className="h-10 pl-9"
              maxLength={300}
            />
          </form>

          {q && (
            <button
              type="button"
              className={item(false)}
              onClick={quickCreate}
              disabled={save.isPending}
            >
              <Plus className="size-4 text-primary" aria-hidden />
              Create task “{query.trim()}”
            </button>
          )}

          <button
            type="button"
            className={item(!value.taskId && !value.projectId && !value.goalId)}
            onClick={() => choose({ taskId: null, projectId: null, goalId: null })}
          >
            <CircleSlash className="size-4 text-muted-foreground" aria-hidden />
            No task (unassigned)
          </button>

          {tasksShown.length > 0 && (
            <section aria-label="Tasks">
              <h3 className="mb-1 px-3 text-xs font-medium text-muted-foreground">Tasks</h3>
              <ul>
                {tasksShown.map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      className={item(value.taskId === t.id)}
                      onClick={() => choose({ taskId: t.id, projectId: null, goalId: null })}
                    >
                      <ListTodo className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                      <span className="min-w-0 flex-1 truncate">{t.title}</span>
                      {t.planned_date === today && (
                        <span className="text-xs text-primary">Today</span>
                      )}
                      {t.project_id && (
                        <span className="max-w-28 truncate text-xs text-muted-foreground">
                          {projectById.get(t.project_id)?.title}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {projectsShown.length > 0 && (
            <section aria-label="Projects">
              <h3 className="mb-1 px-3 text-xs font-medium text-muted-foreground">Projects</h3>
              <ul>
                {projectsShown.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      className={item(!value.taskId && value.projectId === p.id)}
                      onClick={() => choose({ taskId: null, projectId: p.id, goalId: null })}
                    >
                      <FolderKanban className="size-4 text-muted-foreground" aria-hidden />
                      <span className="truncate">{p.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {goalsShown.length > 0 && (
            <section aria-label="Goals">
              <h3 className="mb-1 px-3 text-xs font-medium text-muted-foreground">Goals</h3>
              <ul>
                {goalsShown.map((g) => (
                  <li key={g.id}>
                    <button
                      type="button"
                      className={item(!value.taskId && !value.projectId && value.goalId === g.id)}
                      onClick={() => choose({ taskId: null, projectId: null, goalId: g.id })}
                    >
                      <Target className="size-4 text-muted-foreground" aria-hidden />
                      <span className="truncate">{g.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
