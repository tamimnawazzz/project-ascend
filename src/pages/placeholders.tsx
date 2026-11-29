import { ComingSoon } from '@/components/ComingSoon'
import { routes } from '@/app/navigation'

export function GoalsPage() {
  return (
    <ComingSoon
      title="Goals"
      description="Your long-term ambitions, broken into milestones and projects."
      icon={routes.goals.icon}
      phase={1}
      features={[
        'Create and track goals',
        'Milestones',
        'Focus-time targets',
        'Progress vs time spent',
      ]}
    />
  )
}

export function TasksPage() {
  return (
    <ComingSoon
      title="Projects & Tasks"
      description="Everything you need to do, connected to what it’s for."
      icon={routes.tasks.icon}
      phase={1}
      features={[
        'Projects under goals',
        'Tasks and subtasks',
        'Recurring tasks',
        'Daily and weekly planning',
      ]}
    />
  )
}

export function FocusPage() {
  return (
    <ComingSoon
      title="Focus"
      description="Select a task, press start, do deep work."
      icon={routes.focus.icon}
      phase={2}
      features={[
        'Stopwatch and Pomodoro',
        'Survives refresh and sleep',
        'Linked to goals, projects and tasks',
        'Session history',
      ]}
    />
  )
}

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
