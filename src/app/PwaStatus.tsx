import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { WifiOff } from 'lucide-react'
import { toast } from 'sonner'

/**
 * Registers the service worker, offers updates as a "Reload" prompt (never swaps versions
 * silently), and shows an honest banner while offline: the app shell works, but data can't be
 * loaded or saved until the connection returns (no offline sync yet).
 */
export function PwaStatus() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError(error: unknown) {
      console.error('[pwa] service worker registration failed', error)
    },
  })
  const [online, setOnline] = useState(() => navigator.onLine)

  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])

  useEffect(() => {
    if (!needRefresh) return
    toast('A new version of Ascend is available', {
      id: 'pwa-update',
      duration: Infinity,
      action: { label: 'Reload', onClick: () => void updateServiceWorker(true) },
    })
  }, [needRefresh, updateServiceWorker])

  if (online) return null
  return (
    <div
      role="status"
      className="fixed inset-x-0 top-0 z-50 flex items-center justify-center gap-2 bg-warning px-3 py-1.5 text-center text-xs font-medium text-black"
    >
      <WifiOff className="size-3.5" aria-hidden />
      You’re offline. You can look around, but changes can’t be saved until you reconnect.
    </div>
  )
}
