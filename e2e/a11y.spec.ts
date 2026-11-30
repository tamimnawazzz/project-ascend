import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { registerAndConfirm, uniqueEmail } from './helpers'

// Automated accessibility checks (axe-core) against WCAG 2.1 A/AA on every main screen.
// Automated checks find roughly a third of issues; keyboard and screen-reader spot checks are
// recorded separately in TESTING.md.

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']

async function audit(page: Page, label: string) {
  await page.waitForLoadState('networkidle')
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze()
  const summary = results.violations.map(
    (v) =>
      `${label}: [${v.impact}] ${v.id} — ${v.help} (${v.nodes.length}×) e.g. ${v.nodes[0]?.target.join(' ')}`,
  )
  expect(summary, summary.join('\n')).toEqual([])
}

test.describe('accessibility', () => {
  test.skip(({ browserName }) => browserName === 'webkit', 'axe runs on Chromium projects')

  test('signed-out screens', async ({ page }) => {
    for (const path of ['/login', '/register', '/forgot-password']) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await audit(page, path)
    }
  })

  test('signed-in screens', async ({ page }) => {
    test.setTimeout(180_000)
    await registerAndConfirm(page, uniqueEmail('a11y'))
    for (const path of [
      '/',
      '/goals',
      '/tasks?view=today',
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
      await audit(page, path)
    }
  })

  test('dialogs and dark mode', async ({ page }) => {
    test.setTimeout(120_000)
    await registerAndConfirm(page, uniqueEmail('a11y-dark'))
    await page.goto('/settings')
    await page.getByRole('radio', { name: 'Dark' }).click()
    for (const path of ['/', '/analytics', '/status', '/focus']) {
      await page.goto(path)
      await audit(page, `${path} (dark)`)
    }
    await page.goto('/goals')
    await page.getByRole('button', { name: 'New goal' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await audit(page, 'goal dialog')
  })
})

test('keyboard only: skip link, then start and pause the timer without a mouse', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'desktop keyboard flow')
  test.setTimeout(120_000)
  await registerAndConfirm(page, uniqueEmail('kbd'))
  await page.goto('/focus')
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible()

  // First Tab reaches the skip link, which moves focus past the navigation
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused()
  await page.keyboard.press('Enter')

  // Tab forward until the Start button has focus (no mouse)
  for (let i = 0; i < 25; i++) {
    const name = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? '')
    if (name === 'Start') break
    await page.keyboard.press('Tab')
  }
  await expect(page.getByRole('button', { name: 'Start' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByText('Focusing', { exact: true })).toBeVisible()

  // Focus stays usable: Shift+Tab/Tab to Pause and press Space
  await page.getByRole('button', { name: 'Pause' }).focus()
  await page.keyboard.press('Space')
  await expect(page.getByText('Paused', { exact: true })).toBeVisible()

  // Radio-group filters move with arrow keys
  await page.goto('/goals')
  await page.getByRole('radio', { name: 'Current' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('radio', { name: 'Completed' })).toBeFocused()
  await expect(page.getByRole('radio', { name: 'Completed' })).toHaveAttribute(
    'aria-checked',
    'true',
  )
})
