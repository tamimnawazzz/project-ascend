import { expect, test } from '@playwright/test'
import { collectConsoleErrors, registerAndConfirm, uniqueEmail } from './helpers'

test('calendar: add, see and delete a personal event', async ({ page }) => {
  test.setTimeout(120_000)
  const errors = collectConsoleErrors(page)
  await registerAndConfirm(page, uniqueEmail('cal'))

  await page.goto('/calendar')
  await expect(page.getByRole('region', { name: 'Month' })).toBeVisible()

  await page.getByRole('button', { name: 'New event' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Title').fill('Team sync')
  await dialog.getByLabel('Location').fill('Room 4')
  await dialog.getByRole('button', { name: 'Add event' }).click()
  await expect(dialog).toBeHidden()

  // Agenda lists it with its time and location
  await page.getByRole('radio', { name: 'Agenda' }).click()
  const item = page.getByRole('button', { name: /Team sync/ })
  await expect(item).toBeVisible()
  await expect(item).toContainText('Room 4')
  await expect(item).toContainText(/9:00|09:00/)

  // Persists across reload; delete it
  await page.reload()
  await page.getByRole('radio', { name: 'Agenda' }).click()
  await page.getByRole('button', { name: /Team sync/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText('Nothing in the next 30 days.')).toBeVisible()

  expect(errors).toEqual([])
})

test('reminders: a task due today becomes an in-app notification; test notification', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await registerAndConfirm(page, uniqueEmail('notif'))

  // Deadline reminders at 00:00 so today's reminder is due whenever the test runs
  await page.goto('/settings')
  await page.getByLabel('Deadline reminders at').fill('00:00')
  await page.getByRole('button', { name: 'Save notification settings' }).click()
  await expect(page.getByText('Notification settings saved')).toBeVisible()

  // A task due today (full form)
  await page.goto('/tasks?view=inbox')
  await page.getByRole('button', { name: 'Add task with details' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Title').fill('Pay rent')
  const today = await page.evaluate(() => {
    // The app's "today" follows the profile timezone, which defaults to the device's
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  })
  await dialog.getByLabel('Due date').fill(today)
  await dialog.getByRole('button', { name: 'Create task' }).click()
  await expect(dialog).toBeHidden()

  // The bell picks it up on the next sync (reload forces one)
  await page.reload()
  await expect(page.getByRole('link', { name: /Notifications, 1 unread/ }).first()).toBeVisible({
    timeout: 15_000,
  })
  await page.goto('/notifications')
  await expect(page.getByText('Due today: Pay rent')).toBeVisible()
  await page.getByRole('button', { name: /^Due today: Pay rent/ }).click()
  await expect(page).toHaveURL(/\/tasks\?view=today/)
  await expect(page.getByRole('link', { name: 'Notifications', exact: true }).first()).toBeVisible()

  // Send a test notification from Settings
  await page.goto('/settings')
  await page.getByRole('button', { name: 'Send a test' }).click()
  await expect(page.getByText(/Test sent/)).toBeVisible()
  await page.goto('/notifications')
  await expect(page.getByText('Test notification')).toBeVisible()
  await page.getByRole('button', { name: 'Mark all read' }).click()
  await expect(page.getByRole('button', { name: 'Mark all read' })).toBeHidden()
})
