import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { getSupabase } from '@/lib/supabase'
import { unwrap } from '@/lib/errors'
import { addDays, type DateKey } from '@/lib/dates'
import type { CalendarEvent, FocusSessionLite } from './domain'

/**
 * Events overlapping [from, to]. Timed events are fetched with a one-day margin on each side
 * (timezone slack); buildCalendar places them on exact local days.
 */
export function useEvents(from: DateKey, to: DateKey, enabled = true) {
  return useQuery({
    queryKey: ['events', from, to],
    enabled,
    queryFn: async () => {
      const lo = `${addDays(from, -1)}T00:00:00Z`
      const hi = `${addDays(to, 2)}T00:00:00Z`
      return unwrap(
        await getSupabase()
          .from('calendar_events')
          .select(
            'id, title, description, location, all_day, starts_at, ends_at, start_date, end_date',
          )
          .or(
            `and(all_day.eq.false,starts_at.lt.${hi},starts_at.gte.${lo}),` +
              `and(all_day.eq.true,start_date.lte.${to},end_date.gte.${from}),` +
              `and(all_day.eq.true,start_date.gte.${from},start_date.lte.${to})`,
          )
          .order('starts_at', { ascending: true, nullsFirst: true })
          .limit(2000)
          .returns<CalendarEvent[]>(),
      )
    },
  })
}

export function useSessionsInRange(from: DateKey, to: DateKey, enabled = true) {
  return useQuery({
    queryKey: ['focus', 'calendar-sessions', from, to],
    enabled,
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from('focus_sessions')
          .select('id, started_at, ended_at, total_focus_seconds, task_id')
          .eq('status', 'completed')
          .gte('started_at', `${addDays(from, -1)}T00:00:00Z`)
          .lt('started_at', `${addDays(to, 2)}T00:00:00Z`)
          .order('started_at')
          .limit(2000)
          .returns<FocusSessionLite[]>(),
      ),
  })
}

export type EventInput = Omit<CalendarEvent, 'id'>

export function useSaveEvent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, input }: { id?: string; input: EventInput }) => {
      const t = getSupabase().from('calendar_events')
      return unwrap(
        id
          ? await t.update(input).eq('id', id).select('id').single()
          : await t.insert(input).select('id').single(),
      )
    },
    onSuccess: (_d, v) => {
      toast.success(v.id ? 'Event updated' : 'Event added')
      void qc.invalidateQueries({ queryKey: ['events'] })
    },
  })
}

export function useDeleteEvent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) =>
      unwrap(await getSupabase().from('calendar_events').delete().eq('id', id)),
    onSuccess: () => {
      toast.success('Event deleted')
      void qc.invalidateQueries({ queryKey: ['events'] })
    },
  })
}
