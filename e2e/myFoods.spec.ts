import { test, expect, openToday } from './fixtures'
import { mkdirSync } from 'node:fs'
import { installTapCounter, mockMealSave, readTaps, resetTaps } from './support/capture'

// Phase 5: My Foods chips (1-tap re-log), illustrations (image or icon, never broken), attribution.
const PX = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
const FOODS = [
  'whey protein powder', 'flat white', 'Weet-Bix', 'mince on toast', 'protein bar', 'banana', 'scrambled eggs', 'pie (mince & cheese)',
  'L&P 330 ml', 'chicken rice broccoli', 'kumara', 'feijoa', 'sushi', 'apple', 'Greek yoghurt',
]
const DIR = process.env.SHOTS_DIR

function seed(page: import('@playwright/test').Page, withImageOn?: string) {
  const rows = FOODS.map((name, i) => ({
    id: `auto-${i}`, name, per100g: { kcal: 100 + i * 10, proteinG: 5, fatG: 3, carbsG: 12 }, usualGrams: 100, useCount: 20 - i,
    lastUsedAt: new Date().toISOString(), hourCounts: new Array(24).fill(0).map((_, h) => (h === new Date().getHours() ? 20 - i : 0)),
    updatedAt: new Date().toISOString(),
    ...(name === withImageOn ? { imageUrl: PX, imageCredit: 'Photo: Open Food Facts contributors, CC BY-SA' } : { imageChecked: true }),
  }))
  return page.addInitScript((v) => localStorage.setItem('nutryos.myFoods.v1', JSON.stringify(v)), rows)
}

test('15 My Foods chips each show an image or an icon, none broken; CC BY-SA credit is shown', async ({ app: page }, testInfo) => {
  await seed(page, 'banana')
  await openToday(page)
  const chips = page.getByTestId('my-food-chip')
  await expect(chips.first()).toBeVisible()
  expect(await chips.count()).toBeGreaterThanOrEqual(8)
  // Thumbs are loading="lazy": bring every chip into view first so off-screen images get their chance to load
  // (the glance tiles now sit above the chips on a phone). A still-broken image after that is a real failure.
  const n = await chips.count()
  for (let i = 0; i < n; i++) await chips.nth(i).scrollIntoViewIfNeeded()
  await expect
    .poll(() => page.evaluate(() => [...document.querySelectorAll('[data-testid="my-food-chip"] img')].every((im) => (im as HTMLImageElement).complete)), { timeout: 8000 })
    .toBe(true)
  // every thumb is either an <img> that decoded (naturalWidth > 0) or the bundled icon
  const bad = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="my-food-chip"]')].filter((c) => {
      const img = c.querySelector('img')
      if (img) return !(img.complete && img.naturalWidth > 0)
      return !c.querySelector('[data-testid="food-thumb-icon"]')
    }).length,
  )
  expect(bad).toBe(0)
  await expect(page.getByTestId('my-foods-chips')).toContainText('CC BY-SA') // credit visible whenever a CC BY-SA image shows
  if (DIR) {
    mkdirSync(DIR, { recursive: true })
    await page.screenshot({ path: `${DIR}/phase5-${testInfo.project.name}-chips.png` })
  }
})

test('a broken image URL falls back to the icon', async ({ app: page }) => {
  await seed(page)
  await page.addInitScript(() => {
    const rows = JSON.parse(localStorage.getItem('nutryos.myFoods.v1') || '[]')
    rows[0].imageUrl = 'http://localhost:9/nope.png'
    delete rows[0].imageChecked
    localStorage.setItem('nutryos.myFoods.v1', JSON.stringify(rows))
  })
  await openToday(page)
  const first = page.getByTestId('my-food-chip').first()
  await expect(first.getByTestId('food-thumb-icon')).toBeVisible()
})

test('re-logging a past food is exactly 1 tap, saves the usual portion, and bumps its count', async ({ app: page }) => {
  const saved = await mockMealSave(page)
  await installTapCounter(page)
  await seed(page)
  await openToday(page)
  const first = page.getByTestId('my-food-chip').first()
  const name = (await first.locator('span.truncate').innerText()).trim()
  await resetTaps(page)
  await first.click()
  await expect.poll(() => saved.length).toBe(1)
  expect(await readTaps(page)).toBe(1)
  const items = saved[0].items as Array<{ name: string; estimatedGrams: number; calories: number }>
  expect(items[0].name).toBe(name)
  expect(items[0].estimatedGrams).toBe(100)
  expect(items[0].calories).toBeGreaterThan(0)
  const count = await page.evaluate((n) => (JSON.parse(localStorage.getItem('nutryos.myFoods.v1') || '[]') as Array<{ name: string; useCount: number }>).find((f) => f.name === n)?.useCount, name)
  expect(count).toBe(21) // seeded 20, +1 for this log
})
