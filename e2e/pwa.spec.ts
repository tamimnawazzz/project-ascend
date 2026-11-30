import { expect, test } from '@playwright/test'
import { registerAndConfirm, uniqueEmail } from './helpers'

// PWA: manifest, service worker, offline app shell (production build via `vite preview`).

test('installable: manifest, icons and an active service worker', async ({
  page,
  request,
}, info) => {
  test.skip(
    info.project.name === 'mobile-webkit',
    'Playwright WebKit on Windows has no service workers',
  )
  await page.goto('/login')
  const href = await page.locator('link[rel="manifest"]').getAttribute('href')
  expect(href).toBeTruthy()
  const manifest = await (await request.get(href!)).json()
  expect(manifest).toMatchObject({
    name: 'Project Ascend',
    short_name: 'Ascend',
    display: 'standalone',
    start_url: '/',
  })
  const sizes = manifest.icons.map(
    (i: { sizes: string; purpose?: string }) => `${i.sizes}${i.purpose ? ':' + i.purpose : ''}`,
  )
  expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512', '512x512:maskable']))
  for (const icon of manifest.icons) expect((await request.get(`/${icon.src}`)).status()).toBe(200)

  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)
  expect(scope).toMatch(/\/$/)
})

test('offline: the app shell still opens and says changes cannot be saved', async ({
  page,
  context,
}, info) => {
  test.skip(
    info.project.name === 'mobile-webkit',
    'Playwright WebKit on Windows has no service workers',
  )
  test.setTimeout(120_000)
  await registerAndConfirm(page, uniqueEmail('pwa'))
  // Wait until the service worker controls the page (precache complete)
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((r) =>
        navigator.serviceWorker.addEventListener('controllerchange', () => r()),
      )
    }
  })

  await context.setOffline(true)
  await page.reload()
  // Shell renders from the precache…
  await expect(page.getByRole('link', { name: 'Ascend' }).first()).toBeVisible()
  await expect(
    page.getByText(
      'You’re offline. You can look around, but changes can’t be saved until you reconnect.',
    ),
  ).toBeVisible()
  // …and deep links work offline too
  await page.goto('/focus').catch(() => undefined)
  await expect(page.getByText(/You’re offline/)).toBeVisible()

  await context.setOffline(false)
  await page.reload()
  await expect(page.getByText(/You’re offline/)).toBeHidden()
})
