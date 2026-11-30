import { useEffect, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Trash2 } from 'lucide-react'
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
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Field } from '@/components/form/Field'
import { optionalText, requiredTitle } from '@/lib/form'
import { utcToZonedInput, zonedTimeToUtc, type DateKey } from '@/lib/dates'
import { useCalendarContext } from '@/features/profile/api'
import { useDeleteEvent, useSaveEvent } from './api'
import type { CalendarEvent } from './domain'

const schema = z
  .object({
    title: requiredTitle(200),
    all_day: z.boolean(),
    start_date: z.string(),
    end_date: z.string(),
    starts_local: z.string(),
    ends_local: z.string(),
    location: optionalText(300),
    description: optionalText(5000),
  })
  .superRefine((v, ctx) => {
    if (v.all_day) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v.start_date))
        ctx.addIssue({ code: 'custom', path: ['start_date'], message: 'Pick a date' })
      if (v.end_date && v.end_date < v.start_date)
        ctx.addIssue({
          code: 'custom',
          path: ['end_date'],
          message: 'End must be on or after start',
        })
    } else {
      if (!v.starts_local)
        ctx.addIssue({ code: 'custom', path: ['starts_local'], message: 'Pick a start time' })
      if (v.ends_local && v.ends_local < v.starts_local)
        ctx.addIssue({ code: 'custom', path: ['ends_local'], message: 'End must be after start' })
    }
  })
type FormIn = z.input<typeof schema>
type FormOut = z.output<typeof schema>

function toForm(e: CalendarEvent | undefined, day: DateKey, tz: string): FormIn {
  if (e) {
    return {
      title: e.title,
      all_day: e.all_day,
      start_date: e.start_date ?? day,
      end_date: e.end_date ?? '',
      starts_local: e.starts_at ? utcToZonedInput(e.starts_at, tz) : `${day}T09:00`,
      ends_local: e.ends_at ? utcToZonedInput(e.ends_at, tz) : '',
      location: e.location ?? '',
      description: e.description ?? '',
    }
  }
  return {
    title: '',
    all_day: false,
    start_date: day,
    end_date: '',
    starts_local: `${day}T09:00`,
    ends_local: `${day}T10:00`,
    location: '',
    description: '',
  }
}

interface Props {
  open: boolean
  onOpenChange: (o: boolean) => void
  event?: CalendarEvent
  defaultDay: DateKey
}

/** Create/edit a personal event. Times are entered in the profile timezone. */
export function EventDialog({ open, onOpenChange, event, defaultDay }: Props) {
  const { timezone } = useCalendarContext()
  const save = useSaveEvent()
  const remove = useDeleteEvent()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<FormIn, unknown, FormOut>({
    resolver: zodResolver(schema),
    defaultValues: toForm(event, defaultDay, timezone),
  })
  useEffect(() => {
    if (open) reset(toForm(event, defaultDay, timezone))
  }, [open, event, defaultDay, timezone, reset])
  const allDay = useWatch({ control, name: 'all_day' })

  const onSubmit = async (v: FormOut) => {
    await save.mutateAsync({
      id: event?.id,
      input: v.all_day
        ? {
            title: v.title,
            all_day: true,
            start_date: v.start_date,
            end_date: v.end_date || null,
            starts_at: null,
            ends_at: null,
            location: v.location,
            description: v.description,
          }
        : {
            title: v.title,
            all_day: false,
            start_date: null,
            end_date: null,
            starts_at: zonedTimeToUtc(v.starts_local, timezone).toISOString(),
            ends_at: v.ends_local ? zonedTimeToUtc(v.ends_local, timezone).toISOString() : null,
            location: v.location,
            description: v.description,
          },
    })
    onOpenChange(false)
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{event ? 'Edit event' : 'New event'}</DialogTitle>
            <DialogDescription>
              Times are in your timezone ({timezone.replace(/_/g, ' ')}).
            </DialogDescription>
          </DialogHeader>
          <form id="event-form" onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
            <Field label="Title" error={errors.title?.message}>
              {(a) => <Input autoFocus {...a} {...register('title')} />}
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-[var(--primary)]"
                {...register('all_day')}
              />
              All day
            </label>
            {allDay ? (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Date" error={errors.start_date?.message}>
                  {(a) => <Input type="date" {...a} {...register('start_date')} />}
                </Field>
                <Field label="Until (optional)" error={errors.end_date?.message}>
                  {(a) => <Input type="date" {...a} {...register('end_date')} />}
                </Field>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Starts" error={errors.starts_local?.message}>
                  {(a) => <Input type="datetime-local" {...a} {...register('starts_local')} />}
                </Field>
                <Field label="Ends (optional)" error={errors.ends_local?.message}>
                  {(a) => <Input type="datetime-local" {...a} {...register('ends_local')} />}
                </Field>
              </div>
            )}
            <Field label="Location" error={errors.location?.message}>
              {(a) => <Input {...a} {...register('location')} />}
            </Field>
            <Field label="Notes" error={errors.description?.message}>
              {(a) => <Textarea rows={2} {...a} {...register('description')} />}
            </Field>
          </form>
          <DialogFooter className="gap-2 sm:justify-between">
            {event ? (
              <Button
                variant="ghost"
                className="text-destructive"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 aria-hidden /> Delete
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" form="event-form" disabled={isSubmitting}>
                {isSubmitting ? 'Saving…' : event ? 'Save' : 'Add event'}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this event?"
        description="This cannot be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={() => event && remove.mutate(event.id, { onSuccess: () => onOpenChange(false) })}
      />
    </>
  )
}
