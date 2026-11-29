import { ComingSoon } from '@/components/ComingSoon'
import { routes } from '@/app/navigation'

export function AnalyticsPage() {
  return (
    <ComingSoon
      title="Focus Analytics"
      description="Where your focus time actually goes."
      icon={routes.analytics.icon}
      phase={3}
      features={[
        'Daily, weekly and monthly charts',
        'Time per goal, project and task',
        'Period comparisons',
        'Consistency heatmap and records',
      ]}
    />
  )
}

export function StatusPage() {
  return (
    <ComingSoon
      title="Status"
      description="Your level, rank and achievements."
      icon={routes.status.icon}
      phase={4}
      features={[
        'Level and rank',
        'XP ledger',
        'Daily quests and weekly challenges',
        'Streaks and achievements',
      ]}
    />
  )
}

export function HabitsPage() {
  return (
    <ComingSoon
      title="Habits"
      description="Small things, done consistently."
      icon={routes.habits.icon}
      phase={4}
      features={[
        'Daily or selected-weekday habits',
        'Streaks',
        'Completion history',
        'Optional goal links',
      ]}
    />
  )
}

export function CalendarPage() {
  return (
    <ComingSoon
      title="Calendar"
      description="Deadlines, sessions and events in one place."
      icon={routes.calendar.icon}
      phase={5}
      features={[
        'Month, week, day and agenda views',
        'Tasks, milestones and habits',
        'Personal events',
        'Reminders',
      ]}
    />
  )
}
