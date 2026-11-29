import { Outlet } from 'react-router'
import { MiniTimer } from '@/features/focus/MiniTimer'
import { DesktopSidebar } from './DesktopSidebar'
import { MobileBottomNav } from './MobileBottomNav'
import { MobileTopBar } from './MobileTopBar'

export function AppShell() {
  return (
    <div className="flex min-h-dvh">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <DesktopSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileTopBar />
        <main
          id="main"
          className="mx-auto w-full max-w-5xl min-w-0 flex-1 px-4 pt-6 pb-28 md:px-8 md:pt-10 md:pb-12"
        >
          <Outlet />
        </main>
      </div>
      <MiniTimer />
      <MobileBottomNav />
    </div>
  )
}
