import { expect, test } from '@playwright/test'
import { collectConsoleErrors, registerAndConfirm, uniqueEmail } from './helpers'

// Habits → XP → daily quest → achievement → Status screen.

test('habit check-in earns XP, completes a quest and unlocks an achievement', async ({ page }) => {
  test.setTimeout(120_000)
  const errors = collectConsoleErrors(page)
  await registerAndConfirm(page, uniqueEmail('rpg'))

  // Fresh status: level 1, rank E, no XP
  await page.goto('/status')
  await expect(
    page.getByRole('heading', { level: 1, name: 'Status: level 1, rank E' }),
  ).toBeAttached()
  await expect(page.getByText('Initiate')).toBeVisible()

  // Create a daily habit
  await page.goto('/habits')
  await page.getByRole('button', { name: 'New habit' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Habit').fill('Drink water')
  await dialog.getByRole('button', { name: 'Create habit' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('Drink water')).toBeVisible()
  await expect(page.getByText('0 of 1 done today')).toBeVisible()

  // Check in: +5 XP
  await page.getByRole('button', { name: 'Check in "Drink water" for today' }).click()
  await expect(page.getByText('Habit checked in · +5 XP')).toBeVisible()
  await expect(page.getByText('1 of 1 done today')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Undo "Drink water" for today' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )

  // Status: quest completed (+25), achievement unlocked, 30 XP total
  await page.goto('/status')
  const quests = page.getByRole('region', { name: 'Today’s quests' })
  await expect(quests.getByText('1 of 3 done')).toBeVisible()
  await expect(page.getByText('30', { exact: true })).toBeVisible()
  const recent = page.getByRole('region', { name: 'Recent XP' })
  await expect(recent.getByText('Daily quest')).toBeVisible()
  await expect(recent.getByText('Habit check-in')).toBeVisible()
  const achievements = page.getByRole('region', { name: 'Achievements' })
  await expect(achievements.getByText('New habit')).toBeVisible()
  await expect(achievements.getByRole('listitem').filter({ hasText: 'New habit' })).toContainText(
    'Unlocked',
  )

  // Undo the check-in; checking in again earns no extra XP
  await page.goto('/habits')
  await page.getByRole('button', { name: 'Undo "Drink water" for today' }).click()
  await expect(page.getByText('0 of 1 done today')).toBeVisible()
  await page.getByRole('button', { name: 'Check in "Drink water" for today' }).click()
  await expect(page.getByText('1 of 1 done today')).toBeVisible()
  await page.goto('/status')
  await expect(page.getByText('30', { exact: true })).toBeVisible()

  expect(errors).toEqual([])
})
