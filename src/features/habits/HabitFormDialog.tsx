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
import { optionalText, optionalUuid, requiredTitle, str } from '@/lib/form'
import { WEEKDAY_LABELS } from '@/lib/dates'
import { useGoals } from '@/features/goals/api'
import { useSaveHabit, type Habit } from './api'

const schema = z
  .object({
    title: requiredTitle(120),
    description: optionalText(1000),
    schedule: z.enum(['daily', 'weekdays']),
    weekdays: z.array(z.string()),
    goal_id: optionalUuid,
  })
  .refine((v) => v.schedule === 'daily' || v.weekdays.length > 0, {
    message: 'Pick at least one day',
    path: ['weekdays'],
  })
type FormIn = z.input<typeof schema>
type FormOut = z.output<typeof schema>

const toForm = (h?: Habit): FormIn => ({
  title: h?.title ?? '',
  description: str(h?.description),
  schedule: h?.schedule ?? 'daily',
  weekdays: (h?.weekdays ?? []).map(String),
  goal_id: str(h?.goal_id),
})

export function HabitFormDialog({
  open,
  onOpenChange,
  habit,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  habit?: Habit
}) {
  const save = useSaveHabit()
  const { data: goals = [] } = useGoals()
  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<FormIn, unknown, FormOut>({
    resolver: zodResolver(schema),
    defaultValues: toForm(habit),
  })

  useEffect(() => {
    if (open) reset(toForm(habit))
  }, [open, habit, reset])
  const schedule = useWatch({ control, name: 'schedule' })

  const onSubmit = async (v: FormOut) => {
    await save.mutateAsync({
      id: habit?.id,
      input: {
        title: v.title,
        description: v.description,
        schedule: v.schedule,
        weekdays: v.schedule === 'weekdays' ? v.weekdays.map(Number).sort() : [],
        goal_id: v.goal_id,
      },
    })
    toast.success(habit ? 'Habit updated' : 'Habit created')
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{habit ? 'Edit habit' : 'New habit'}</DialogTitle>
          <DialogDescription>Small, repeatable, and worth 5 XP each time.</DialogDescription>
        </DialogHeader>
        <form id="habit-form" onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
          <Field label="Habit" error={errors.title?.message}>
            {(a) => (
              <Input autoFocus placeholder="e.g. Read 10 pages" {...a} {...register('title')} />
            )}
          </Field>
          <Field label="Repeat">
            {(a) => (
              <NativeSelect {...a} {...register('schedule')}>
                <option value="daily">Every day</option>
                <option value="weekdays">On selected days</option>
              </NativeSelect>
            )}
          </Field>
          {schedule === 'weekdays' && (
            <div>
              <div role="group" aria-label="Days" className="flex flex-wrap gap-1.5">
                {WEEKDAY_LABELS.map((label, i) => (
                  <label
                    key={label}
                    className="cursor-pointer rounded-md border px-2.5 py-1.5 text-xs has-checked:border-primary has-checked:bg-accent has-checked:text-accent-foreground"
                  >
                    <input
                      type="checkbox"
                      value={String(i)}
                      className="sr-only"
                      {...register('weekdays')}
                    />
                    {label}
                  </label>
                ))}
              </div>
              {errors.weekdays && (
                <p role="alert" className="mt-1 text-xs text-destructive">
                  {errors.weekdays.message}
                </p>
              )}
            </div>
          )}
          <Field label="Goal (optional)">
            {(a) => (
              <NativeSelect {...a} {...register('goal_id')}>
                <option value="">No goal</option>
                {goals
                  .filter((g) => g.status !== 'archived' || g.id === habit?.goal_id)
                  .map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title}
                    </option>
                  ))}
              </NativeSelect>
            )}
          </Field>
          <Field label="Notes" error={errors.description?.message}>
            {(a) => <Textarea rows={2} {...a} {...register('description')} />}
          </Field>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="habit-form" disabled={isSubmitting}>
            {isSubmitting ? 'Saving…' : habit ? 'Save' : 'Create habit'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
