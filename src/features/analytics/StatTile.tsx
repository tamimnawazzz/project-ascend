import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { percentChange } from './periods'

interface StatTileProps {
  label: string
  value: string
  hint?: string
  /** Raw current/previous numbers for the comparison chip. */
  compare?: { current: number; previous: number; previousLabel: string }
}

/** Hero number with an optional change vs the previous period (icon + text, never colour alone). */
export function StatTile({ label, value, hint, compare }: StatTileProps) {
  const pct = compare ? percentChange(compare.current, compare.previous) : null
  const Icon = pct === null || pct === 0 ? Minus : pct > 0 ? ArrowUpRight : ArrowDownRight
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight tabular">{value}</p>
      {compare ? (
        <p
          className={cn(
            'mt-1 inline-flex items-center gap-1 text-xs',
            pct !== null && pct > 0 && 'text-success',
            pct !== null && pct < 0 && 'text-muted-foreground',
          )}
        >
          <Icon className="size-3.5" aria-hidden />
          {pct === null ? 'New vs ' : `${pct > 0 ? '+' : ''}${pct}% vs `}
          {compare.previousLabel}
        </p>
      ) : (
        hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      )}
    </div>
  )
}
