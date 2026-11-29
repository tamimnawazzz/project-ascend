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
import {
  optionalDate,
  optionalInt,
  optionalText,
  optionalUuid,
  requiredTitle,
  str,
} from '@/lib/form'
import { WEEKDAY_LABELS, type DateKey } from '@/lib/dates'
import { PRIORITIES, humanize, type Task, type TaskSchedule } from '@/lib/types'
import { useGoals } from '@/features/goals/api'
import { useProjects } from '@/features/projects/api'
import { useCalendarContext } from '@/features/profile/api'
import { parseTags } from './domain'
import { useSaveTask, type ScheduleInput } from './api'

const EDITABLE_STATUSES = ['inbox', 'planned', 'in_progress', 'cancelled', 'archived'] as const

const schema = z
  .object({
    title: requiredTitle(300),
    notes: optionalText(10000),
    priority: z.enum(['low', 'medium', 'high', 'critical']),
    status: z.enum(EDITABLE_STATUSES),
    project_id: optionalUuid,
    goal_id: optionalUuid,
    planned_date: optionalDate,
    start_date: optionalDate,
    due_date: optionalDate,
    estimated_minutes: optionalInt(1, 1440),
    category: optionalText(60),
    tags: z.string().max(1000).transform(parseTags),
    repeat: z.enum(['none', 'daily', 'weekly', 'monthly']),
    weekdays: z.array(z.string()),
    month_day: optionalInt(1, 31),
    repeat_start: optionalDate,
    repeat_end: optionalDate,
  })
  .refine((v) => !v.start_date || !v.due_date || v.due_date >= v.start_date, {
    message: 'Due date must be on or after the start date',
    path: ['due_date'],
  })
  .refine((v) => v.repeat !== 'weekly' || v.weekdays.length > 0, {
    message: 'Pick at least one day',
    path: ['weekdays'],
  })
  .refine((v) => v.repeat !== 'monthly' || v.month_day !== null, {
    message: 'Pick a day of the month',
    path: ['month_day'],
  })
  .refine((v) => !v.repeat_end || !v.repeat_start || v.repeat_end >= v.repeat_start, {
    message: 'End must be on or after the start',
    path: ['repeat_end'],
  })

type FormIn = z.input<typeof schema>
type FormOut = z.output<typeof schema>

export interface TaskDefaults {
  project_id?: string | null
  goal_id?: string | null
  planned_date?: DateKey | null
  status?: Task['status']
}

function toForm(today: DateKey, task?: Task, schedule?: TaskSchedule, d?: TaskDefaults): FormIn {
  const editableStatus = (EDITABLE_STATUSES as readonly string[]).includes(task?.status ?? '')
    ? (task!.status as FormIn['status'])
    : ((d?.status as FormIn['status']) ?? (d?.planned_date ? 'planned' : 'inbox'))
  return {
    title: task?.title ?? '',
    notes: str(task?.notes),
    priority: task?.priority ?? 'medium',
    status: editableStatus,
    project_id: str(task ? task.project_id : d?.project_id),
    goal_id: str(task ? task.goal_id : d?.goal_id),
    planned_date: str(task ? task.planned_date : d?.planned_date),
    start_date: str(task?.start_date),
    due_date: str(task?.due_date),
    estimated_minutes: str(task?.estimated_minutes),
    category: str(task?.category),
    tags: (task?.tags ?? []).join(', '),
    repeat: schedule?.rule ?? 'none',
    weekdays: (schedule?.weekdays ?? []).map(String),
    month_day: str(schedule?.month_day),
    repeat_start: schedule?.start_date ?? today,
    repeat_end: str(schedule?.end_date),
  }
}

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  task?: Task
  schedule?: TaskSchedule
  defaults?: TaskDefaults
}

