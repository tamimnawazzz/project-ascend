import { render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import { AppProviders } from './providers'
import { appRoutes } from './router'
import { desktopNav } from './navigation'

function renderAt(path: string) {
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] })
  render(
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>,
  )
}

describe('app routes', () => {
  it.each(desktopNav.map((item) => [item.to, item.label]))('renders %s', async (path, label) => {
    renderAt(path)
    const heading = await screen.findByRole('heading', { level: 1 })
    if (path === '/') expect(heading).toHaveTextContent('Welcome to Ascend')
    else if (path === '/settings') expect(heading).toHaveTextContent('Settings')
    else expect(heading).toHaveTextContent(label)
  })

  it('renders the focus page', async () => {
    renderAt('/focus')
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Focus')
  })

  it('shows unbuilt sections as clearly labelled, with their phase', async () => {
    renderAt('/goals')
    expect(await screen.findByText('Coming in Phase 1')).toBeInTheDocument()
  })

  it('shows a 404 for unknown paths', () => {
    renderAt('/does-not-exist')
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })

  it('has desktop and mobile navigation with the required items', () => {
    renderAt('/')
    const main = screen.getByRole('navigation', { name: 'Main' })
    for (const item of desktopNav)
      expect(within(main).getByRole('link', { name: item.label })).toBeInTheDocument()
    const mobile = screen.getByRole('navigation', { name: 'Mobile' })
    for (const label of ['Home', 'Goals', 'Tasks', 'Focus', 'Status'])
      expect(within(mobile).getByRole('link', { name: label })).toBeInTheDocument()
  })
})
