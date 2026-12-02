import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { relativeDateLabel } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { useCalendarContext } from '@/features/profile/api'
import { useDeleteMilestone, useMilestones, useSaveMilestone, useToggleMilestone } from './api'

export function MilestoneList({ goalId }: { goalId: string }) {
  const { data: milestones = [] } = useMilestones(goalId)
  const save = useSaveMilestone()
  const toggle = useToggleMilestone()
  const remove = useDeleteMilestone()
  const { today } = useCalendarContext()
  const [title, setTitle] = useState('')
  const [due, setDue] = useState('')

  const add = (e: React.FormEvent) => {
    e.preventDefault()
    const t = title.trim()
    if (!t) return
    save.mutate(
      {
        input: { goal_id: goalId, title: t, due_date: due || null, sort_order: milestones.length },
      },
      {
        onSuccess: () => {
          setTitle('')
          setDue('')
        },
      },
    )
  }

  return (
    <div>
      {milestones.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No milestones yet. Break the goal into checkpoints — each one earns 100 XP.
        </p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {milestones.map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-3 py-2.5">
              <Checkbox
                checked={!!m.completed_at}
                disabled={toggle.isPending}
                onCheckedChange={(c) => toggle.mutate({ id: m.id, complete: c === true })}
                aria-label={`Mark "${m.title}" ${m.completed_at ? 'not reached' : 'reached'}`}
              />
              <span
                className={cn(
                  'flex-1 text-sm',
                  m.completed_at && 'text-muted-foreground line-through',
                )}
              >
                {m.title}
              </span>
              {m.due_date && (
                <span className="text-xs text-muted-foreground">
                  {relativeDateLabel(m.due_date, today)}
                </span>
              )}
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label={`Delete milestone "${m.title}"`}
                onClick={() => remove.mutate(m.id)}
              >
                <Trash2 className="size-4" aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} className="mt-3 flex flex-wrap gap-2">
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Add a milestone"
          aria-label="New milestone title"
          maxLength={200}
          className="min-w-0 basis-full sm:flex-1 sm:basis-0"
        />
        <Input
          type="date"
          value={due}
          onChange={(e) => setDue(e.target.value)}
          aria-label="Milestone due date (optional)"
          className="min-w-0 flex-1 sm:w-40 sm:flex-none"
        />
        <Button type="submit" variant="secondary" disabled={!title.trim() || save.isPending}>
          <Plus aria-hidden /> Add
        </Button>
      </form>
    </div>
  )
}
