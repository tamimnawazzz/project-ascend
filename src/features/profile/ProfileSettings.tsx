import { useEffect, useMemo } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, NativeSelect } from '@/components/form/Field'
import { InlineSpinner } from '@/components/FullPageSpinner'
import { ErrorState } from '@/components/States'
import { deviceTimezone, listTimezones, WEEKDAY_LABELS } from '@/lib/dates'
import { optionalText } from '@/lib/form'
import { useProfile, useUpdateProfile } from './api'

const schema = z.object({
  display_name: optionalText(80),
  timezone: z.string().min(1),
  week_start: z.coerce.number<string>().int().min(0).max(6),
})
type FormIn = z.input<typeof schema>
type FormOut = z.output<typeof schema>

export function ProfileSettings() {
  const profile = useProfile()
  const update = useUpdateProfile()
  const timezones = useMemo(() => listTimezones(), [])
  const device = deviceTimezone()

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    control,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<FormIn, unknown, FormOut>({ resolver: zodResolver(schema) })

  const current = useWatch({ control, name: 'timezone' }) ?? ''

  useEffect(() => {
    if (profile.data) {
      reset({
        display_name: profile.data.display_name ?? '',
        timezone: profile.data.timezone,
        week_start: String(profile.data.week_start),
      })
    }
  }, [profile.data, reset])

  if (profile.isPending) return <InlineSpinner label="Loading profile" />
  if (profile.isError)
    return <ErrorState error={profile.error} onRetry={() => void profile.refetch()} />

  const options = timezones.includes(current) || !current ? timezones : [current, ...timezones]

  const onSubmit = async (v: FormOut) => {
    await update.mutateAsync(v)
    toast.success('Profile saved')
  }

  return (
    <section aria-labelledby="profile-h" className="rounded-xl border bg-card p-5 md:p-6">
      <h2 id="profile-h" className="font-medium">
        Profile
      </h2>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-4 grid gap-4 sm:max-w-md">
        <Field label="Name" error={errors.display_name?.message}>
          {(a) => <Input autoComplete="nickname" {...a} {...register('display_name')} />}
        </Field>
        <Field
          label="Timezone"
          hint="Decides when your day starts and ends for planning and statistics."
          error={errors.timezone?.message}
        >
          {(a) => (
            <div className="flex gap-2">
              <NativeSelect {...a} {...register('timezone')}>
                {options.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz.replace(/_/g, ' ')}
                  </option>
                ))}
              </NativeSelect>
              {current !== device && (
                <Button
                  type="button"
                  variant="outline"
                  className="shrink-0"
                  onClick={() => setValue('timezone', device, { shouldDirty: true })}
                >
                  Use device
                </Button>
              )}
            </div>
          )}
        </Field>
        <Field label="Week starts on">
          {(a) => (
            <NativeSelect {...a} {...register('week_start')}>
              {WEEKDAY_LABELS.map((d, i) => (
                <option key={d} value={i}>
                  {
                    ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][
                      i
                    ]
                  }
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <div>
          <Button type="submit" disabled={!isDirty || isSubmitting}>
            {isSubmitting ? 'Saving…' : 'Save profile'}
          </Button>
        </div>
      </form>
    </section>
  )
}
