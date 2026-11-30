import { expect, test, type Page } from '@playwright/test'
import { collectConsoleErrors, registerAndConfirm, uniqueEmail } from './helpers'

// Master prompt E2E steps 11 and 13: focus shows up in analytics and as goal-specific time.

async function createGoalProjectTask(page: Page) {
  await page.goto('/goals')
  await page.getByRole('button', { name: 'New goal' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Title').fill('Learn Spanish')
  await dialog.getByRole('button', { name: 'Create goal' }).click()
  await expect(dialog).toBeHidden()
  await page.getByRole('link', { name: /Learn Spanish/ }).click()
  await page.getByRole('button', { name: 'Project' }).click()
  const pd = page.getByRole('dialog')
  await pd.getByLabel('Title').fill('Duolingo course')
  await pd.getByRole('button', { name: 'Create project' }).click()
  await expect(pd).toBeHidden()
  await page.getByRole('link', { name: /Duolingo course/ }).click()
  await page.getByLabel('Add a task to Duolingo course').fill('Unit 3 lessons')
  await page.getByRole('button', { name: 'Add task', exact: true }).click()
  await expect(page.getByText('Unit 3 lessons')).toBeVisible()
}

test('focus time appears in analytics, filtered by goal, and on the goal page', async ({
  page,
}) => {
  test.setTimeout(120_000)
  const errors = collectConsoleErrors(page)
  await registerAndConfirm(page, uniqueEmail('analytics'))

  // Empty state first
  await page.goto('/analytics')
  await expect(page.getByText('No focus time in this period yet.').first()).toBeVisible()

  await createGoalProjectTask(page)

  // Focus on the task for a few seconds
  await page.getByText('Unit 3 lessons').click()
  await page.getByRole('link', { name: 'Focus' }).last().click()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page.getByText('Focusing', { exact: true })).toBeVisible()
  await page.waitForTimeout(4000)
  await page.getByRole('button', { name: 'Finish' }).click()
  await expect(page.getByText('Ready')).toBeVisible()

  // Analytics: total is no longer zero; the goal, project and task are listed
  await page.goto('/analytics')
  const total = page.getByText('Total focus').locator('..')
  await expect(total).not.toContainText('0m')
  await expect(total).toContainText(/\ds/)
  await expect(
    page.getByRole('list', { name: 'Allocation legend' }).getByText('Learn Spanish'),
  ).toBeVisible()
  await expect(
    page.getByRole('region', { name: 'Time by project' }).getByText('Duolingo course'),
  ).toBeVisible()
  await expect(
    page.getByRole('region', { name: 'Time by task' }).getByText('Unit 3 lessons'),
  ).toBeVisible()

  // Filter to the goal: still counted; filter to unassigned: nothing
  await page.getByLabel('Show', { exact: true }).selectOption({ label: 'Learn Spanish' })
  await expect(page.getByText('Total focus').locator('..')).toContainText(/\ds/)
  await page.getByLabel('Show', { exact: true }).selectOption('unassigned')
  await expect(page.getByText('Total focus').locator('..')).toContainText('0m')

  // Table view of the main chart is available
  await page.getByLabel('Show', { exact: true }).selectOption('all')
  await page.getByRole('button', { name: 'Show Focus per day as a table' }).click()
  await expect(page.getByRole('table', { name: 'Focus per day' })).toBeVisible()

  // Goal page: goal-specific time
  await page.goto('/goals')
  await page.getByRole('link', { name: /Learn Spanish/ }).click()
  await expect(page.getByText('Focus time invested')).toBeVisible()
  await expect(page.getByText('This week').locator('..')).toContainText(/\ds/)

  // Home dashboard reflects today's focus
  await page.goto('/')
  await expect(page.getByText('Focus today').locator('..')).toContainText(/\ds/)

  expect(errors).toEqual([])
})
