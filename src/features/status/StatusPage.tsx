import '@fontsource-variable/unbounded'
import { useId } from 'react'
import {
  Brain,
  CalendarCheck,
  CalendarRange,
  Check,
  Crown,
  Flag,
  Flame,
  Footprints,
  Gem,
  ListChecks,
  Lock,
  Mountain,
  Rocket,
  Shield,
  Sprout,
  Timer,
  Trees,
  TrendingUp,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { ErrorState } from '@/components/States'
import { InlineSpinner } from '@/components/FullPageSpinner'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'
import { formatDateKey } from '@/lib/dates'
import { useRecords } from '@/features/analytics/api'
import { formatDuration } from '@/features/focus/domain'
import { useStatus, type AchievementStatus, type ChallengeStatus } from './api'
import { StatusHero } from './StatusHero'

const ICONS: Record<string, LucideIcon> = {
  footprints: Footprints,
  flame: Flame,
  zap: Zap,
  brain: Brain,
  shield: Shield,
  crown: Crown,
  timer: Timer,
  'calendar-check': CalendarCheck,
  'calendar-range': CalendarRange,
  gem: Gem,
  check: Check,
  'list-checks': ListChecks,
  rocket: Rocket,
  flag: Flag,
  sprout: Sprout,
  trees: Trees,
  'trending-up': TrendingUp,
  mountain: Mountain,
}

const XP_LABELS: Record<string, string> = {
  focus_minute: 'Focus session',
  focus_correction: 'Session corrected',
  task_completed: 'Task completed',
  habit_completed: 'Habit check-in',
  milestone_completed: 'Milestone reached',
  daily_challenge: 'Daily quest',
  weekly_challenge: 'Weekly challenge',
}

function challengeProgressText(c: ChallengeStatus): string {
  if (c.code.includes('focus_') && !c.code.includes('days')) {
    return `${formatDuration(c.progress * 60)} of ${formatDuration(c.target * 60)}`
  }
  if (c.code === 'daily_habits_all') {
    return c.target === 0 ? 'No habits scheduled today' : `${c.progress} of ${c.target} habits`
  }
  return `${Math.min(c.progress, c.target)} of ${c.target}`
}

function Challenges({ title, items }: { title: string; items: ChallengeStatus[] }) {
  const headingId = useId()
  const done = items.filter((c) => c.completed_at).length
  return (
    <section aria-labelledby={headingId} className="rounded-xl border bg-card p-4 md:p-5">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 id={headingId} className="font-medium">
          {title}
        </h2>
        <span className="text-xs text-muted-foreground tabular">
          {done} of {items.length} done
        </span>
      </div>
      <ul className="grid gap-4">
        {items.map((c) => {
          const complete = !!c.completed_at
          const pct = c.target > 0 ? Math.min(100, (c.progress / c.target) * 100) : 0
          return (
            <li key={c.code}>
              <div className="flex items-start gap-3">
                <span
                  aria-hidden
                  className={cn(
                    'mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border',
                    complete
                      ? 'border-success bg-success text-white'
                      : 'border-border text-transparent',
                  )}
                >
                  <Check className="size-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className={cn('text-sm font-medium', complete && 'text-muted-foreground')}>
                      {c.title}
                    </p>
                    <span className="shrink-0 text-xs font-medium text-(--rpg-gold-ink) tabular">
                      +{c.xp} XP
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">{c.description}</p>
                  <div className="mt-2 flex items-center gap-2">
                    <Progress
                      value={complete ? 100 : pct}
                      className="h-1.5"
                      aria-label={`${c.title} progress`}
                    />
                    <span className="shrink-0 text-[11px] text-muted-foreground tabular">
                      {complete ? 'Done' : challengeProgressText(c)}
                    </span>
                  </div>
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Achievement({ a }: { a: AchievementStatus }) {
  const Icon = ICONS[a.icon] ?? Shield
  const unlocked = !!a.unlocked_at
  return (
    <li
      className={cn(
        'flex items-center gap-3 rounded-xl border p-3',
        unlocked ? 'border-(--rpg-gold-line) bg-(--rpg-gold-soft)' : 'border-dashed bg-transparent',
      )}
    >
      <span
        className={cn(
          'grid size-10 shrink-0 place-items-center rounded-lg',
          unlocked ? 'bg-(--rpg-gold) text-(--rpg-gold-on)' : 'bg-muted text-muted-foreground',
        )}
        aria-hidden
      >
        {unlocked ? <Icon className="size-5" /> : <Lock className="size-4" />}
      </span>
      <div className="min-w-0">
        <p className={cn('text-sm font-medium', !unlocked && 'text-muted-foreground')}>{a.title}</p>
        <p className="text-xs text-muted-foreground">
          {unlocked
            ? `Unlocked ${new Date(a.unlocked_at!).toLocaleDateString(undefined, { dateStyle: 'medium' })}`
            : a.description}
        </p>
      </div>
      <span className="sr-only">{unlocked ? 'Unlocked' : 'Locked'}</span>
    </li>
  )
}

export function StatusPage() {
  const status = useStatus()
  const records = useRecords()

  if (status.isPending) return <InlineSpinner label="Loading your status" />
  if (status.isError)
    return <ErrorState error={status.error} onRetry={() => void status.refetch()} />
  const s = status.data
  const daily = s.challenges.filter((c) => c.period === 'daily')
  const weekly = s.challenges.filter((c) => c.period === 'weekly')
  const unlocked = s.achievements.filter((a) => a.unlocked_at)
  const locked = s.achievements.filter((a) => !a.unlocked_at)

  return (
    <div className="grid gap-5">
      <StatusHero s={s} streak={records.data?.current_streak ?? 0} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Challenges title="Today’s quests" items={daily} />
        <Challenges title={`This week · from ${formatDateKey(s.week_start)}`} items={weekly} />
      </div>

      <section aria-labelledby="ach-h">
        <h2 id="ach-h" className="mb-3 font-medium">
          Achievements
        </h2>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {[...unlocked, ...locked].map((a) => (
            <Achievement key={a.code} a={a} />
          ))}
        </ul>
      </section>

      <section aria-labelledby="xp-h" className="rounded-xl border bg-card p-4 md:p-5">
        <h2 id="xp-h" className="mb-2 font-medium">
          Recent XP
        </h2>
        {s.recent_xp.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Finish a focus session, a task or a habit to earn your first XP.
          </p>
        ) : (
          <ul className="divide-y">
            {s.recent_xp.map((x, i) => (
              <li key={i} className="flex items-center justify-between py-2 text-sm">
                <span>{XP_LABELS[x.event_type] ?? x.event_type}</span>
                <span className="flex items-baseline gap-3">
                  <span className="text-xs text-muted-foreground">
                    {new Date(x.created_at).toLocaleString(undefined, {
                      day: 'numeric',
                      month: 'short',
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </span>
                  <span
                    className={cn(
                      'w-16 text-right font-medium tabular',
                      x.amount < 0 ? 'text-muted-foreground' : 'text-(--rpg-gold-ink)',
                    )}
                  >
                    {x.amount > 0 ? '+' : ''}
                    {x.amount} XP
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
