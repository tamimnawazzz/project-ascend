import { useMemo, useState } from 'react'
import { useProjects } from '@/features/projects/api'
import { useCalendarContext } from '@/features/profile/api'
import { subtaskProgress, type PlanItem } from './domain'
import { useSchedules, useTasks } from './api'
import { TaskRow } from './TaskRow'
import { TaskSheet } from './TaskSheet'

/** A list of task rows; tapping one opens its detail sheet (always showing fresh data). */
export function TaskList({ items, label }: { items: PlanItem[]; label: string }) {
  const [selected, setSelected] = useState<string | null>(null) // PlanItem key
  const { data: allTasks = [] } = useTasks()
  const { data: schedules = [] } = useSchedules()
  const { data: projects = [] } = useProjects()
  const { today } = useCalendarContext()

  const scheduleByTask = useMemo(() => new Map(schedules.map((s) => [s.task_id, s])), [schedules])
  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects])

  const selectedItem = items.find((i) => i.key === selected)
  // Prefer the freshest copy of the task from the shared cache.
  const selectedTask = selectedItem
    ? (allTasks.find((t) => t.id === selectedItem.task.id) ?? selectedItem.task)
    : null

  return (
    <>
      <ul aria-label={label} className="divide-y rounded-xl border bg-card">
        {items.map((item) => (
          <TaskRow
            key={item.key}
            task={item.task}
            occurrence={item.kind === 'occurrence' ? item.occurrence : undefined}
            done={item.done}
            today={today}
            project={item.task.project_id ? projectById.get(item.task.project_id) : undefined}
            recurring={scheduleByTask.has(item.task.id)}
            subtasks={subtaskProgress(item.task.id, allTasks)}
            onOpen={() => setSelected(item.key)}
          />
        ))}
      </ul>
      <TaskSheet
        task={selectedTask}
        allTasks={allTasks}
        schedule={selectedTask ? scheduleByTask.get(selectedTask.id) : undefined}
        occurrence={selectedItem?.kind === 'occurrence' ? selectedItem.occurrence : undefined}
        onClose={() => setSelected(null)}
      />
    </>
  )
}
