import { cn } from '@/lib/utils'
import { humanize, type Priority } from '@/lib/types'

const priorityClass: Record<Priority, string> = {
  low: 'text-muted-foreground border-border',
  medium: 'text-foreground/80 border-border',
  high: 'text-warning border-warning/40',
  critical: 'text-destructive border-destructive/40',
}

export function PriorityBadge({ priority, className }: { priority: Priority; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium',
        priorityClass[priority],
        className,
      )}
    >
      {humanize(priority)}
    </span>
  )
}

const statusClass: Record<string, string> = {
  active: 'bg-primary/10 text-primary',
  in_progress: 'bg-primary/10 text-primary',
  completed: 'bg-success/15 text-success',
  archived: 'bg-muted text-muted-foreground',
  cancelled: 'bg-muted text-muted-foreground',
  on_hold: 'bg-warning/15 text-warning',
}

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium',
        statusClass[status] ?? 'bg-secondary text-secondary-foreground',
        className,
      )}
    >
      {humanize(status)}
    </span>
  )
}
