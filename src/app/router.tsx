import { createBrowserRouter, type RouteObject } from 'react-router'
import { AppShell } from './layout/AppShell'
import { RouteError } from './RouteError'
import { FullPageSpinner } from '@/components/FullPageSpinner'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { GuestOnly, RequireAuth } from '@/features/auth/RequireAuth'

export const appRoutes: RouteObject[] = [
  {
    errorElement: <RouteError />,
    children: [
      {
        element: <GuestOnly />,
        children: [
          {
            path: 'login',
            lazy: async () => ({
              Component: (await import('@/features/auth/pages/LoginPage')).LoginPage,
            }),
          },
          {
            path: 'register',
            lazy: async () => ({
              Component: (await import('@/features/auth/pages/RegisterPage')).RegisterPage,
            }),
          },
          {
            path: 'forgot-password',
            lazy: async () => ({
              Component: (await import('@/features/auth/pages/ForgotPasswordPage'))
                .ForgotPasswordPage,
            }),
          },
        ],
      },
      {
        // Reached from the recovery email: the user has a temporary session here.
        path: 'reset-password',
        lazy: async () => ({
          Component: (await import('@/features/auth/pages/ResetPasswordPage')).ResetPasswordPage,
        }),
      },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <AppShell />,
            children: [
              {
                index: true,
                lazy: async () => ({
                  Component: (await import('@/pages/HomePage')).HomePage,
                }),
              },
              {
                path: 'goals',
                lazy: async () => ({
                  Component: (await import('@/features/goals/GoalsPage')).GoalsPage,
                }),
              },
              {
                path: 'goals/:id',
                lazy: async () => ({
                  Component: (await import('@/features/goals/GoalDetailPage')).GoalDetailPage,
                }),
              },
              {
                path: 'tasks',
                lazy: async () => ({
                  Component: (await import('@/features/tasks/TasksPage')).TasksPage,
                }),
              },
              {
                path: 'projects/:id',
                lazy: async () => ({
                  Component: (await import('@/features/projects/ProjectDetailPage'))
                    .ProjectDetailPage,
                }),
              },
              {
                path: 'calendar',
                lazy: async () => ({
                  Component: (await import('@/features/calendar/CalendarPage')).CalendarPage,
                }),
              },
              {
                path: 'focus',
                lazy: async () => ({
                  Component: (await import('@/features/focus/FocusPage')).FocusPage,
                }),
              },
              {
                path: 'analytics',
                lazy: async () => ({
                  Component: (await import('@/features/analytics/AnalyticsPage')).AnalyticsPage,
                }),
              },
              {
                path: 'habits',
                lazy: async () => ({
                  Component: (await import('@/features/habits/HabitsPage')).HabitsPage,
                }),
              },
              {
                path: 'status',
                lazy: async () => ({
                  Component: (await import('@/features/status/StatusPage')).StatusPage,
                }),
              },
              {
                path: 'notifications',
                lazy: async () => ({
                  Component: (await import('@/features/notifications/NotificationsPage'))
                    .NotificationsPage,
                }),
              },
              {
                path: 'settings',
                lazy: async () => ({
                  Component: (await import('@/pages/SettingsPage')).SettingsPage,
                }),
              },
              { path: '*', element: <NotFoundPage /> },
            ],
          },
        ],
      },
    ],
  },
]

/**
 * Pages load on demand, so on the first visit the router waits for a page's code. React Router
 * shows the waiting screen of the route being loaded, so every on-demand route gets one.
 */
function withLoadingScreen(routes: RouteObject[]): RouteObject[] {
  return routes.map((r) => {
    const next = { ...r } as RouteObject
    if (r.lazy && !r.hydrateFallbackElement)
      next.hydrateFallbackElement = <FullPageSpinner label="Loading Project Ascend" />
    if (r.children) next.children = withLoadingScreen(r.children)
    return next
  })
}

export const router = createBrowserRouter(withLoadingScreen(appRoutes))
