import { useState } from 'react'
import { NavLink, useLocation } from 'react-router'
import { Menu } from 'lucide-react'
import { cn } from '@/lib/utils'
import { mobileMoreNav, mobileNav } from '@/app/navigation'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'

const itemClass =
  'flex min-h-14 w-full flex-col items-center justify-end gap-1 pb-2 text-[11px] text-muted-foreground'

export function MobileBottomNav() {
  const [moreOpen, setMoreOpen] = useState(false)
  const { pathname } = useLocation()
  const moreActive = mobileMoreNav.some((item) => pathname.startsWith(item.to))

  return (
    <nav
      aria-label="Mobile"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/90 pb-safe backdrop-blur md:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-6 items-end px-1">
        {mobileNav.map(({ to, label, icon: Icon }) => (
          <li key={to} className="flex justify-center">
            <NavLink
              to={to}
              end={to === '/'}
              className={({ isActive }) => cn(itemClass, isActive && 'text-primary')}
            >
              {({ isActive }) =>
                to === '/focus' ? (
                  <>
                    <span
                      className={cn(
                        '-mt-5 grid size-11 place-items-center rounded-full bg-focus text-focus-foreground shadow-md',
                        isActive && 'ring-4 ring-focus/25',
                      )}
                    >
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <span>{label}</span>
                  </>
                ) : (
                  <>
                    <Icon className="size-5" aria-hidden strokeWidth={isActive ? 2.4 : 2} />
                    <span>{label}</span>
                  </>
                )
              }
            </NavLink>
          </li>
        ))}
        <li className="flex justify-center">
          <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
            <SheetTrigger className={cn(itemClass, moreActive && 'text-primary')}>
              <Menu className="size-5" aria-hidden />
              <span>More</span>
            </SheetTrigger>
            <SheetContent side="bottom" className="rounded-t-2xl pb-safe">
              <SheetHeader>
                <SheetTitle>More</SheetTitle>
                <SheetDescription className="sr-only">Secondary sections</SheetDescription>
              </SheetHeader>
              <ul className="grid grid-cols-2 gap-2 px-4 pb-6">
                {mobileMoreNav.map(({ to, label, icon: Icon }) => (
                  <li key={to}>
                    <NavLink
                      to={to}
                      onClick={() => setMoreOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-3 rounded-xl border bg-card px-4 py-3.5 text-sm',
                          isActive && 'border-primary/40 bg-accent text-accent-foreground',
                        )
                      }
                    >
                      <Icon className="size-5" aria-hidden />
                      {label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </SheetContent>
          </Sheet>
        </li>
      </ul>
    </nav>
  )
}
