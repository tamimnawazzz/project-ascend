import { ComingSoon } from '@/components/ComingSoon'
import { routes } from '@/app/navigation'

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
