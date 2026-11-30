import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { BellRing, BellOff, Send } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/form/Field'
import { InlineSpinner } from '@/components/FullPageSpinner'
import { toAppError } from '@/lib/errors'
import {
  DEFAULT_NOTIFICATION_PREFS,
  useNotificationPrefs,
  useSaveNotificationPrefs,
  useSendTestNotification,
  type NotificationPreferences,
} from './api'
import { disablePush, enablePush, getPushState, type PushState } from './push'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const hhmm = (t: string | null | undefined) => (t ? t.slice(0, 5) : '')

type Form = Omit<NotificationPreferences, 'weekly_review_day' | 'quiet_start' | 'quiet_end'> & {
  weekly_review_day: string
  quiet: boolean
  quiet_start: string
  quiet_end: string
}

const toForm = (p: NotificationPreferences): Form => ({
  ...p,
  deadline_time: hhmm(p.deadline_time),
  daily_planning_time: hhmm(p.daily_planning_time),
  daily_review_time: hhmm(p.daily_review_time),
  weekly_review_time: hhmm(p.weekly_review_time),
  weekly_review_day: String(p.weekly_review_day),
  quiet: p.quiet_start !== null,
  quiet_start: hhmm(p.quiet_start) || '22:00',
  quiet_end: hhmm(p.quiet_end) || '07:00',
})

function Toggle({
  label,
  hint,
  ...props
}: { label: string; hint?: string } & React.ComponentProps<'input'>) {
  return (
    <label className="flex items-start gap-3 text-sm">
      <input type="checkbox" className="mt-0.5 size-4 accent-[var(--primary)]" {...props} />
      <span>
        {label}
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
    </label>
  )
}

export function NotificationSettings() {
  const prefs = useNotificationPrefs()
  const save = useSaveNotificationPrefs()
  const test = useSendTestNotification()
  const [push, setPush] = useState<PushState | null>(null)
  const [busy, setBusy] = useState(false)
  const { register, handleSubmit, reset, watch, formState } = useForm<Form>({
    defaultValues: toForm(DEFAULT_NOTIFICATION_PREFS),
  })

  useEffect(() => {
    if (prefs.data) reset(toForm(prefs.data))
  }, [prefs.data, reset])
  useEffect(() => {
    getPushState()
      .then(setPush)
      .catch((err: unknown) => {
        console.error('[push] state', err)
        setPush({ kind: 'unsupported', reason: toAppError(err).message })
      })
  }, [])

  if (prefs.isPending) return <InlineSpinner label="Loading notification settings" />

  const onSubmit = async (f: Form) => {
    const { quiet, ...rest } = f
    await save.mutateAsync({
      ...rest,
      weekly_review_day: Number(f.weekly_review_day),
      quiet_start: quiet ? f.quiet_start : null,
      quiet_end: quiet ? f.quiet_end : null,
    })
    toast.success('Notification settings saved')
  }

  const togglePush = async () => {
    setBusy(true)
    try {
      setPush(push?.kind === 'on' ? await disablePush() : await enablePush())
    } catch (err) {
      console.error('[push] toggle failed', err)
      toast.error(toAppError(err).message)
    } finally {
      setBusy(false)
    }
  }

  // eslint-disable-next-line react-hooks/incompatible-library -- watch() re-renders this small form
  const quiet = watch('quiet')

  return (
    <section aria-labelledby="notif-h" className="rounded-xl border bg-card p-5 md:p-6">
      <h2 id="notif-h" className="font-medium">
        Notifications
      </h2>

      {/* This device */}
      <div className="mt-4 rounded-lg border p-3">
        <p className="text-sm font-medium">Push on this device</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {push === null
            ? 'Checking…'
            : push.kind === 'unsupported'
              ? push.reason
              : push.kind === 'denied'
                ? 'Notifications are blocked for this site. Allow them in your browser’s site settings.'
                : push.kind === 'on'
                  ? 'On — reminders can reach this device even when Ascend is closed.'
                  : 'Off — you’ll still see reminders inside the app.'}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {(push?.kind === 'on' || push?.kind === 'off') && (
            <Button
              size="sm"
              variant={push.kind === 'on' ? 'outline' : 'default'}
              onClick={() => void togglePush()}
              disabled={busy}
            >
              {push.kind === 'on' ? <BellOff aria-hidden /> : <BellRing aria-hidden />}
              {push.kind === 'on' ? 'Turn off on this device' : 'Turn on for this device'}
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={test.isPending}
            onClick={() =>
              test.mutate(undefined, {
                onSuccess: (r) =>
                  toast.success(
                    r.push_queued
                      ? 'Test sent — it appears in the app now, and as a push within a minute.'
                      : 'Test sent — check your notifications.',
                  ),
              })
            }
          >
            <Send aria-hidden /> Send a test
          </Button>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="mt-4 grid gap-4 sm:max-w-lg">
        <fieldset className="grid gap-3">
          <legend className="mb-1 text-sm font-medium">Reminders</legend>
          <Toggle label="Tasks due today" {...register('task_deadlines')} />
          <Toggle label="Goal deadlines" {...register('goal_deadlines')} />
          <label className="flex items-center gap-3 text-sm">
            <span className="w-40 text-muted-foreground">Deadline reminders at</span>
            <Input type="time" className="w-32" {...register('deadline_time')} />
          </label>
          <Toggle
            label="Habit reminders"
            hint="For habits with a reminder time, if not done yet."
            {...register('habit_reminders')}
          />
        </fieldset>

        <fieldset className="grid gap-3">
          <legend className="mb-1 text-sm font-medium">Planning and review</legend>
          <div className="flex flex-wrap items-center gap-3">
            <Toggle label="Plan my day at" {...register('daily_planning')} />
            <Input
              type="time"
              className="w-32"
              aria-label="Daily planning time"
              {...register('daily_planning_time')}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Toggle label="Review my day at" {...register('daily_review')} />
            <Input
              type="time"
              className="w-32"
              aria-label="Daily review time"
              {...register('daily_review_time')}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Toggle label="Weekly review on" {...register('weekly_review')} />
            <NativeSelect
              className="w-36"
              aria-label="Weekly review day"
              {...register('weekly_review_day')}
            >
              {DAYS.map((d, i) => (
                <option key={d} value={i}>
                  {d}
                </option>
              ))}
            </NativeSelect>
            <Input
              type="time"
              className="w-32"
              aria-label="Weekly review time"
              {...register('weekly_review_time')}
            />
          </div>
        </fieldset>

        <fieldset className="grid gap-3">
          <legend className="mb-1 text-sm font-medium">Delivery</legend>
          <Toggle
            label="Send push notifications"
            hint="Turn off to receive reminders only inside the app."
            {...register('push_enabled')}
          />
          <Toggle
            label="Quiet hours"
            hint="No push in this window; reminders still appear in the app."
            {...register('quiet')}
          />
          {quiet && (
            <div className="flex items-center gap-2 text-sm">
              <Input
                type="time"
                className="w-32"
                aria-label="Quiet hours start"
                {...register('quiet_start')}
              />
              <span className="text-muted-foreground">to</span>
              <Input
                type="time"
                className="w-32"
                aria-label="Quiet hours end"
                {...register('quiet_end')}
              />
            </div>
          )}
        </fieldset>

        <div>
          <Button type="submit" disabled={!formState.isDirty || formState.isSubmitting}>
            {formState.isSubmitting ? 'Saving…' : 'Save notification settings'}
          </Button>
        </div>
      </form>
    </section>
  )
}
