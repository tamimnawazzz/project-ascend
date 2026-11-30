import { NavLink } from 'react-router'
import { Timer } from 'lucide-react'
import { cn } from '@/lib/utils'
import { desktopNav } from '@/app/navigation'
import { Brand } from './Brand'
import { NotificationBell } from '@/features/notifications/NotificationBell'

export function DesktopSidebar() {
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar px-3 py-5 text-sidebar-foreground md:flex">
      <div className="flex items-center justify-between pl-2">
        <Brand />
        <NotificationBell className="size-9" />
      </div>

      <NavLink
        to="/focus"
        className={({ isActive }) =>
          cn(
            'mt-6 flex items-center justify-center gap-2 rounded-lg bg-focus px-3 py-2.5 text-sm font-medium text-focus-foreground shadow-sm transition hover:brightness-105',
            isActive && 'ring-2 ring-focus/40 ring-offset-2 ring-offset-sidebar',
          )
        }
      >
        <Timer className="size-4" aria-hidden />
        Start focus
      </NavLink>

      <nav aria-label="Main" className="mt-6 flex flex-1 flex-col gap-0.5">
        {desktopNav.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-md px-2.5 py-2 text-sm text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-foreground',
                isActive && 'bg-sidebar-accent font-medium text-sidebar-accent-foreground',
              )
            }
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </NavLink>
        ))}
      </nav>
    </aside>
  )
}
