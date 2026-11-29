import { addDays, dayOfWeek, formatDateKey, startOfWeek, type DateKey } from '@/lib/dates'
import { formatDuration } from '@/features/focus/domain'
import { heatLevel } from '../shape'

const LEVEL_VAR = ['--viz-seq-0', '--viz-seq-1', '--viz-seq-2', '--viz-seq-3', '--viz-seq-4']

interface HeatmapProps {
  /** day -> seconds, covering [from, to] */
  values: Map<DateKey, number>
  from: DateKey
  to: DateKey
  weekStart: number
}

/** Calendar heatmap: one column per week, one row per weekday (sequential single hue). */
export function Heatmap({ values, from, to, weekStart }: HeatmapProps) {
  const max = Math.max(0, ...values.values())
  const first = startOfWeek(from, weekStart)
  const weeks: DateKey[][] = []
  for (let w = first; w <= to; w = addDays(w, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(w, i)))
  }
  const rowLabel = (i: number) =>
    ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][(weekStart + i) % 7]

  return (
    <div>
      <div className="overflow-x-auto pb-1">
        <div
          className="flex gap-[3px]"
          role="img"
          aria-label="Daily focus heatmap for the last year"
        >
          <div className="mr-1 grid grid-rows-7 gap-[3px] text-[10px] text-muted-foreground">
            {Array.from({ length: 7 }, (_, i) => (
              <span key={i} className="h-3 leading-3">
                {i % 2 === 1 ? rowLabel(i) : ''}
              </span>
            ))}
          </div>
          {weeks.map((days) => (
            <div key={days[0]} className="grid grid-rows-7 gap-[3px]">
              {days.map((d) => {
                if (d < from || d > to) return <span key={d} className="size-3" />
                const s = values.get(d) ?? 0
                const level = heatLevel(s, max)
                return (
                  <span
                    key={d}
                    className="size-3 rounded-[3px]"
                    style={{ background: `var(${LEVEL_VAR[level]})` }}
                    title={`${formatDateKey(d, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}: ${formatDuration(s)}`}
                    data-day={d}
                    data-weekday={dayOfWeek(d)}
                  />
                )
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex items-center justify-end gap-1 text-[11px] text-muted-foreground">
        Less
        {LEVEL_VAR.map((v) => (
          <span
            key={v}
            aria-hidden
            className="size-3 rounded-[3px]"
            style={{ background: `var(${v})` }}
          />
        ))}
        More
      </div>
    </div>
  )
}
