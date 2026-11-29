import { Link } from 'react-router'
import { ArrowRight, Timer } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { routes } from '@/app/navigation'

const journey = [routes.goals, routes.tasks, routes.focus, routes.analytics, routes.status]

export function HomePage() {
  return (
    <>
      <PageHeader
        title="Welcome to Ascend"
        description="Plan your ambitions. Execute with focus. Measure your progress. Level up."
      />

      <section className="rounded-xl border bg-card p-6 shadow-xs md:p-8">
        <h2 className="text-lg font-semibold">How Ascend works</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Every focus minute is tied to what it’s for, so you can see how much real time each goal
          is getting.
        </p>
        <ol className="mt-5 flex flex-wrap items-center gap-2 text-sm">
          {journey.map(({ to, label, icon: Icon }, i) => (
            <li key={to} className="flex items-center gap-2">
              <Link
                to={to}
                className="flex items-center gap-2 rounded-full border bg-background px-3 py-1.5 hover:bg-muted"
              >
                <Icon className="size-4 text-primary" aria-hidden />
                {label}
              </Link>
              {i < journey.length - 1 && (
                <ArrowRight className="size-4 text-muted-foreground" aria-hidden />
              )}
            </li>
          ))}
        </ol>
        <div className="mt-6">
          <Button asChild className="bg-focus text-focus-foreground hover:bg-focus/90">
            <Link to="/focus">
              <Timer aria-hidden />
              Go to Focus
            </Link>
          </Button>
        </div>
      </section>

      <p className="mt-6 text-sm text-muted-foreground">
        Your dashboard (today’s plan, focus time and streak) will appear here once accounts and
        tracking are built in Phases 1–3.
      </p>
    </>
  )
}
