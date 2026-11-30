import { useNavigate } from 'react-router'
import { Bell, CheckCheck, X } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { EmptyState, ErrorState } from '@/components/States'
import { InlineSpinner } from '@/components/FullPageSpinner'
import { cn } from '@/lib/utils'
import { useDeleteNotification, useMarkRead, useNotifications } from './api'

function timeAgo(iso: string): string {
  const s = Math.round((Date.now() - Date.parse(iso)) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

export function NotificationsPage() {
  const list = useNotifications()
  const markRead = useMarkRead()
  const remove = useDeleteNotification()
  const navigate = useNavigate()

  if (list.isPending) return <InlineSpinner label="Loading notifications" />
  if (list.isError) return <ErrorState error={list.error} onRetry={() => void list.refetch()} />
  const unread = list.data.filter((n) => !n.read_at).length

  return (
    <>
      <PageHeader
        title="Notifications"
        description={unread > 0 ? `${unread} unread` : undefined}
        actions={
          unread > 0 && (
            <Button
              variant="outline"
              onClick={() => markRead.mutate(null)}
              disabled={markRead.isPending}
            >
              <CheckCheck aria-hidden /> Mark all read
            </Button>
          )
        }
      />
      {list.data.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications"
          description="Reminders for deadlines, habits and reviews appear here. Choose which ones you get in Settings."
        />
      ) : (
        <ul aria-label="Notifications" className="divide-y rounded-xl border bg-card">
          {list.data.map((n) => (
            <li key={n.id} className="flex items-start gap-3 px-3 py-3">
              <span
                aria-hidden
                className={cn(
                  'mt-1.5 size-2 shrink-0 rounded-full',
                  n.read_at ? 'bg-transparent' : 'bg-primary',
                )}
              />
              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                onClick={() => {
                  if (!n.read_at) markRead.mutate([n.id])
                  if (n.link) navigate(n.link)
                }}
              >
                <span className={cn('block text-sm', !n.read_at && 'font-medium')}>
                  {n.title}
                  {!n.read_at && <span className="sr-only"> (unread)</span>}
                </span>
                {n.body && <span className="block text-sm text-muted-foreground">{n.body}</span>}
                <span className="text-xs text-muted-foreground">{timeAgo(n.created_at)}</span>
              </button>
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label={`Dismiss "${n.title}"`}
                onClick={() => remove.mutate(n.id)}
              >
                <X className="size-4" aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
