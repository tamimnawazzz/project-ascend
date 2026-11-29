import { expect, test } from '@playwright/test'
import { collectConsoleErrors, registerAndConfirm, signIn, uniqueEmail } from './helpers'

// Master prompt E2E steps 1–4: register and sign in, create a goal, a project and a task.
// Plus: task completion awards XP once, and a second user cannot see the first user's data.

test('register → goal → project → task → complete, isolated from other users', async ({
  browser,
}) => {
  test.setTimeout(120_000)
  const aliceEmail = uniqueEmail('alice')
  const alice = await browser.newPage()
  const errors = collectConsoleErrors(alice)

  // 1. Register, confirm email, sign in
  await registerAndConfirm(alice, aliceEmail, 'Alice')

  // 2. Create a goal
  await alice.goto('/goals')
  await alice.getByRole('button', { name: 'New goal' }).click()
  const goalDialog = alice.getByRole('dialog')
  await goalDialog.getByLabel('Title').fill('Ship Project Ascend')
  await goalDialog.getByLabel('Priority').selectOption('high')
  await goalDialog.getByRole('button', { name: 'Create goal' }).click()
  await expect(goalDialog).toBeHidden()
  await alice.getByRole('link', { name: /Ship Project Ascend/ }).click()
  await expect(alice.getByRole('heading', { level: 1, name: 'Ship Project Ascend' })).toBeVisible()

  // Milestone earns XP
  await alice.getByLabel('New milestone title').fill('MVP live')
  await alice.getByRole('button', { name: 'Add' }).first().click()
  await alice.getByRole('checkbox', { name: 'Mark "MVP live" reached' }).click()
  await expect(alice.getByText('Milestone reached · +100 XP')).toBeVisible()

  // 3. Create a project under the goal
  await alice.getByRole('button', { name: 'Project' }).click()
  const projDialog = alice.getByRole('dialog')
  await projDialog.getByLabel('Title').fill('Phase 1')
  await projDialog.getByRole('button', { name: 'Create project' }).click()
  await expect(projDialog).toBeHidden()
  await alice.getByRole('link', { name: /Phase 1/ }).click()
  await expect(alice.getByRole('heading', { level: 1, name: 'Phase 1' })).toBeVisible()

  // 4. Create a task in the project and complete it
  await alice.getByLabel('Add a task to Phase 1').fill('Write migrations')
  await alice.getByRole('button', { name: 'Add task', exact: true }).click()
  const row = alice.getByRole('checkbox', { name: 'Mark "Write migrations" done' })
  await expect(row).toBeVisible()
  await row.click()
  await expect(alice.getByText('Task done · +10 XP')).toBeVisible()

  // Plan a task for today from the Today view
  await alice.goto('/tasks?view=today')
  await alice.getByLabel('Add a task for today').fill('Review PR')
  await alice.getByRole('button', { name: 'Add task', exact: true }).click()
  await expect(
    alice.getByRole('list', { name: 'Today’s tasks' }).getByText('Review PR'),
  ).toBeVisible()

  // Data persists across reload
  await alice.reload()
  await expect(alice.getByText('Review PR')).toBeVisible()
  expect(errors).toEqual([])

  // A second user sees none of it
  const bob = await browser.newPage()
  await registerAndConfirm(bob, uniqueEmail('bob'), 'Bob')
  await bob.goto('/goals')
  await expect(bob.getByText('No current goals')).toBeVisible()
  await bob.goto('/tasks?view=today')
  await expect(bob.getByText('Nothing planned for today')).toBeVisible()

  // Sign out and back in
  await alice.goto('/settings')
  await alice.getByRole('button', { name: 'Sign out' }).click()
  await expect(alice.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await signIn(alice, aliceEmail)
  await alice.goto('/goals')
  await expect(alice.getByText('Ship Project Ascend')).toBeVisible()
})
