import { useState } from 'react'
import { Plus, SlidersHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useSaveTask } from './api'
import { TaskFormDialog, type TaskDefaults } from './TaskFormDialog'

/** One-line task capture; the sliders button opens the full form with the same context. */
export function QuickAdd({
  defaults,
  placeholder = 'Add a task',
}: {
  defaults: TaskDefaults
  placeholder?: string
}) {
  const [title, setTitle] = useState('')
  const [fullForm, setFullForm] = useState(false)
  const save = useSaveTask()

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const t = title.trim()
    if (!t) return
    save.mutate(
      {
        input: {
          title: t,
          project_id: defaults.project_id ?? null,
          goal_id: defaults.project_id ? null : (defaults.goal_id ?? null),
          planned_date: defaults.planned_date ?? null,
          status: defaults.status ?? (defaults.planned_date ? 'planned' : 'inbox'),
        },
      },
      { onSuccess: () => setTitle('') },
    )
  }

  return (
    <>
      <form onSubmit={submit} className="flex gap-2">
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          maxLength={300}
          className="h-10"
        />
        <Button
          type="submit"
          className="h-10"
          disabled={!title.trim() || save.isPending}
          aria-label="Add task"
        >
          <Plus aria-hidden />
          <span className="hidden sm:inline">Add</span>
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-10"
          onClick={() => setFullForm(true)}
          aria-label="Add task with details"
        >
          <SlidersHorizontal aria-hidden />
        </Button>
      </form>
      <TaskFormDialog open={fullForm} onOpenChange={setFullForm} defaults={defaults} />
    </>
  )
}
