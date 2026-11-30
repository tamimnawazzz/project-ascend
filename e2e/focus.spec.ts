import { expect, test, type Page } from '@playwright/test'
import { collectConsoleErrors, registerAndConfirm, uniqueEmail } from './helpers'

// Master prompt E2E steps 5–10, 12: start, pause, resume, refresh, recover, complete, XP.

/** Seconds shown on the big clock (MM:SS or H:MM:SS). */
async function clockSeconds(page: Page): Promise<number> {
  const text = (await page.getByRole('timer').textContent()) ?? ''
  const parts = text.trim().split(':').map(Number)
  return parts.reduce((acc, n) => acc * 60 + n, 0)
}

async function createTodayTask(page: Page, title: string) {
  await page.goto('/tasks?view=today')
  await page.getByLabel('Add a task for today').fill(title)
  await page.getByRole('button', { name: 'Add task', exact: true }).click()
  await expect(page.getByRole('list', { name: 'Today’s tasks' }).getByText(title)).toBeVisible()
}

test('timer survives pause, resume, refresh and syncs across tabs', async ({ page, context }) => {
  test.setTimeout(120_000)
  const errors = collectConsoleErrors(page)
  await registerAndConfirm(page, uniqueEmail('focus'))
  await createTodayTask(page, 'Deep work block')

  // Select task → Focus → Start
  await page.getByText('Deep work block').click()
  await page.getByRole('link', { name: 'Focus' }).last().click()
  await expect(page).toHaveURL(/\/focus\?task=/)
  await expect(page.getByRole('button', { name: /^Deep work block/ })).toBeVisible()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page.getByText('Focusing', { exact: true })).toBeVisible()
  await expect.poll(() => clockSeconds(page), { timeout: 10_000 }).toBeGreaterThanOrEqual(2)

  // Pause: the clock stops
  await page.getByRole('button', { name: 'Pause' }).click()
  await expect(page.getByText('Paused', { exact: true })).toBeVisible()
  const paused = await clockSeconds(page)
  await page.waitForTimeout(2000)
  expect(await clockSeconds(page)).toBe(paused)

  // Resume: it continues from where it was
  await page.getByRole('button', { name: 'Resume' }).click()
  await expect(page.getByText('Focusing', { exact: true })).toBeVisible()
  await expect.poll(() => clockSeconds(page)).toBeGreaterThan(paused)

  // Refresh: recovered from the database, not reset
  const beforeReload = await clockSeconds(page)
  await page.reload()
  await expect(page.getByText('Focusing', { exact: true })).toBeVisible()
  expect(await clockSeconds(page)).toBeGreaterThanOrEqual(beforeReload)
  await expect(page.getByRole('button', { name: /^Deep work block/ })).toBeVisible()

  // Mini timer on other screens
  await page.goto('/goals')
  await expect(page.getByRole('link', { name: /Focus \d\d:\d\d\. Open timer/ })).toBeVisible()

  // Second tab sees the same session; pausing there updates the first tab
  const tab2 = await context.newPage()
  await tab2.goto('/focus')
  await expect(tab2.getByText('Focusing', { exact: true })).toBeVisible()
  await tab2.getByRole('button', { name: 'Pause' }).click()
  await expect(tab2.getByText('Paused', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Resume timer' })).toBeVisible({ timeout: 10_000 })

  // Pressing Resume in the first tab and Pause again in the second stays consistent
  await page.getByRole('button', { name: 'Resume timer' }).click()
  await expect(tab2.getByText('Focusing', { exact: true })).toBeVisible({ timeout: 10_000 })

  // Finish from the focus page; it appears in recent sessions
  await page.goto('/focus')
  await page.getByRole('button', { name: 'Finish' }).click()
  await expect(page.getByText('Ready')).toBeVisible()
  await expect(
    page.getByRole('list', { name: 'Focus sessions' }).getByText('Deep work block'),
  ).toBeVisible()
  await expect(tab2.getByText('Ready')).toBeVisible({ timeout: 10_000 })

  // Discard flow
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page.getByText('Focusing', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Discard session' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Discard' }).click()
  await expect(page.getByText('Ready')).toBeVisible()
  await expect(
    page.getByRole('list', { name: 'Focus sessions' }).getByRole('listitem'),
  ).toHaveCount(1)

  expect(errors).toEqual([])
})

test('pomodoro: interval ends, break starts automatically, focus XP awarded', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'long-running; desktop only')
  test.setTimeout(150_000)
  await registerAndConfirm(page, uniqueEmail('pomo'))

  // 1-minute intervals for the test
  await page.goto('/settings')
  await page.getByLabel('Focus interval (min)').fill('1')
  await page.getByRole('button', { name: 'Save focus settings' }).click()
  await expect(page.getByText('Focus settings saved')).toBeVisible()

  await page.goto('/focus')
  await page.getByRole('radio', { name: 'Pomodoro' }).click()
  await expect(page.getByRole('timer')).toHaveText('01:00')
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page.getByText('Focus · interval 1')).toBeVisible()

  // After a minute the break starts by itself
  await expect(page.getByText('Short break')).toBeVisible({ timeout: 75_000 })
  await expect(page.getByRole('button', { name: 'Skip break' })).toBeVisible()
  await expect(page.getByText('1m focused this session')).toBeVisible()

  // Finishing from the break credits exactly the interval: 1 minute = 1 XP
  await page.getByRole('button', { name: 'Finish' }).click()
  await expect(page.getByText('Session saved · +1 XP')).toBeVisible()
  await expect(page.getByRole('list', { name: 'Focus sessions' }).getByText('1m')).toBeVisible()
})

test('network drop: a pause pressed offline is retried and applied once', async ({
  page,
  context,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'desktop only')
  await registerAndConfirm(page, uniqueEmail('offline'))
  await page.goto('/focus')
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page.getByText('Focusing', { exact: true })).toBeVisible()

  await context.setOffline(true)
  await page.getByRole('button', { name: 'Pause' }).click()
  await page.waitForTimeout(1500) // first attempt fails; a retry is scheduled
  await context.setOffline(false)

  await expect(page.getByText('Paused', { exact: true })).toBeVisible({ timeout: 15_000 })
  await page.reload()
  await expect(page.getByText('Paused', { exact: true })).toBeVisible()
  // Resume works normally afterwards (the replayed pause did not corrupt state)
  await page.getByRole('button', { name: 'Resume' }).click()
  await expect(page.getByText('Focusing', { exact: true })).toBeVisible()
})
