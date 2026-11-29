import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getSupabase } from '@/lib/supabase'
import { unwrap } from '@/lib/errors'
import { todayInTimezone } from '@/lib/dates'
import type { Profile } from '@/lib/types'
import { useUser } from '@/features/auth/context'

export const profileKey = ['profile'] as const

export function useProfile() {
  const user = useUser()
  return useQuery({
    queryKey: profileKey,
    queryFn: async () =>
      unwrap(await getSupabase().from('profiles').select('*').eq('id', user.id).single<Profile>()),
  })
}

export type ProfileUpdate = Partial<
  Pick<Profile, 'display_name' | 'timezone' | 'week_start' | 'onboarding_done'>
>

export function useUpdateProfile() {
  const user = useUser()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (patch: ProfileUpdate) =>
      unwrap(
        await getSupabase()
          .from('profiles')
          .update(patch)
          .eq('id', user.id)
          .select('*')
          .single<Profile>(),
      ),
    onSuccess: (profile) => {
      qc.setQueryData(profileKey, profile)
      // "Today" may have changed with the timezone.
      void qc.invalidateQueries({ queryKey: ['occurrences'] })
    },
  })
}

/** The user's calendar context: today's date in their timezone, and their week start. */
export function useCalendarContext() {
  const { data: profile } = useProfile()
  const timezone = profile?.timezone ?? 'UTC'
  return {
    timezone,
    weekStart: profile?.week_start ?? 1,
    today: todayInTimezone(timezone),
    ready: !!profile,
  }
}
