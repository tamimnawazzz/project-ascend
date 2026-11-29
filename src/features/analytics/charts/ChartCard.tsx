import { useId, useState } from 'react'
import { BarChart3, Table2 } from 'lucide-react'
import { cn } from '@/lib/utils'

interface ChartCardProps {
  title: string
  description?: string
  /** Chart view. */
  children: React.ReactNode
  /** Accessible table view of the same data (always available, never color-dependent). */
  table?: React.ReactNode
  actions?: React.ReactNode
  className?: string
}

/** Card wrapper with a chart ⇄ table toggle (dataviz: a table view always exists). */
export function ChartCard({
  title,
  description,
  children,
  table,
  actions,
  className,
}: ChartCardProps) {
  const [showTable, setShowTable] = useState(false)
  const id = useId()
  return (
    <section
      aria-labelledby={id}
      className={cn('min-w-0 rounded-xl border bg-card p-4 md:p-5', className)}
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={id} className="text-sm font-medium">
            {title}
          </h2>
          {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {actions}
          {table && (
            <button
              type="button"
              onClick={() => setShowTable((s) => !s)}
              className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label={showTable ? `Show ${title} as a chart` : `Show ${title} as a table`}
              aria-pressed={showTable}
            >
              {showTable ? (
                <BarChart3 className="size-4" aria-hidden />
              ) : (
                <Table2 className="size-4" aria-hidden />
              )}
            </button>
          )}
        </div>
      </div>
      {showTable && table ? <div className="max-h-80 overflow-auto">{table}</div> : children}
    </section>
  )
}

export function DataTable({
  columns,
  rows,
  caption,
}: {
  columns: string[]
  rows: (string | number)[][]
  caption: string
}) {
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr className="border-b text-left text-xs text-muted-foreground">
          {columns.map((c, i) => (
            <th key={c} scope="col" className={cn('py-1.5 font-medium', i > 0 && 'text-right')}>
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, ri) => (
          <tr key={ri} className="border-b last:border-0">
            {r.map((cell, ci) => (
              <td key={ci} className={cn('py-1.5', ci > 0 && 'text-right tabular')}>
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function ChartEmpty({
  message = 'No focus time in this period yet.',
}: {
  message?: string
}) {
  return (
    <div className="grid h-40 place-items-center rounded-lg border border-dashed text-sm text-muted-foreground">
      {message}
    </div>
  )
}
