import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Field, NativeSelect } from '@/components/form/Field'
import { optionalDate, optionalText, optionalUuid, requiredTitle, str } from '@/lib/form'
import { PROJECT_STATUSES, humanize, type Project } from '@/lib/types'
import { useGoals } from '@/features/goals/api'
import { useSaveProject } from './api'

const schema = z.object({
  title: requiredTitle(200),
  description: optionalText(5000),
  status: z.enum(['planned', 'active', 'on_hold', 'completed', 'archived']),
  deadline: optionalDate,
  goal_id: optionalUuid,
})

type FormIn = z.input<typeof schema>
type FormOut = z.output<typeof schema>

const toForm = (p?: Project, goalId?: string | null): FormIn => ({
  title: p?.title ?? '',
  description: str(p?.description),
  status: p?.status ?? 'active',
  deadline: str(p?.deadline),
  goal_id: str(p ? p.goal_id : goalId),
})

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  project?: Project
  defaultGoalId?: string | null
}

export function ProjectFormDialog({ open, onOpenChange, project, defaultGoalId }: Props) {
  const save = useSaveProject()
  const { data: goals = [] } = useGoals()
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormIn, unknown, FormOut>({
    resolver: zodResolver(schema),
    defaultValues: toForm(project, defaultGoalId),
  })

  useEffect(() => {
    if (open) reset(toForm(project, defaultGoalId))
  }, [open, project, defaultGoalId, reset])

  const onSubmit = async (values: FormOut) => {
    await save.mutateAsync({ id: project?.id, input: values })
    toast.success(project ? 'Project updated' : 'Project created')
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{project ? 'Edit project' : 'New project'}</DialogTitle>
          <DialogDescription>A concrete piece of work towards a goal.</DialogDescription>
        </DialogHeader>
        <form id="project-form" onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
          <Field label="Title" error={errors.title?.message}>
            {(a) => <Input autoFocus {...a} {...register('title')} />}
          </Field>
          <Field label="Goal" hint="Optional — standalone projects are allowed">
            {(a) => (
              <NativeSelect {...a} {...register('goal_id')}>
                <option value="">No goal</option>
                {goals
                  .filter((g) => g.status !== 'archived' || g.id === project?.goal_id)
                  .map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title}
                    </option>
                  ))}
              </NativeSelect>
            )}
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Status">
              {(a) => (
                <NativeSelect {...a} {...register('status')}>
                  {PROJECT_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {humanize(s)}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </Field>
            <Field label="Deadline" error={errors.deadline?.message}>
              {(a) => <Input type="date" {...a} {...register('deadline')} />}
            </Field>
          </div>
          <Field label="Description" error={errors.description?.message}>
            {(a) => <Textarea rows={3} {...a} {...register('description')} />}
          </Field>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="project-form" disabled={isSubmitting}>
            {isSubmitting ? 'Saving…' : project ? 'Save' : 'Create project'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
