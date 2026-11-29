import { expect, test, type ConsoleMessage } from '@playwright/test'

function collectConsoleErrors(page: import('@playwright/test').Page) {
  const errors: string[] = []
  page.on('console', (msg: ConsoleMessage) => {
    // The "Supabase is not configured" message is expected until Phase 1 provides .env.local.
    if (msg.type() === 'error' && !msg.text().includes('Supabase is not configured')) {
      errors.push(msg.text())
    }
  })
  page.on('pageerror', (err) => errors.push(err.message))
  return errors
}

test('home loads without console errors', async ({ page }) => {
  const errors = collectConsoleErrors(page)
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Welcome to Ascend' })).toBeVisible()
  expect(errors).toEqual([])
})

test('primary navigation reaches every section', async ({ page, isMobile }) => {
  await page.goto('/')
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
  await page.goto('/')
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

test('deep links work and unknown routes show 404', async ({ page }) => {
  await page.goto('/analytics')
  await expect(page.getByRole('heading', { level: 1, name: 'Focus Analytics' })).toBeVisible()
  await page.goto('/nope')
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
})

test('layout has no horizontal overflow', async ({ page }) => {
  await page.goto('/')
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
})
