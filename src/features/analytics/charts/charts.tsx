/**
 * Chart components (Recharts). Rules from the dataviz skill:
 *  - one y-axis only; thin marks; 4px rounded bar ends at the data end; recessive grid
 *  - a legend whenever there are ≥ 2 series; single series is named by the card title
 *  - hover tooltip on every mark; text in text colours, never the series colour
 *  - colours from validated tokens (--viz-*), assigned by entity in fixed order
 */
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatDuration } from '@/features/focus/domain'
import { durationTick, niceDurationTicks } from '../shape'

const axisProps = {
  tick: { fontSize: 11, fill: 'var(--muted-foreground)' },
  tickLine: false,
  axisLine: false,
} as const

interface SeriesTooltipProps {
  active?: boolean
  payload?: readonly { dataKey?: unknown; value?: unknown; color?: string }[]
  label?: string
  labels: Record<string, string>
}

function SeriesTooltip({ active, payload, label, labels }: SeriesTooltipProps) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-medium text-popover-foreground">{label}</p>
      {payload.map((p) => (
        <p key={String(p.dataKey)} className="flex items-center gap-2 text-popover-foreground">
          <span aria-hidden className="size-2 rounded-full" style={{ background: p.color }} />
          <span className="text-muted-foreground">
            {labels[String(p.dataKey)] ?? String(p.dataKey)}
          </span>
          <span className="ml-auto font-medium tabular">
            {formatDuration(Number(p.value ?? 0))}
          </span>
        </p>
      ))}
    </div>
  )
}

export interface BarDatum {
  label: string
  /** Long label for the tooltip (e.g. full date). */
  title?: string
  value: number
  previous?: number
}

export function Legend({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) {
  return (
    <ul
      className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"
      aria-label="Legend"
    >
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span aria-hidden className="h-2 w-3 rounded-sm" style={{ background: i.color }} />
          {i.label}
        </li>
      ))}
    </ul>
  )
}

