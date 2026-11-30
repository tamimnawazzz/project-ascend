/**
 * Cloudflare Worker: runs the reminder tick on a cron schedule (every minute).
 * Delivery does not depend on any open browser tab (PRD NOTIF-4).
 */
import { runTick, type Env } from './tick'

interface ScheduledEventLike {
  cron: string
  scheduledTime: number
}
interface ExecutionContextLike {
  waitUntil(promise: Promise<unknown>): void
}

export default {
  async scheduled(_event: ScheduledEventLike, env: Env, ctx: ExecutionContextLike): Promise<void> {
    ctx.waitUntil(
      runTick(env).then(
        (summary) => console.log('reminder tick', JSON.stringify(summary)),
        (err: unknown) =>
          console.error('reminder tick failed', err instanceof Error ? err.message : err),
      ),
    )
  },

  // Health check only — no data, no secrets, no way to trigger sends.
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname === '/health') return new Response('ok')
    return new Response('Not found', { status: 404 })
  },
}
