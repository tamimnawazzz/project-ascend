import { Link } from 'react-router'
import { Settings } from 'lucide-react'
import { Brand } from './Brand'
import { NotificationBell } from '@/features/notifications/NotificationBell'

export function MobileTopBar() {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-background/85 px-4 backdrop-blur md:hidden">
      <Brand />
      <div className="flex items-center">
        <NotificationBell />
        <Link
          to="/settings"
          aria-label="Settings"
          className="grid size-10 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <Settings className="size-5" aria-hidden />
        </Link>
      </div>
    </header>
  )
}
