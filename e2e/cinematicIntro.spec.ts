import { test as base, expect, type Page } from '@playwright/test'
import { blockRealtime, mockBackend } from './support/mockSupabase'

const test = base.extend({})
test.beforeEach(async ({ page, context }) => { await mockBackend(context); await blockRealtime(page) })

const store = (page: Page, entries: Record<string, string>) =>
  page.addInitScript((e) => { for (const [k, v] of Object.entries(e)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v) }, { 'nutryos:tour-seen:v1': '1', ...entries })
const film = (page: Page) => page.getByTestId('cinematic-intro')

test('the film greets by name, plays to the end by itself and uncovers Today', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await store(page, { 'nutrios.introSeen.v1': '1', 'nutrios.displayName.v1': 'Sam' })
  await page.goto('./')
  await expect(film(page)).toBeVisible()
  await expect(page.getByTestId('splash-greeting')).toContainText(/Good (morning|afternoon|evening), Sam/)
  await expect(film(page)).toHaveCount(0, { timeout: 15_000 })
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
  expect(errors).toEqual([])
})

test('Skip leaves at once, and the full film is not repeated next time', async ({ page }) => {
  await store(page, {})
  await page.goto('./')
  await page.getByRole('button', { name: 'Skip' }).click()
  await expect(film(page)).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('nutrios.introSeen.v1'))).toBe('1')
})

test('reduced motion never plays the film', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await store(page, {})
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
  await expect(film(page)).toHaveCount(0)
})

test('without WebGL the classic opening plays instead', async ({ page }) => {
  await store(page, { 'nutrios.introSeen.v1': '1' })
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = (() => null) as never })
  await page.goto('./')
  await expect(page.getByTestId('splash-tagline')).toHaveCount(1)
  await expect(film(page)).toHaveCount(0)
})

test('Settings: classic is remembered, and Play it now shows the film again', async ({ page }) => {
  await store(page, { 'nutrios.introSeen.v1': '1' })
  await page.goto('./')
  await page.getByRole('button', { name: 'Skip' }).click()
  await page.getByRole('button', { name: /menu/i }).click()
  const pick = page.getByRole('group', { name: 'Opening' })
  await expect(pick.getByRole('button', { name: 'cinematic' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Play it now' }).click()
  await expect(film(page)).toBeVisible()
  await page.getByRole('button', { name: 'Skip' }).click()
  await page.getByRole('button', { name: /menu/i }).click()
  await pick.getByRole('button', { name: 'classic' }).click()
  await page.reload()
  await expect(page.getByTestId('splash-tagline')).toHaveCount(1)
  await expect(film(page)).toHaveCount(0)
})

test('the O opens into a smile, and touching the film never blocks it', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await store(page, { 'nutrios.introSeen.v1': '1' })
  await page.goto('./')
  await expect(film(page)).toBeVisible()
  // watch the arc itself: a full ring is 100 units, the smile is about 36
  const shortest = page.evaluate(() => new Promise<number>((done) => {
    let min = 100
    const look = () => {
      const arc = document.querySelector('.ni-ring .ni-part')
      if (!arc) return done(min)
      min = Math.min(min, parseFloat(arc.getAttribute('stroke-dasharray') ?? '100'))
      requestAnimationFrame(look)
    }
    look()
  }))
  for (const x of [80, 160, 240, 300]) await page.mouse.move(x, 360)
  expect(await shortest).toBeLessThan(45)
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
  expect(errors).toEqual([])
})

for (const width of [320, 390]) {
  test(`the title fits the screen at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 })
    await store(page, {})
    await page.goto('./')
    const box = await page.locator('.ni-title').first().evaluate((el) => { const b = [...el.children].map((c) => c.getBoundingClientRect()); return [b[0].left, b[b.length - 1].right] })
    expect(box[0]).toBeGreaterThanOrEqual(14)
    expect(box[1]).toBeLessThanOrEqual(width - 14)
  })
}
