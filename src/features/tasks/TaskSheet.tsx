import { useState } from 'react'
import { Link } from 'react-router'
import { CalendarPlus, Pencil, Plus, SkipForward, Timer, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { PriorityBadge, StatusBadge } from '@/components/Badges'
import { addDays, formatDateKey, WEEKDAY_LABELS } from '@/lib/dates'
import { cn } from '@/lib/utils'
import type { Task, TaskOccurrence, TaskSchedule } from '@/lib/types'
import { useGoals } from '@/features/goals/api'
import { useProjects } from '@/features/projects/api'
import { useCalendarContext } from '@/features/profile/api'
import { subtasksOf } from './domain'
import { useDeleteTask, useSaveTask, useSkipOccurrence, useToggleTask } from './api'
import { TaskFormDialog } from './TaskFormDialog'

interface Props {
  task: Task | null
  allTasks: Task[]
  schedule?: TaskSchedule
  occurrence?: TaskOccurrence
  onClose: () => void
}

function describeSchedule(s: TaskSchedule): string {
  if (s.rule === 'daily') return 'Every day'
  if (s.rule === 'weekly') return `Every ${s.weekdays.map((d) => WEEKDAY_LABELS[d]).join(', ')}`
  return `Monthly on day ${s.month_day}`
}

export function TaskSheet({ task, allTasks, schedule, occurrence, onClose }: Props) {
  const [editing, setEditing] = useState<Task | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [newSub, setNewSub] = useState('')
  const { today } = useCalendarContext()
  const { data: projects = [] } = useProjects()
  const { data: goals = [] } = useGoals()
  const save = useSaveTask()
  const toggle = useToggleTask()
  const remove = useDeleteTask()
  const skip = useSkipOccurrence()

  const open = task !== null
  const subtasks = task ? subtasksOf(task.id, allTasks) : []
  const project = projects.find((p) => p.id === task?.project_id)
  const goal = goals.find((g) => g.id === task?.goal_id)

  const plan = (date: string | null) => {
    if (!task) return
    save.mutate(
      {
        id: task.id,
        input: {
          planned_date: date,
          ...(task.status === 'inbox' && date ? { status: 'planned' } : {}),
        },
      },
      { onSuccess: () => toast.success(date ? `Planned for ${formatDateKey(date)}` : 'Unplanned') },
    )
  }

  const addSubtask = (e: React.FormEvent) => {
    e.preventDefault()
    if (!task || !newSub.trim()) return
    save.mutate(
      {
        input: {
          title: newSub.trim(),
          parent_task_id: task.id,
          status: 'planned',
          sort_order: subtasks.length,
        },
      },
      { onSuccess: () => setNewSub('') },
    )
  }

  return (
    <>
      <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          {task && (
            <>
              <SheetHeader>
                <SheetTitle className="pr-6 leading-snug">{task.title}</SheetTitle>
                <SheetDescription className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={task.status} />
                  <PriorityBadge priority={task.priority} />
                  {schedule && <span className="text-xs">{describeSchedule(schedule)}</span>}
                </SheetDescription>
              </SheetHeader>

              <div className="grid gap-5 px-4 pb-6 text-sm">
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
                  {goal && (
                    <>
                      <dt className="text-muted-foreground">Goal</dt>
                      <dd>
                        <Link
                          to={`/goals/${goal.id}`}
                          className="hover:underline"
                          onClick={onClose}
                        >
                          {goal.title}
                        </Link>
                      </dd>
                    </>
                  )}
                  {project && (
                    <>
                      <dt className="text-muted-foreground">Project</dt>
                      <dd>
                        <Link
                          to={`/projects/${project.id}`}
                          className="hover:underline"
                          onClick={onClose}
                        >
                          {project.title}
                        </Link>
                      </dd>
                    </>
                  )}
                  {occurrence && (
                    <>
                      <dt className="text-muted-foreground">This occurrence</dt>
                      <dd>{formatDateKey(occurrence.occurrence_date, { dateStyle: 'medium' })}</dd>
                    </>
                  )}
                  {!schedule && task.planned_date && (
                    <>
                      <dt className="text-muted-foreground">Planned</dt>
                      <dd>{formatDateKey(task.planned_date, { dateStyle: 'medium' })}</dd>
                    </>
                  )}
                  {task.due_date && (
                    <>
                      <dt className="text-muted-foreground">Due</dt>
                      <dd>{formatDateKey(task.due_date, { dateStyle: 'medium' })}</dd>
                    </>
                  )}
                  {task.estimated_minutes && (
                    <>
                      <dt className="text-muted-foreground">Estimate</dt>
                      <dd>{task.estimated_minutes} min</dd>
                    </>
                  )}
                  {task.completed_at && (
                    <>
                      <dt className="text-muted-foreground">Completed</dt>
                      <dd>{new Date(task.completed_at).toLocaleString()}</dd>
                    </>
                  )}
                </dl>

                {task.notes && (
                  <p className="whitespace-pre-wrap text-muted-foreground">{task.notes}</p>
                )}

                <div className="flex flex-wrap gap-2">
                  {task.status !== 'completed' && task.status !== 'cancelled' && (
                    <Button
                      size="sm"
                      asChild
                      className="bg-focus text-focus-foreground hover:bg-focus/90"
                    >
                      <Link to={`/focus?task=${task.id}`} onClick={onClose}>
                        <Timer aria-hidden /> Focus
                      </Link>
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => setEditing(task)}>
                    <Pencil aria-hidden /> Edit
                  </Button>
                  {!schedule && !task.parent_task_id && task.status !== 'completed' && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => plan(today)}
                        disabled={task.planned_date === today}
                      >
                        <CalendarPlus aria-hidden /> Today
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => plan(addDays(today, 1))}>
                        Tomorrow
                      </Button>
                      {task.planned_date && (
                        <Button size="sm" variant="ghost" onClick={() => plan(null)}>
                          Unplan
                        </Button>
                      )}
                    </>
                  )}
                  {occurrence && occurrence.status === 'pending' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => skip.mutate(occurrence.id, { onSuccess: onClose })}
                    >
                      <SkipForward aria-hidden /> Skip this one
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive"
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 aria-hidden /> Delete
                  </Button>
                </div>

                {!task.parent_task_id && (
                  <section aria-labelledby="subtasks-heading">
                    <h3 id="subtasks-heading" className="mb-2 font-medium">
                      Subtasks
                    </h3>
                    {subtasks.length > 0 && (
                      <ul className="mb-2 divide-y rounded-lg border">
                        {subtasks.map((s) => (
                          <li key={s.id} className="flex items-center gap-3 px-3 py-2">
                            <Checkbox
                              checked={s.status === 'completed'}
                              disabled={toggle.isPending}
                              onCheckedChange={(c) =>
                                toggle.mutate({ taskId: s.id, complete: c === true })
                              }
                              aria-label={`Mark subtask "${s.title}" ${s.status === 'completed' ? 'not done' : 'done'}`}
                            />
                            <button
                              type="button"
                              className={cn(
                                'flex-1 text-left',
                                s.status === 'completed' && 'text-muted-foreground line-through',
                              )}
                              onClick={() => setEditing(s)}
                            >
                              {s.title}
                            </button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-7"
                              aria-label={`Delete subtask "${s.title}"`}
                              onClick={() => remove.mutate(s.id)}
                            >
                              <Trash2 className="size-3.5" aria-hidden />
                            </Button>
                          </li>
                        ))}
                      </ul>
                    )}
                    <form onSubmit={addSubtask} className="flex gap-2">
                      <Input
                        value={newSub}
                        onChange={(e) => setNewSub(e.target.value)}
                        placeholder="Add a subtask"
                        aria-label="New subtask title"
                        maxLength={300}
                      />
                      <Button
                        type="submit"
                        variant="secondary"
                        size="icon"
                        aria-label="Add subtask"
                        disabled={!newSub.trim()}
                      >
                        <Plus aria-hidden />
                      </Button>
                    </form>
                  </section>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      <TaskFormDialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        task={editing ?? undefined}
        schedule={editing?.id === task?.id ? schedule : undefined}
      />
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete task?"
        description={
          schedule
            ? 'This deletes the recurring task, all its occurrences and its subtasks. This cannot be undone.'
            : 'This deletes the task and its subtasks. This cannot be undone. Consider archiving instead.'
        }
        confirmLabel="Delete"
        destructive
        onConfirm={() => task && remove.mutate(task.id, { onSuccess: onClose })}
      />
    </>
  )
}
