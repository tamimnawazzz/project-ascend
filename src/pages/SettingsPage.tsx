import { Monitor, Moon, Sun } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { cn } from '@/lib/utils'
import { useTheme, type ThemePreference } from '@/lib/theme'
import { envResult } from '@/lib/env'

const themeOptions: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
]

export function SettingsPage() {
  const { theme, setTheme } = useTheme()

  return (
    <>
      <PageHeader title="Settings" />

      <section className="rounded-xl border bg-card p-5 md:p-6">
        <h2 id="appearance" className="font-medium">
          Appearance
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">Saved on this device.</p>
        <div
          role="radiogroup"
          aria-labelledby="appearance"
          className="mt-4 grid grid-cols-3 gap-2 sm:max-w-sm"
        >
          {themeOptions.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={theme === value}
              onClick={() => setTheme(value)}
              className={cn(
                'flex flex-col items-center gap-1.5 rounded-lg border px-3 py-3 text-sm transition-colors hover:bg-muted',
                theme === value && 'border-primary bg-accent text-accent-foreground',
              )}
            >
              <Icon className="size-5" aria-hidden />
              {label}
            </button>
          ))}
        </div>
      </section>

      <section className="mt-4 rounded-xl border bg-card p-5 md:p-6">
        <h2 className="font-medium">Backend connection</h2>
        <p className="mt-1 text-sm" data-testid="supabase-status">
          {envResult.ok ? (
            <span className="text-success">Supabase is configured.</span>
          ) : (
            <span className="text-warning">
              Supabase is not configured yet. Accounts and saving data arrive in Phase 1.
            </span>
          )}
        </p>
      </section>

      <p className="mt-6 text-sm text-muted-foreground">
        Profile, timezone, notification and account settings arrive with accounts in Phase 1.
      </p>
    </>
  )
}
