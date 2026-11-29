import { useEffect } from 'react'
import { useForm, useWatch } from 'react-hook-form'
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
import { optionalDate, optionalText, requiredTitle, str } from '@/lib/form'
import { GOAL_STATUSES, PRIORITIES, humanize, type Goal } from '@/lib/types'
import { useSaveGoal } from './api'

const schema = z
  .object({
    title: requiredTitle(200),
    description: optionalText(5000),
    priority: z.enum(['low', 'medium', 'high', 'critical']),
    status: z.enum(['not_started', 'active', 'completed', 'archived']),
    category: optionalText(60),
    start_date: optionalDate,
    deadline: optionalDate,
    progress_mode: z.enum(['manual', 'milestones']),
    progress: z.coerce.number<string>().int().min(0).max(100),
  })
  .refine((v) => !v.start_date || !v.deadline || v.deadline >= v.start_date, {
    message: 'Deadline must be on or after the start date',
    path: ['deadline'],
  })

type FormIn = z.input<typeof schema>
type FormOut = z.output<typeof schema>

function defaults(goal?: Goal): FormIn {
  return {
    title: goal?.title ?? '',
    description: str(goal?.description),
    priority: goal?.priority ?? 'medium',
    status: goal?.status ?? 'active',
    category: str(goal?.category),
    start_date: str(goal?.start_date),
    deadline: str(goal?.deadline),
    progress_mode: goal?.progress_mode ?? 'manual',
    progress: String(goal?.progress ?? 0),
  }
}

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  goal?: Goal
  onSaved?: (goal: Goal) => void
}

export function GoalFormDialog({ open, onOpenChange, goal, onSaved }: Props) {
  const save = useSaveGoal()
  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<FormIn, unknown, FormOut>({
    resolver: zodResolver(schema),
    defaultValues: defaults(goal),
  })

  useEffect(() => {
    if (open) reset(defaults(goal))
  }, [open, goal, reset])

  const onSubmit = async (values: FormOut) => {
    const saved = await save.mutateAsync({ id: goal?.id, input: values })
    toast.success(goal ? 'Goal updated' : 'Goal created')
    onOpenChange(false)
    onSaved?.(saved)
  }

  const progressMode = useWatch({ control, name: 'progress_mode' })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{goal ? 'Edit goal' : 'New goal'}</DialogTitle>
          <DialogDescription>What do you want to achieve?</DialogDescription>
        </DialogHeader>
        <form id="goal-form" onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
          <Field label="Title" error={errors.title?.message}>
            {(a) => <Input autoFocus {...a} {...register('title')} />}
          </Field>
          <Field label="Description" error={errors.description?.message}>
            {(a) => <Textarea rows={3} {...a} {...register('description')} />}
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Priority">
              {(a) => (
                <NativeSelect {...a} {...register('priority')}>
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {humanize(p)}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </Field>
            <Field label="Status">
              {(a) => (
                <NativeSelect {...a} {...register('status')}>
                  {GOAL_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {humanize(s)}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </Field>
            <Field label="Start date" error={errors.start_date?.message}>
              {(a) => <Input type="date" {...a} {...register('start_date')} />}
            </Field>
            <Field label="Deadline" error={errors.deadline?.message}>
              {(a) => <Input type="date" {...a} {...register('deadline')} />}
            </Field>
          </div>
          <Field
            label="Category"
            hint="e.g. Career, Health, Learning"
            error={errors.category?.message}
          >
            {(a) => <Input {...a} {...register('category')} />}
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Measure progress by">
              {(a) => (
                <NativeSelect {...a} {...register('progress_mode')}>
                  <option value="manual">My own estimate</option>
                  <option value="milestones">Milestones completed</option>
                </NativeSelect>
              )}
            </Field>
            {progressMode === 'manual' && (
              <Field label="Progress (%)" error={errors.progress?.message}>
                {(a) => (
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={100}
                    {...a}
                    {...register('progress')}
                  />
                )}
              </Field>
            )}
          </div>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="goal-form" disabled={isSubmitting}>
            {isSubmitting ? 'Saving…' : goal ? 'Save' : 'Create goal'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
