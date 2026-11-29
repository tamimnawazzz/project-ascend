import { CalendarClock, FolderKanban, ListChecks, Repeat } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { PriorityBadge } from '@/components/Badges'
import { compareDateKeys, relativeDateLabel, type DateKey } from '@/lib/dates'
import { cn } from '@/lib/utils'
import type { Project, Task, TaskOccurrence } from '@/lib/types'
import { useToggleTask } from './api'

interface TaskRowProps {
  task: Task
  occurrence?: TaskOccurrence
  done: boolean
  today: DateKey
  project?: Project
  recurring?: boolean
  subtasks?: { done: number; total: number }
  onOpen: () => void
}

export function TaskRow({
  task,
  occurrence,
  done,
  today,
  project,
  recurring,
  subtasks,
  onOpen,
}: TaskRowProps) {
  const toggle = useToggleTask()
  const canToggle = task.status !== 'cancelled' && task.status !== 'archived'
  const overdue = !done && task.due_date && compareDateKeys(task.due_date, today) < 0

  return (
    <li className="flex items-start gap-3 px-3 py-2.5">
      <Checkbox
        className="mt-0.5 size-5"
        checked={done}
        disabled={!canToggle || toggle.isPending || (recurring && !occurrence)}
        onCheckedChange={(c) =>
          toggle.mutate({ taskId: task.id, occurrenceId: occurrence?.id, complete: c === true })
        }
        aria-label={`Mark "${task.title}" ${done ? 'not done' : 'done'}`}
      />
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
        <span className={cn('block text-sm', done && 'text-muted-foreground line-through')}>
          {task.title}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {task.priority !== 'medium' && <PriorityBadge priority={task.priority} />}
          {project && (
            <span className="inline-flex items-center gap-1">
              <FolderKanban className="size-3.5" aria-hidden />
              {project.title}
            </span>
          )}
          {recurring && (
            <span className="inline-flex items-center gap-1">
              <Repeat className="size-3.5" aria-hidden />
              Repeats
            </span>
          )}
          {task.due_date && (
            <span className={cn('inline-flex items-center gap-1', overdue && 'text-destructive')}>
              <CalendarClock className="size-3.5" aria-hidden />
              Due {relativeDateLabel(task.due_date, today).toLowerCase()}
            </span>
          )}
          {subtasks && subtasks.total > 0 && (
            <span className="inline-flex items-center gap-1">
              <ListChecks className="size-3.5" aria-hidden />
              {subtasks.done}/{subtasks.total}
            </span>
          )}
          {task.estimated_minutes && <span>{task.estimated_minutes} min</span>}
          {task.tags.map((t) => (
            <span key={t}>#{t}</span>
          ))}
        </span>
      </button>
    </li>
  )
}