/** Vertical bars; optional previous-period series shown side by side (no stacking). */
export function FocusBars({
  data,
  currentLabel,
  previousLabel,
  height = 220,
}: {
  data: BarDatum[]
  currentLabel: string
  previousLabel?: string
  height?: number
}) {
  const compare = !!previousLabel && data.some((d) => d.previous !== undefined)
  const rows = data.map((d) => ({ ...d, name: d.title ?? d.label }))
  const ticks = niceDurationTicks(
    Math.max(0, ...data.map((d) => Math.max(d.value, d.previous ?? 0))),
  )
  return (
    <>
      {compare && (
        <Legend
          items={[
            { label: currentLabel, color: 'var(--viz-1)' },
            { label: previousLabel!, color: 'var(--viz-seq-1)' },
          ]}
        />
      )}
      <div style={{ height }} role="img" aria-label={`${currentLabel} bar chart`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={rows}
            margin={{ top: 4, right: 4, bottom: 0, left: -12 }}
            barGap={2}
            barCategoryGap="22%"
          >
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" minTickGap={8} />
            <YAxis
              {...axisProps}
              ticks={ticks}
              domain={[0, ticks[ticks.length - 1] ?? 0]}
              tickFormatter={durationTick}
              width={44}
              allowDecimals={false}
            />
            <Tooltip
              cursor={{ fill: 'var(--muted)', opacity: 0.6 }}
              labelFormatter={(_, p) =>
                (p?.[0]?.payload as { name?: string } | undefined)?.name ?? ''
              }
              content={(props) => (
                <SeriesTooltip
                  active={props.active}
                  payload={props.payload}
                  label={(props.payload?.[0]?.payload as { name?: string } | undefined)?.name}
                  labels={{ value: currentLabel, previous: previousLabel ?? 'Previous' }}
                />
              )}
            />
            <Bar
              dataKey="value"
              fill="var(--viz-1)"
              radius={[4, 4, 0, 0]}
              maxBarSize={28}
              isAnimationActive={false}
            />
            {compare && (
              <Bar
                dataKey="previous"
                fill="var(--viz-seq-1)"
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
                isAnimationActive={false}
              />
            )}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </>
  )
}

/** Single-series trend line with markers and a crosshair tooltip. */
export function TrendLine({
  data,
  label,
  height = 200,
}: {
  data: BarDatum[]
  label: string
  height?: number
}) {
  const rows = data.map((d) => ({ ...d, name: d.title ?? d.label }))
  const ticks = niceDurationTicks(Math.max(0, ...data.map((d) => d.value)))
  return (
    <div style={{ height }} role="img" aria-label={`${label} line chart`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" minTickGap={12} />
          <YAxis
            {...axisProps}
            ticks={ticks}
            domain={[0, ticks[ticks.length - 1] ?? 0]}
            tickFormatter={durationTick}
            width={44}
            allowDecimals={false}
          />
          <Tooltip
            cursor={{ stroke: 'var(--muted-foreground)', strokeDasharray: '3 3' }}
            content={(props) => (
              <SeriesTooltip
                active={props.active}
                payload={props.payload}
                label={(props.payload?.[0]?.payload as { name?: string } | undefined)?.name}
                labels={{ value: label }}
              />
            )}
          />
          <Line
            type="monotone"
            dataKey="value"
            stroke="var(--viz-1)"
            strokeWidth={2}
            dot={{ r: 4, fill: 'var(--viz-1)', stroke: 'var(--card)', strokeWidth: 2 }}
            activeDot={{ r: 5, stroke: 'var(--card)', strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

export interface SliceDatum {
  key: string
  label: string
  value: number
  color: string
}

/** Donut with a full legend (name, time, share) — the legend doubles as direct labels. */
export function AllocationDonut({ data, total }: { data: SliceDatum[]; total: number }) {
  return (
    <div className="grid items-center gap-4 sm:grid-cols-[180px_1fr]">
      <div className="relative mx-auto size-44" role="img" aria-label="Focus allocation by goal">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="label"
              innerRadius="62%"
              outerRadius="100%"
              paddingAngle={data.length > 1 ? 1.5 : 0}
              stroke="var(--card)"
              strokeWidth={2}
              isAnimationActive={false}
            >
              {data.map((d) => (
                <Cell key={d.key} fill={d.color} />
              ))}
            </Pie>
            <Tooltip
              content={({ active, payload }) =>
                active && payload?.[0] ? (
                  <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-md">
                    <p className="font-medium text-popover-foreground">{String(payload[0].name)}</p>
                    <p className="text-muted-foreground tabular">
                      {formatDuration(Number(payload[0].value))} ·{' '}
                      {total ? Math.round((Number(payload[0].value) / total) * 100) : 0}%
                    </p>
                  </div>
                ) : null
              }
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="text-lg font-semibold tabular">{formatDuration(total)}</p>
            <p className="text-[11px] text-muted-foreground">total</p>
          </div>
        </div>
      </div>
      <ul className="grid gap-1.5 text-sm" aria-label="Allocation legend">
        {data.map((d) => (
          <li key={d.key} className="flex items-center gap-2">
            <span
              aria-hidden
              className="size-2.5 shrink-0 rounded-sm"
              style={{ background: d.color }}
            />
            <span className="min-w-0 flex-1 truncate">{d.label}</span>
            <span className="text-muted-foreground tabular">{formatDuration(d.value)}</span>
            <span className="w-10 text-right text-xs text-muted-foreground tabular">
              {total ? Math.round((d.value / total) * 100) : 0}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Ranked horizontal bars in plain HTML (labels and values always visible). */
export function RankedBars({
  rows,
  max,
  emptyText = 'No focus time in this period yet.',
}: {
  rows: { key: string; label: string; value: number; sessions: number }[]
  max?: number
  emptyText?: string
}) {
  if (rows.length === 0)
    return <p className="py-6 text-center text-sm text-muted-foreground">{emptyText}</p>
  const top = max ?? Math.max(...rows.map((r) => r.value), 1)
  return (
    <ul className="grid gap-2.5">
      {rows.map((r) => (
        <li
          key={r.key}
          title={`${r.label}: ${formatDuration(r.value)} in ${r.sessions} session(s)`}
        >
          <div className="mb-1 flex items-baseline gap-2 text-sm">
            <span className="min-w-0 flex-1 truncate">{r.label}</span>
            <span className="text-xs text-muted-foreground tabular">
              {r.sessions} session{r.sessions === 1 ? '' : 's'}
            </span>
            <span className="w-16 text-right font-medium tabular">{formatDuration(r.value)}</span>
          </div>
          <div className="h-2 rounded-full bg-muted">
            <div
              className="h-2 rounded-full"
              style={{
                width: `${Math.max(2, (r.value / top) * 100)}%`,
                background: 'var(--viz-1)',
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  )
}
