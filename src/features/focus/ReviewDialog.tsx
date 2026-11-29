import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatDuration } from './domain'

interface Props {
  open: boolean
  segmentStart: Date | null
  serverNowMs: number
  thresholdMinutes: number
  busy: boolean
  onCorrect: (endIso: string) => void
  onConfirmLong: () => void
  onDiscard: () => void
  onKeepGoing: () => void
}

function toLocalInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/**
 * Shown when the timer has been running unusually long (PRD FOCUS-9): the user tells us when
 * they actually stopped instead of silently getting hours of credit.
 */
export function ReviewDialog({
  open,
  segmentStart,
  serverNowMs,
  thresholdMinutes,
  busy,
  onCorrect,
  onConfirmLong,
  onDiscard,
  onKeepGoing,
}: Props) {
  const defaultEnd = segmentStart
    ? new Date(Math.min(serverNowMs, segmentStart.getTime() + 25 * 60_000))
    : new Date(serverNowMs)
  const [end, setEnd] = useState(() => toLocalInput(defaultEnd))
  const endMs = new Date(end).getTime()
  const valid =
    !!segmentStart &&
    Number.isFinite(endMs) &&
    endMs >= segmentStart.getTime() &&
    endMs <= serverNowMs + 60_000
  const runningFor = segmentStart ? (serverNowMs - segmentStart.getTime()) / 1000 : 0

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onKeepGoing()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Still focusing?</DialogTitle>
          <DialogDescription>
            This timer has been running for {formatDuration(runningFor)} without a pause — longer
            than your {formatDuration(thresholdMinutes * 60)} limit. When did you actually stop?
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="review-end">I stopped at</Label>
          <Input
            id="review-end"
            type="datetime-local"
            value={end}
            min={segmentStart ? toLocalInput(segmentStart) : undefined}
            max={toLocalInput(new Date(serverNowMs))}
            onChange={(e) => setEnd(e.target.value)}
            aria-invalid={!valid}
          />
          {!valid && (
            <p role="alert" className="text-xs text-destructive">
              Pick a time between when the timer started and now.
            </p>
          )}
        </div>
        <DialogFooter className="flex-col gap-2 sm:flex-col">
          <Button disabled={!valid || busy} onClick={() => onCorrect(new Date(end).toISOString())}>
            Save with this end time
          </Button>
          <Button variant="outline" disabled={busy} onClick={onConfirmLong}>
            I really focused the whole time
          </Button>
          <div className="flex gap-2">
            <Button variant="ghost" className="flex-1" disabled={busy} onClick={onKeepGoing}>
              Keep timer running
            </Button>
            <Button
              variant="ghost"
              className="flex-1 text-destructive"
              disabled={busy}
              onClick={onDiscard}
            >
              Discard session
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
