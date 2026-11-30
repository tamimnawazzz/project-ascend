import { Link } from 'react-router'
import { Bell } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useNotificationSync } from './api'

/** Bell with unread count; the sync it triggers also creates due in-app notifications. */
export function NotificationBell({ className }: { className?: string }) {
  const { data: unread = 0 } = useNotificationSync()
  return (
    <Link
      to="/notifications"
      aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
      className={cn(
        'relative grid size-10 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground',
        className,
      )}
    >
      <Bell className="size-5" aria-hidden />
      {unread > 0 && (
        <span
          aria-hidden
          className="absolute top-1 right-1 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white tabular"
        >
          {unread > 99 ? '99+' : unread}
        </span>
      )}
    </Link>
  )
}
