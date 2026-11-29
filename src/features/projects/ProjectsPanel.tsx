import { useState } from 'react'
import { FolderKanban, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EmptyState, ErrorState } from '@/components/States'
import { InlineSpinner } from '@/components/FullPageSpinner'
import { NativeSelect } from '@/components/form/Field'
import { useGoals } from '@/features/goals/api'
import { useCalendarContext } from '@/features/profile/api'
import { useTasks } from '@/features/tasks/api'
import { useProjects } from './api'
import { ProjectCards } from './ProjectCards'
import { ProjectFormDialog } from './ProjectFormDialog'

export function ProjectsPanel() {
  const [creating, setCreating] = useState(false)
  const [show, setShow] = useState<'current' | 'completed' | 'archived'>('current')
  const projects = useProjects()
  const { data: tasks = [] } = useTasks()
  const { data: goals = [] } = useGoals()
  const { today } = useCalendarContext()

  if (projects.isPending) return <InlineSpinner label="Loading projects" />
  if (projects.isError)
    return <ErrorState error={projects.error} onRetry={() => void projects.refetch()} />

  const list = projects.data.filter((p) =>
    show === 'current' ? !['completed', 'archived'].includes(p.status) : p.status === show,
  )

  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between gap-2">
        <NativeSelect
          aria-label="Show projects"
          className="w-40"
          value={show}
          onChange={(e) => setShow(e.target.value as typeof show)}
        >
          <option value="current">Current</option>
          <option value="completed">Completed</option>
          <option value="archived">Archived</option>
        </NativeSelect>
        <Button onClick={() => setCreating(true)}>
          <Plus aria-hidden /> New project
        </Button>
      </div>
      {list.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects here"
          description="Projects group related tasks, usually under a goal."
        />
      ) : (
        <ProjectCards projects={list} tasks={tasks} goals={goals} today={today} />
      )}
      <ProjectFormDialog open={creating} onOpenChange={setCreating} />
    </div>
  )
}
