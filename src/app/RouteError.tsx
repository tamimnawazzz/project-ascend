import { isRouteErrorResponse, useRouteError } from 'react-router'
import { Button } from '@/components/ui/button'

/** Shown when a route throws while rendering or loading. Never swallows the error. */
export function RouteError() {
  const error = useRouteError()
  console.error('[Project Ascend] Route error', error)

  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : 'Unknown error'

  return (
    <div role="alert" className="mx-auto grid max-w-md place-items-center px-4 py-20 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">Something went wrong</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        The page hit an unexpected error. Your data is safe — try reloading.
      </p>
      <pre className="mt-4 max-w-full overflow-auto rounded-md bg-muted px-3 py-2 text-left text-xs">
        {message}
      </pre>
      <Button className="mt-6" onClick={() => window.location.reload()}>
        Reload
      </Button>
    </div>
  )
}
