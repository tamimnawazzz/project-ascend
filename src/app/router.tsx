import { createBrowserRouter, type RouteObject } from 'react-router'
import { AppShell } from './layout/AppShell'
import { RouteError } from './RouteError'
import { HomePage } from '@/pages/HomePage'
import { NotFoundPage } from '@/pages/NotFoundPage'

// Feature sections are code-split: each loads only when first visited.
const placeholders = () => import('@/pages/placeholders')

export const appRoutes: RouteObject[] = [
  {
    element: <AppShell />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'goals', lazy: async () => ({ Component: (await placeholders()).GoalsPage }) },
      { path: 'tasks', lazy: async () => ({ Component: (await placeholders()).TasksPage }) },
      { path: 'calendar', lazy: async () => ({ Component: (await placeholders()).CalendarPage }) },
      { path: 'focus', lazy: async () => ({ Component: (await placeholders()).FocusPage }) },
      {
        path: 'analytics',
        lazy: async () => ({ Component: (await placeholders()).AnalyticsPage }),
      },
      { path: 'habits', lazy: async () => ({ Component: (await placeholders()).HabitsPage }) },
      { path: 'status', lazy: async () => ({ Component: (await placeholders()).StatusPage }) },
      {
        path: 'settings',
        lazy: async () => ({ Component: (await import('@/pages/SettingsPage')).SettingsPage }),
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]

export const router = createBrowserRouter(appRoutes)
