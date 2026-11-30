import { expect, type ConsoleMessage, type Page } from '@playwright/test'

/**
 * E2E helpers. These tests run against the LOCAL Supabase stack only (npx supabase start);
 * confirmation emails are read from the local Mailpit inbox, never a real mail server.
 */
export const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324'
export const TEST_PASSWORD = 'Ascend-e2e-2026'

export function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@e2e.test`
}

export function collectConsoleErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('console', (msg: ConsoleMessage) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('pageerror', (err) => errors.push(err.message))
  return errors
}

interface MailpitSearch {
  messages: { ID: string; To: { Address: string }[] }[]
}

/** Polls Mailpit for the newest email to `email` and returns its first link. */
export async function getEmailLink(email: string, timeoutMs = 20_000): Promise<string> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const res = await fetch(
      `${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`,
    )
    if (res.ok) {
      const data = (await res.json()) as MailpitSearch
      const first = data.messages[0]
      if (first) {
        const msg = (await (await fetch(`${MAILPIT_URL}/api/v1/message/${first.ID}`)).json()) as {
          Text: string
          HTML: string
        }
        const match = /https?:\/\/[^\s"'<>]+/.exec(msg.Text || msg.HTML)
        if (match) return match[0].replace(/&amp;/g, '&')
      }
    }
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error(`No email for ${email} within ${timeoutMs} ms`)
}

/** Registers through the UI, confirms via the emailed link and ends signed in on Home. */
export async function registerAndConfirm(page: Page, email: string, name = 'E2E Tester') {
  await page.goto('/register')
  await page.getByLabel('Name (optional)').fill(name)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(TEST_PASSWORD)
  await page.getByLabel('Confirm password').fill(TEST_PASSWORD)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()

  const link = await getEmailLink(email)
  await page.goto(link)
  await expect(
    page.getByRole('heading', { level: 1, name: /^Good (morning|afternoon|evening|night)/ }),
  ).toBeVisible({
    timeout: 15_000,
  })
  // Let the dashboard finish loading so a following page.goto doesn't abort its requests
  // (WebKit logs aborted fetches as misleading "access control checks" console errors).
  await page.waitForLoadState('networkidle')
}

export async function signIn(page: Page, email: string) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(TEST_PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(
    page.getByRole('heading', { level: 1, name: /^Good (morning|afternoon|evening|night)/ }),
  ).toBeVisible()
}
