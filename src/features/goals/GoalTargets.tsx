import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { TargetPeriod } from '@/lib/types'
import { useGoalTargets, useSetGoalTarget } from './api'

const periods: { period: TargetPeriod; label: string }[] = [
  { period: 'week', label: 'Per week' },
  { period: 'month', label: 'Per month' },
  { period: 'total', label: 'In total' },
]

/** Optional focus-time targets in hours. Actual focus time is tracked from Phase 2. */
export function GoalTargets({ goalId }: { goalId: string }) {
  const { data: targets = [], isPending } = useGoalTargets(goalId)
  if (isPending) return null
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {periods.map(({ period, label }) => (
        <TargetInput
          key={`${period}-${targets.find((t) => t.period === period)?.target_minutes ?? ''}`}
          goalId={goalId}
          period={period}
          label={label}
          minutes={targets.find((t) => t.period === period)?.target_minutes ?? null}
        />
      ))}
    </div>
  )
}

function TargetInput({
  goalId,
  period,
  label,
  minutes,
}: {
  goalId: string
  period: TargetPeriod
  label: string
  minutes: number | null
}) {
  const set = useSetGoalTarget(goalId)
  const [value, setValue] = useState(minutes == null ? '' : String(+(minutes / 60).toFixed(2)))
  const id = `target-${goalId}-${period}`
  const hours = value.trim() === '' ? null : Number(value)
  const valid = hours === null || (Number.isFinite(hours) && hours > 0 && hours <= 10000)
  const changed = (hours === null ? null : Math.round(hours * 60)) !== minutes

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!valid || !changed) return
        set.mutate({ period, minutes: hours === null ? null : Math.max(1, Math.round(hours * 60)) })
      }}
      className="grid gap-1.5"
    >
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">
        <Input
          id={id}
          type="number"
          inputMode="decimal"
          min={0}
          step="0.5"
          placeholder="No target"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-invalid={!valid}
        />
        <span className="self-center text-sm text-muted-foreground">hours</span>
        {changed && (
          <Button type="submit" size="sm" variant="secondary" disabled={!valid || set.isPending}>
            Save
          </Button>
        )}
      </div>
    </form>
  )
}
