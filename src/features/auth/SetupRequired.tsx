import { envResult } from '@/lib/env'

/** Shown instead of the app when the Supabase connection is not configured. */
export function SetupRequired() {
  return (
    <div className="mx-auto grid min-h-dvh max-w-lg place-items-center px-4">
      <div className="rounded-xl border bg-card p-6">
        <h1 className="text-xl font-semibold tracking-tight">Connect a Supabase project</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Ascend needs a database to store your account and data. Copy <code>.env.example</code> to{' '}
          <code>.env.local</code>, fill in the project URL and publishable key, then restart the dev
          server. See README → Setup.
        </p>
        {!envResult.ok && (
          <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-warning">
            {envResult.problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
