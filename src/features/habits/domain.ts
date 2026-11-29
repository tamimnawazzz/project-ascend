/**
 * Habit schedule and streak logic — pure, unit tested.
 * Streaks count SCHEDULED days only: a Mon/Wed/Fri habit done every Mon/Wed/Fri has an
 * unbroken streak. Today not yet done never breaks a streak (the day isn't over).
 */
import { addDays, dayOfWeek, type DateKey } from '@/lib/dates'

export interface HabitLike {
  schedule: 'daily' | 'weekdays'
  weekdays: number[]
  /** local date the habit was created (scheduled days before it don't count) */
  createdDay: DateKey
}

export function isScheduled(h: HabitLike, day: DateKey): boolean {
  return h.schedule === 'daily' || h.weekdays.includes(dayOfWeek(day))
}

export interface HabitStats {
  current: number
  longest: number
  /** completed / scheduled over the last `windowDays` (today counted only once done) */
  rate: number | null
  doneToday: boolean
  scheduledToday: boolean
}

export function habitStats(
  h: HabitLike,
  done: Set<DateKey>,
  today: DateKey,
  windowDays = 30,
): HabitStats {
  const scheduledToday = isScheduled(h, today)
  const doneToday = done.has(today)

  // Current streak: walk back over scheduled days.
  let current = 0
  let day = today
  if (scheduledToday && !doneToday) day = addDays(day, -1) // today still open
  for (let i = 0; i < 3660 && day >= h.createdDay; i++, day = addDays(day, -1)) {
    if (!isScheduled(h, day)) continue
    if (done.has(day)) current += 1
    else break
  }

  // Longest streak over the whole history.
  let longest = 0
  let run = 0
  const first = [...done].sort()[0]
  const start = first && first < h.createdDay ? first : h.createdDay
  for (let d = start, i = 0; d <= today && i < 3660; d = addDays(d, 1), i++) {
    if (!isScheduled(h, d)) continue
    if (done.has(d)) {
      run += 1
      longest = Math.max(longest, run)
    } else if (d !== today) {
      run = 0
    }
  }

  // Completion rate over the window.
  let scheduled = 0
  let completed = 0
  for (let i = 0; i < windowDays; i++) {
    const d = addDays(today, -i)
    if (d < h.createdDay) break
    if (!isScheduled(h, d)) continue
    if (d === today && !doneToday) continue
    scheduled += 1
    if (done.has(d)) completed += 1
  }

  return {
    current,
    longest,
    rate: scheduled === 0 ? null : completed / scheduled,
    doneToday,
    scheduledToday,
  }
}

export type DayCell = { day: DateKey; scheduled: boolean; done: boolean; future: boolean }

/** The last `n` days ending today, oldest first. */
export function recentDays(h: HabitLike, done: Set<DateKey>, today: DateKey, n = 7): DayCell[] {
  return Array.from({ length: n }, (_, i) => {
    const day = addDays(today, i - (n - 1))
    return {
      day,
      scheduled: isScheduled(h, day) && day >= h.createdDay,
      done: done.has(day),
      future: day > today,
    }
  })
}
