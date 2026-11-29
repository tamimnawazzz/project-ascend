import {
  BarChart3,
  CalendarDays,
  CheckSquare,
  Flame,
  Home,
  Settings,
  Shield,
  Target,
  Timer,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
}

export const routes = {
  home: { to: '/', label: 'Home', icon: Home },
  goals: { to: '/goals', label: 'Goals', icon: Target },
  tasks: { to: '/tasks', label: 'Projects & Tasks', icon: CheckSquare },
  calendar: { to: '/calendar', label: 'Calendar', icon: CalendarDays },
  focus: { to: '/focus', label: 'Focus', icon: Timer },
  analytics: { to: '/analytics', label: 'Focus Analytics', icon: BarChart3 },
  habits: { to: '/habits', label: 'Habits', icon: Flame },
  status: { to: '/status', label: 'Status', icon: Shield },
  settings: { to: '/settings', label: 'Settings', icon: Settings },
} satisfies Record<string, NavItem>

/** Desktop sidebar order (PRD §6). The timer has its own prominent button above this list. */
export const desktopNav: NavItem[] = [
  routes.home,
  routes.goals,
  routes.tasks,
  routes.calendar,
  routes.analytics,
  routes.habits,
  routes.status,
  routes.settings,
]

/** Mobile bottom bar: Home, Goals, Tasks, Focus (centre, emphasised), Status. */
export const mobileNav: NavItem[] = [
  routes.home,
  routes.goals,
  { ...routes.tasks, label: 'Tasks' },
  routes.focus,
  routes.status,
]

/** Secondary destinations reachable from the mobile "More" sheet. */
export const mobileMoreNav: NavItem[] = [
  routes.calendar,
  routes.analytics,
  routes.habits,
  routes.settings,
]
