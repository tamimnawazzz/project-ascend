import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, NativeSelect } from '@/components/form/Field'
import { InlineSpinner } from '@/components/FullPageSpinner'
import { optionalInt } from '@/lib/form'
import { useFocusPrefs, useSaveFocusPrefs } from './api'

const int = (min: number, max: number) =>
  z.coerce
    .number<string>()
    .int({ message: 'Whole minutes' })
    .min(min, { message: `At least ${min}` })
    .max(max, { message: `At most ${max}` })

const schema = z.object({
  default_mode: z.enum(['stopwatch', 'pomodoro']),
  focus_minutes: int(1, 240),
  short_break_minutes: int(1, 60),
  long_break_minutes: int(1, 120),
  long_break_every: int(1, 12),
  daily_target_minutes: optionalInt(1, 1440),
  abandoned_threshold_minutes: int(30, 1440),
})
type FormIn = z.input<typeof schema>
type FormOut = z.output<typeof schema>

export function FocusSettings() {
  const prefs = useFocusPrefs()
  const save = useSaveFocusPrefs()
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<FormIn, unknown, FormOut>({ resolver: zodResolver(schema) })

  useEffect(() => {
    const p = prefs.data
    if (!p) return
    reset({
      default_mode: p.default_mode,
      focus_minutes: String(p.focus_minutes),
      short_break_minutes: String(p.short_break_minutes),
      long_break_minutes: String(p.long_break_minutes),
      long_break_every: String(p.long_break_every),
      daily_target_minutes: p.daily_target_minutes == null ? '' : String(p.daily_target_minutes),
      abandoned_threshold_minutes: String(p.abandoned_threshold_minutes),
    })
  }, [prefs.data, reset])

  if (prefs.isPending) return <InlineSpinner label="Loading focus settings" />

  const onSubmit = async (v: FormOut) => {
    await save.mutateAsync(v)
    toast.success('Focus settings saved')
  }

  const num = (name: keyof FormIn, label: string, hint?: string) => (
    <Field label={label} hint={hint} error={errors[name]?.message}>
      {(a) => <Input type="number" inputMode="numeric" {...a} {...register(name)} />}
    </Field>
  )

  return (
    <section aria-labelledby="focus-settings-h" className="rounded-xl border bg-card p-5 md:p-6">
      <h2 id="focus-settings-h" className="font-medium">
        Focus timer
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Changes apply to the next session you start.
      </p>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-4 grid gap-4 sm:max-w-md">
        <Field label="Default mode">
          {(a) => (
            <NativeSelect {...a} {...register('default_mode')}>
              <option value="stopwatch">Stopwatch</option>
              <option value="pomodoro">Pomodoro</option>
            </NativeSelect>
          )}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          {num('focus_minutes', 'Focus interval (min)')}
          {num('long_break_every', 'Long break after', 'focus intervals')}
          {num('short_break_minutes', 'Short break (min)')}
          {num('long_break_minutes', 'Long break (min)')}
        </div>
        {num('daily_target_minutes', 'Daily focus target (min)', 'Optional — e.g. 240 for 4 hours')}
        {num(
          'abandoned_threshold_minutes',
          'Ask me to confirm after (min)',
          'If the timer runs this long without a pause, you’ll be asked when you really stopped.',
        )}
        <div>
          <Button type="submit" disabled={!isDirty || isSubmitting}>
            {isSubmitting ? 'Saving…' : 'Save focus settings'}
          </Button>
        </div>
      </form>
    </section>
  )
}