export function TaskFormDialog({ open, onOpenChange, task, schedule, defaults }: Props) {
  const save = useSaveTask()
  const { today } = useCalendarContext()
  const { data: projects = [] } = useProjects()
  const { data: goals = [] } = useGoals()
  const isSubtask = !!task?.parent_task_id
  const isCompleted = task?.status === 'completed'

  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<FormIn, unknown, FormOut>({
    resolver: zodResolver(schema),
    defaultValues: toForm(today, task, schedule, defaults),
  })

  useEffect(() => {
    if (open) reset(toForm(today, task, schedule, defaults))
  }, [open, task, schedule, defaults, today, reset])

  const repeat = useWatch({ control, name: 'repeat' })
  const projectId = useWatch({ control, name: 'project_id' })
  const projectGoal = goals.find((g) => g.id === projects.find((p) => p.id === projectId)?.goal_id)

  const onSubmit = async (v: FormOut) => {
    const input = {
      title: v.title,
      notes: v.notes,
      priority: v.priority,
      ...(isCompleted ? {} : { status: v.status }),
      planned_date: v.planned_date,
      start_date: v.start_date,
      due_date: v.due_date,
      estimated_minutes: v.estimated_minutes,
      category: v.category,
      tags: v.tags,
      // Subtasks inherit project/goal from their parent in the database.
      ...(isSubtask ? {} : { project_id: v.project_id, goal_id: v.project_id ? null : v.goal_id }),
    }
    let sched: ScheduleInput | null | undefined
    if (!isSubtask) {
      sched =
        v.repeat === 'none'
          ? schedule
            ? null
            : undefined
          : {
              rule: v.repeat,
              weekdays: v.repeat === 'weekly' ? v.weekdays.map(Number).sort() : [],
              month_day: v.repeat === 'monthly' ? v.month_day : null,
              start_date: v.repeat_start ?? today,
              end_date: v.repeat_end,
            }
    }
    await save.mutateAsync({ id: task?.id, input, schedule: sched })
    toast.success(task ? 'Task updated' : 'Task created')
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {task ? (isSubtask ? 'Edit subtask' : 'Edit task') : 'New task'}
          </DialogTitle>
          <DialogDescription className="sr-only">Task details</DialogDescription>
        </DialogHeader>
        <form id="task-form" onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
          <Field label="Title" error={errors.title?.message}>
            {(a) => <Input autoFocus {...a} {...register('title')} />}
          </Field>

          {!isSubtask && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Project">
                {(a) => (
                  <NativeSelect {...a} {...register('project_id')}>
                    <option value="">No project</option>
                    {projects
                      .filter((p) => p.status !== 'archived' || p.id === task?.project_id)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))}
                  </NativeSelect>
                )}
              </Field>
              <Field label="Goal" hint={projectId ? 'From the project' : undefined}>
                {(a) =>
                  projectId ? (
                    <Input {...a} disabled value={projectGoal?.title ?? 'No goal'} readOnly />
                  ) : (
                    <NativeSelect {...a} {...register('goal_id')}>
                      <option value="">No goal</option>
                      {goals
                        .filter((g) => g.status !== 'archived' || g.id === task?.goal_id)
                        .map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.title}
                          </option>
                        ))}
                    </NativeSelect>
                  )
                }
              </Field>
            </div>
          )}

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
            <Field
              label="Status"
              hint={isCompleted ? 'Completed — untick it to reopen' : undefined}
            >
              {(a) =>
                isCompleted ? (
                  <Input {...a} disabled value="Completed" readOnly />
                ) : (
                  <NativeSelect {...a} {...register('status')}>
                    {EDITABLE_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {humanize(s)}
                      </option>
                    ))}
                  </NativeSelect>
                )
              }
            </Field>
            {repeat === 'none' && (
              <Field
                label="Plan for"
                hint="The day you’ll work on it"
                error={errors.planned_date?.message}
              >
                {(a) => <Input type="date" {...a} {...register('planned_date')} />}
              </Field>
            )}
            <Field label="Due date" error={errors.due_date?.message}>
              {(a) => <Input type="date" {...a} {...register('due_date')} />}
            </Field>
            <Field label="Start date" error={errors.start_date?.message}>
              {(a) => <Input type="date" {...a} {...register('start_date')} />}
            </Field>
            <Field label="Estimate (minutes)" error={errors.estimated_minutes?.message}>
              {(a) => (
                <Input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={1440}
                  {...a}
                  {...register('estimated_minutes')}
                />
              )}
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Category" error={errors.category?.message}>
              {(a) => <Input {...a} {...register('category')} />}
            </Field>
            <Field label="Tags" hint="Comma separated">
              {(a) => <Input {...a} {...register('tags')} />}
            </Field>
          </div>

          {!isSubtask && (
            <fieldset className="grid gap-3 rounded-lg border p-3">
              <legend className="px-1 text-sm font-medium">Repeat</legend>
              <Field label="Repeats">
                {(a) => (
                  <NativeSelect {...a} {...register('repeat')}>
                    <option value="none">Does not repeat</option>
                    <option value="daily">Every day</option>
                    <option value="weekly">On selected weekdays</option>
                    <option value="monthly">Monthly on a day</option>
                  </NativeSelect>
                )}
              </Field>
              {repeat === 'weekly' && (
                <div>
                  <div role="group" aria-label="Repeat on" className="flex flex-wrap gap-1.5">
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
              {repeat === 'monthly' && (
                <Field
                  label="Day of month"
                  hint="29–31 fall on the last day in shorter months"
                  error={errors.month_day?.message}
                >
                  {(a) => (
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={31}
                      {...a}
                      {...register('month_day')}
                    />
                  )}
                </Field>
              )}
              {repeat !== 'none' && (
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Starting" error={errors.repeat_start?.message}>
                    {(a) => <Input type="date" {...a} {...register('repeat_start')} />}
                  </Field>
                  <Field label="Until (optional)" error={errors.repeat_end?.message}>
                    {(a) => <Input type="date" {...a} {...register('repeat_end')} />}
                  </Field>
                </div>
              )}
            </fieldset>
          )}

          <Field label="Notes" error={errors.notes?.message}>
            {(a) => <Textarea rows={3} {...a} {...register('notes')} />}
          </Field>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="task-form" disabled={isSubmitting}>
            {isSubmitting ? 'Saving…' : task ? 'Save' : 'Create task'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
