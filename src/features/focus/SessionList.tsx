import { useState } from 'react'
import { Scissors, Trash2 } from 'lucide-react'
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
import { ConfirmDialog } from '@/components/ConfirmDialog'
import type { Goal, Project, Task } from '@/lib/types'
import { formatDuration, type FocusSession } from './domain'
import { useDeleteSession, useTrimSession } from './api'
import { describeContext } from './context'

interface Props {
  sessions: FocusSession[]
  tasks: Task[]
  projects: Project[]
  goals: Goal[]
  timezone: string
}

export function SessionList({ sessions, tasks, projects, goals, timezone }: Props) {
  const [trimming, setTrimming] = useState<FocusSession | null>(null)
  const [deleting, setDeleting] = useState<FocusSession | null>(null)
  const remove = useDeleteSession()

  const time = (iso: string) =>
    new Intl.DateTimeFormat(undefined, {
      timeZone: timezone,
      hour: 'numeric',
      minute: '2-digit',
      day: 'numeric',
      month: 'short',
    }).format(new Date(iso))

  return (
    <>
      <ul aria-label="Focus sessions" className="divide-y rounded-xl border bg-card">
        {sessions.map((s) => {
          const ctx = describeContext(
            { taskId: s.task_id, projectId: s.project_id, goalId: s.goal_id },
            tasks,
            projects,
            goals,
          )
          return (
            <li key={s.id} className="flex items-center gap-3 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{ctx.title}</p>
                <p className="text-xs text-muted-foreground">
                  {time(s.started_at)}
                  {s.mode === 'pomodoro' &&
                    ` · ${s.interval_index} pomodoro${s.interval_index === 1 ? '' : 's'}`}
                </p>
              </div>
              <span className="text-sm font-medium tabular">
                {formatDuration(s.total_focus_seconds)}
              </span>
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label={`Shorten session "${ctx.title}"`}
                disabled={s.total_focus_seconds < 60}
                onClick={() => setTrimming(s)}
              >
                <Scissors className="size-4" aria-hidden />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label={`Delete session "${ctx.title}"`}
                onClick={() => setDeleting(s)}
              >
                <Trash2 className="size-4" aria-hidden />
              </Button>
            </li>
          )
        })}
      </ul>

      {trimming && <TrimDialog session={trimming} onClose={() => setTrimming(null)} />}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this session?"
        description={`${formatDuration(deleting?.total_focus_seconds ?? 0)} of focus and the XP it earned will be removed. This cannot be undone.`}
        confirmLabel="Delete"
        destructive
        onConfirm={() => deleting && remove.mutate(deleting.id)}
      />
    </>
  )
}

function TrimDialog({ session, onClose }: { session: FocusSession; onClose: () => void }) {
  const trim = useTrimSession()
  const currentMin = Math.floor(session.total_focus_seconds / 60)
  const [minutes, setMinutes] = useState(String(Math.max(0, currentMin - 5)))
  const n = Number(minutes)
  const valid =
    minutes.trim() !== '' && Number.isInteger(n) && n >= 0 && n * 60 < session.total_focus_seconds

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Shorten session</DialogTitle>
          <DialogDescription>
            Currently {formatDuration(session.total_focus_seconds)}. Time is removed from the end,
            and XP is reduced to match.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="trim-minutes">Actual focus (minutes)</Label>
          <Input
            id="trim-minutes"
            type="number"
            inputMode="numeric"
            min={0}
            max={Math.max(0, currentMin)}
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
            aria-invalid={!valid}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!valid || trim.isPending}
            onClick={() =>
              trim.mutate({ sessionId: session.id, seconds: n * 60 }, { onSuccess: onClose })
            }
          >
            Shorten
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
