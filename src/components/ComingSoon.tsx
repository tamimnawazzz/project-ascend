import type { LucideIcon } from 'lucide-react'
import { PageHeader } from './PageHeader'

interface ComingSoonProps {
  title: string
  description: string
  icon: LucideIcon
  phase: number
  features: string[]
}

/**
 * Honest placeholder for sections not built yet. Shows no fake data and no
 * nonfunctional controls: it only states what is coming and when.
 */
export function ComingSoon({ title, description, icon: Icon, phase, features }: ComingSoonProps) {
  return (
    <>
      <PageHeader title={title} description={description} />
      <section
        aria-label={`${title} — not built yet`}
        className="rounded-xl border border-dashed bg-card/50 p-6 md:p-8"
      >
        <div className="flex items-start gap-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
            <Icon className="size-5" aria-hidden />
          </span>
          <div>
            <p className="text-sm font-medium">Coming in Phase {phase}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              This section isn’t built yet. It will include:
            </p>
            <ul className="mt-3 grid gap-1.5 text-sm text-muted-foreground sm:grid-cols-2">
              {features.map((f) => (
                <li key={f} className="flex gap-2">
                  <span aria-hidden className="mt-2 size-1 shrink-0 rounded-full bg-primary/60" />
                  {f}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </>
  )
}
