import { test, expect, openToday } from './fixtures'

// The water widget is a glass that fills with the real progress; the wave and bubbles are decoration.
test.beforeEach(async ({ app }) => {
  await app.addInitScript(() => { try { localStorage.removeItem('nutrios.water.v1'); localStorage.setItem('nutryos.effects.v1', 'classic') } catch { /* ignore */ } })
})

test('the glass is a progress bar that rises with each add, and says how many glasses are left', async ({ app }) => {
  await openToday(app)
  const glass = app.getByRole('progressbar', { name: 'Water today' })
  await glass.scrollIntoViewIfNeeded()
  await expect(glass).toHaveAttribute('aria-valuenow', '0')
  await expect(app.getByText('Start with a glass.')).toBeVisible()
  await app.getByRole('button', { name: /\+Bottle/ }).click()
  await expect(glass).toHaveAttribute('aria-valuenow', '500')
  await expect(app.getByText(/glasses to go\./)).toBeVisible()
  const t = (await app.locator('.wg-level').getAttribute('style')) ?? ''
  expect(t, 'the liquid has moved up from the empty position').toMatch(/translateY\((6\d|7\d)(\.\d+)?px\)/)
  await app.screenshot({ path: 'test-results/water-glass-500.png' })
  for (let i = 0; i < 4; i++) await app.getByRole('button', { name: /\+Bottle/ }).click()
  await expect(glass).toHaveAttribute('aria-valuenow', '2500')
  await expect(app.getByText('Goal reached. Nice work.')).toBeVisible()
  const y = Number(/translateY\(([\d.]+)px\)/.exec((await app.locator('.wg-level').getAttribute('style')) ?? '')?.[1])
  expect(y, 'full glass: surface at the top').toBeLessThanOrEqual(13)
})

test('the wave and bubbles run normally and stop with reduced motion', async ({ app, browser }) => {
  await openToday(app)
  await app.getByRole('button', { name: /\+Glass/ }).click()
  expect(await app.locator('.wg-wave-front').evaluate((e) => getComputedStyle(e).animationName)).toBe('wg-drift')
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
  const page = await ctx.newPage()
  const { mockBackend, blockRealtime } = await import('./support/mockSupabase')
  await mockBackend(ctx); await blockRealtime(page)
  await page.addInitScript(() => { try { localStorage.setItem('nutryos:tour-seen:v1', '1'); localStorage.setItem('nutrios.introSeen.v1', '1'); localStorage.setItem('nutryos.effects.v1', 'classic'); localStorage.setItem('nutrios.water.v1', JSON.stringify({ date: new Date().toISOString().slice(0, 10), ml: 500 })) } catch { /* ignore */ } })
  await page.goto('./')
  await page.getByRole('button', { name: 'Skip' }).click({ timeout: 4000 }).catch(() => {}) // the splash can already be gone under reduced motion
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
  await page.waitForTimeout(800)
  expect(await page.locator('.wg-wave-front').evaluate((e) => getComputedStyle(e).animationName)).toBe('none')
  await ctx.close()
})
