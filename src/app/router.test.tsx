import { render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Routes are tested against a fake Supabase client (see src/test/fakeSupabase.ts).
const state = vi.hoisted(() => ({ signedIn: true, configured: true, revoked: false }))

vi.mock('@/lib/supabase', async () => {
  const { createFakeSupabase } = await import('@/test/fakeSupabase')
  let client: ReturnType<typeof createFakeSupabase> | null = null
  return {
    get isSupabaseConfigured() {
      return state.configured
    },
    getSupabase: () => (client ??= createFakeSupabase(state.signedIn, state.revoked)),
    resetFake: () => {
      client = null
    },
  }
})

const { AppProviders } = await import('./providers')
const { appRoutes } = await import('./router')
const { desktopNav } = await import('./navigation')
const supabaseModule = (await import('@/lib/supabase')) as unknown as { resetFake: () => void }

function renderAt(path: string) {
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] })
  render(
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>,
  )
  return router
}

beforeEach(() => {
  state.signedIn = true
  state.configured = true
  state.revoked = false
  supabaseModule.resetFake()
})

describe('signed-in routes', () => {
  const headings: Record<string, string> = {
    '/': 'Good',
    '/goals': 'Goals',
    '/tasks': 'Projects & Tasks',
    '/settings': 'Settings',
  }

  it.each(desktopNav.map((item) => [item.to, item.label]))('renders %s', async (path, label) => {
    renderAt(path)
    expect(await screen.findByRole('heading', { level: 1 }, { timeout: 5000 })).toHaveTextContent(
      headings[path] ?? label,
    )
  })

  it('renders the focus page', async () => {
    renderAt('/focus')
    expect(await screen.findByRole('heading', { level: 1 }, { timeout: 5000 })).toHaveTextContent(
      'Focus',
    )
  })

  it('shows an empty state on Goals when there are none', async () => {
    renderAt('/goals')
    expect(await screen.findByText('No current goals')).toBeInTheDocument()
  })

  it('shows an empty Today list', async () => {
    renderAt('/tasks')
    expect(await screen.findByText('Nothing planned for today')).toBeInTheDocument()
  })

  it('shows unbuilt sections as clearly labelled, with their phase', async () => {
    renderAt('/calendar')
    expect(await screen.findByText('Coming in Phase 5')).toBeInTheDocument()
  })

  it('shows a 404 for unknown paths', async () => {
    renderAt('/does-not-exist')
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })

  it('sends signed-in users away from the login page', async () => {
    const router = renderAt('/login')
    expect(await screen.findByRole('heading', { level: 1 }, { timeout: 5000 })).toHaveTextContent(
      /^Good (morning|afternoon|evening|night)/,
    )
    expect(router.state.location.pathname).toBe('/')
  })

  it('has desktop and mobile navigation with the required items', async () => {
    renderAt('/')
    const main = await screen.findByRole('navigation', { name: 'Main' })
    for (const item of desktopNav)
      expect(within(main).getByRole('link', { name: item.label })).toBeInTheDocument()
    const mobile = screen.getByRole('navigation', { name: 'Mobile' })
    for (const label of ['Home', 'Goals', 'Tasks', 'Focus', 'Status'])
      expect(within(mobile).getByRole('link', { name: label })).toBeInTheDocument()
  })
})

describe('signed-out routes', () => {
  beforeEach(() => {
    state.signedIn = false
  })

  it('redirects protected pages to sign-in, remembering where to return', async () => {
    const router = renderAt('/goals')
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
    expect(router.state.location.search).toBe('?from=%2Fgoals')
  })

  it('shows registration', async () => {
    renderAt('/register')
    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument()
  })

  it('explains an invalid password-reset link', async () => {
    renderAt('/reset-password')
    expect(
      await screen.findByRole('heading', { name: 'Link expired or invalid' }),
    ).toBeInTheDocument()
  })
})

describe('revoked session', () => {
  it('signs out locally and asks to sign in when the server rejects the stored session', async () => {
    state.revoked = true
    const router = renderAt('/focus')
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
  })
})

describe('unconfigured backend', () => {
  it('shows setup instructions instead of the app', async () => {
    state.configured = false
    renderAt('/goals')
    expect(
      await screen.findByRole('heading', { name: 'Connect a Supabase project' }),
    ).toBeInTheDocument()
  })
})
