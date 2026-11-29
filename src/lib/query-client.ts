import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong'
}

export function createQueryClient() {
  return new QueryClient({
    // Errors are always surfaced: logged and shown as a toast, never silently ignored.
    queryCache: new QueryCache({
      onError: (error) => {
        console.error('[query]', error)
        toast.error(errorMessage(error))
      },
    }),
    mutationCache: new MutationCache({
      onError: (error) => {
        console.error('[mutation]', error)
        toast.error(errorMessage(error))
      },
    }),
    defaultOptions: {
      queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: true },
      mutations: { retry: 0 },
    },
  })
}
