import { describe, expect, it } from 'vitest'
import {
  clockOffsetMs,
  closedFocusMs,
  formatClock,
  formatDuration,
  timerView,
  type FocusSegment,
  type FocusSession,
} from './domain'

const T0 = Date.parse('2026-11-30T10:00:00Z')
const at = (minutes: number) => new Date(T0 + minutes * 60_000).toISOString()
const min = (m: number) => m * 60_000

function session(over: Partial<FocusSession> = {}): FocusSession {
  return {
    id: 's',
    user_id: 'u',
    mode: 'stopwatch',
    status: 'running',
    task_id: null,
    project_id: null,
    goal_id: null,
    config: {},
    interval_index: 0,
    interval_focus_base: 0,
    break_kind: null,
    break_started_at: null,
    started_at: at(0),
    ended_at: null,
    total_focus_seconds: 0,
    note: null,
    created_at: at(0),
    updated_at: at(0),
    ...over,
  }
}

const seg = (start: number, end: number | null): FocusSegment => ({
  id: `${start}`,
  started_at: at(start),
  ended_at: end === null ? null : at(end),
})

const pomo = {
  focus_minutes: 25,
  short_break_minutes: 5,
  long_break_minutes: 15,
  long_break_every: 4,
}

describe('clockOffsetMs', () => {
  it('uses the midpoint of the round trip', () => {
    // Device clock is 2 s behind the server; request took 200 ms.
    const sent = T0
    const received = T0 + 200
    const server = new Date(T0 + 100 + 2000).toISOString()
    expect(clockOffsetMs(server, sent, received)).toBe(2000)
  })
})

describe('stopwatch', () => {
  it('counts closed segments plus the open one, never paused time', () => {
    const segments = [seg(0, 10), seg(20, null)] // 10 min, pause 10 min, running since 20
    const view = timerView(session(), segments, T0 + min(25))
    expect(view.phase).toBe('focus')
    expect(view.focusMs).toBe(min(15))
    expect(view.displayMs).toBe(min(15))
    expect(view.countdown).toBe(false)
  })

  it('is stable when paused, however much time passes', () => {
    const segments = [seg(0, 10)]
    const s = session({ status: 'paused' })
    expect(timerView(s, segments, T0 + min(11)).focusMs).toBe(min(10))
    expect(timerView(s, segments, T0 + min(600)).focusMs).toBe(min(10))
  })

  it('recovers the same elapsed time after a reload (pure function of timestamps)', () => {
    const segments = [seg(0, null)]
    const a = timerView(session(), segments, T0 + min(7))
    const b = timerView(session(), structuredClone(segments), T0 + min(7))
    expect(a).toEqual(b)
  })

  it('flags an abandoned open segment past the threshold', () => {
    const segments = [seg(0, null)]
    expect(timerView(session(), segments, T0 + min(239), 240).abandoned).toBe(false)
    expect(timerView(session(), segments, T0 + min(241), 240).abandoned).toBe(true)
  })

  it('crossing midnight does not matter to elapsed time', () => {
    const start = Date.parse('2026-11-30T23:50:00Z')
    const segments: FocusSegment[] = [
      { id: 'x', started_at: new Date(start).toISOString(), ended_at: null },
    ]
    expect(timerView(session(), segments, start + min(20)).focusMs).toBe(min(20))
  })
})

describe('pomodoro', () => {
  it('counts down the interval', () => {
    const view = timerView(
      session({ mode: 'pomodoro', config: pomo }),
      [seg(0, null)],
      T0 + min(10),
    )
    expect(view.countdown).toBe(true)
    expect(view.displayMs).toBe(min(15))
    expect(view.progress).toBeCloseTo(0.4)
    expect(view.intervalComplete).toBe(false)
  })

  it('caps focus at the interval end if the device slept past it', () => {
    const view = timerView(
      session({ mode: 'pomodoro', config: pomo }),
      [seg(0, null)],
      T0 + min(70),
    )
    expect(view.focusMs).toBe(min(25))
    expect(view.displayMs).toBe(0)
    expect(view.intervalComplete).toBe(true)
  })

  it('accounts for pauses inside an interval', () => {
    const segments = [seg(0, 10), seg(30, null)] // 10 min, 20 min pause, then running
    const view = timerView(session({ mode: 'pomodoro', config: pomo }), segments, T0 + min(35))
    expect(view.focusMs).toBe(min(15))
    expect(view.displayMs).toBe(min(10))
  })

  it('second interval counts from its own base', () => {
    const segments = [seg(0, 25), seg(30, null)]
    const s = session({
      mode: 'pomodoro',
      config: pomo,
      interval_index: 1,
      interval_focus_base: 1500,
    })
    const view = timerView(s, segments, T0 + min(40))
    expect(view.focusMs).toBe(min(35))
    expect(view.displayMs).toBe(min(15))
    expect(view.intervalsDone).toBe(1)
  })

  it('shows the break countdown and never counts break time as focus', () => {
    const s = session({
      mode: 'pomodoro',
      config: pomo,
      status: 'break',
      break_kind: 'short',
      break_started_at: at(25),
      interval_index: 1,
    })
    const view = timerView(s, [seg(0, 25)], T0 + min(27))
    expect(view.phase).toBe('break')
    expect(view.focusMs).toBe(min(25))
    expect(view.displayMs).toBe(min(3))
    expect(view.breakComplete).toBe(false)
    expect(timerView(s, [seg(0, 25)], T0 + min(31)).breakComplete).toBe(true)
  })

  it('long breaks use the long length', () => {
    const s = session({
      mode: 'pomodoro',
      config: pomo,
      status: 'break',
      break_kind: 'long',
      break_started_at: at(0),
    })
    expect(timerView(s, [], T0).displayMs).toBe(min(15))
  })
})

describe('idle states', () => {
  it('no session, completed and discarded are idle', () => {
    expect(timerView(null, [], T0).phase).toBe('idle')
    expect(timerView(session({ status: 'completed' }), [seg(0, 5)], T0).phase).toBe('idle')
    expect(timerView(session({ status: 'discarded' }), [], T0).phase).toBe('idle')
  })
})

describe('formatting', () => {
  it('formats the clock', () => {
    expect(formatClock(0)).toBe('00:00')
    expect(formatClock(65_400)).toBe('01:05')
    expect(formatClock(min(65) + 7000)).toBe('1:05:07')
    expect(formatClock(-5)).toBe('00:00')
  })
  it('formats durations', () => {
    expect(formatDuration(0)).toBe('0m')
    expect(formatDuration(45)).toBe('45s')
    expect(formatDuration(1500)).toBe('25m')
    expect(formatDuration(3900)).toBe('1h 5m')
    expect(formatDuration(7200)).toBe('2h')
  })
  it('sums closed segments', () => {
    expect(closedFocusMs([seg(0, 10), seg(20, 25), seg(30, null)])).toBe(min(15))
  })
})
