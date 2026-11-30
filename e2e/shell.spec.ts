import { expect, test } from '@playwright/test'
import { collectConsoleErrors, registerAndConfirm, uniqueEmail } from './helpers'

// Signed-out behaviour plus the app shell for a signed-in user.

test('sign-in page loads without console errors', async ({ page }) => {
  const errors = collectConsoleErrors(page)
  await page.goto('/')
  await expect(page).toHaveURL(/\/login\?from=%2F$/)
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  expect(errors).toEqual([])
})

test('deep links redirect to sign-in and unknown routes are protected', async ({ page }) => {
  await page.goto('/analytics')
  await expect(page).toHaveURL(/\/login\?from=%2Fanalytics/)
})

test.describe('signed in', () => {
  test.beforeEach(async ({ page }) => {
    await registerAndConfirm(page, uniqueEmail('shell'))
  })

  test('primary navigation reaches every section', async ({ page, isMobile }) => {
    const nav = page.getByRole('navigation', { name: isMobile ? 'Mobile' : 'Main' })
    const targets = isMobile
      ? ['Goals', 'Tasks', 'Focus', 'Status', 'Home']
      : [
          'Goals',
          'Projects & Tasks',
          'Calendar',
          'Focus Analytics',
          'Habits',
          'Status',
          'Settings',
          'Home',
        ]
    for (const name of targets) {
      await nav.getByRole('link', { name, exact: true }).click()
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    }
  })

  test('mobile "More" sheet opens secondary sections', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'mobile only')
    await page.getByRole('button', { name: 'More' }).click()
    await page.getByRole('dialog').getByRole('link', { name: 'Habits' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Habits' })).toBeVisible()
    await expect(page.getByRole('dialog')).toBeHidden()
  })

  test('theme choice applies and survives reload', async ({ page }) => {
    await page.goto('/settings')
    await page.getByRole('radio', { name: 'Dark' }).click()
    await expect(page.locator('html')).toHaveClass(/dark/)
    await page.reload()
    await expect(page.locator('html')).toHaveClass(/dark/)
    await page.getByRole('radio', { name: 'Light' }).click()
    await expect(page.locator('html')).not.toHaveClass(/dark/)
  })

  test('unknown routes show 404', async ({ page }) => {
    await page.goto('/nope')
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  })

  test('no screen is wider than the device', async ({ page }) => {
    // Compare with the DEVICE width: on Android Chrome an over-wide page silently widens the
    // layout viewport (zooming out), so scrollWidth vs clientWidth alone cannot catch it.
    const deviceWidth = page.viewportSize()!.width
    for (const path of [
      '/',
      '/goals',
      '/tasks?view=week',
      '/focus',
      '/analytics',
      '/habits',
      '/status',
      '/calendar',
      '/notifications',
      '/settings',
    ]) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeAttached()
      await page.waitForTimeout(800) // let charts lay out
      const width = await page.evaluate(() =>
        Math.max(window.innerWidth, document.documentElement.scrollWidth),
      )
      expect(width, `${path} is wider than the device`).toBeLessThanOrEqual(deviceWidth)
    }
  })
})
