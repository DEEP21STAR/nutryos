import { test, expect, openToday } from './fixtures'
import type { BrowserContext } from '@playwright/test'

async function days(context: BrowserContext, n: number) {
  const rows = Array.from({ length: n }, (_, d) => ({
    id: `m${d}`, user_id: '00000000-0000-4000-8000-000000000001', photo_url: null,
    logged_at: new Date(Date.now() - d * 864e5).toISOString(),
    items: [{ id: 'i', name: 'Porridge', estimatedGrams: 250, calories: 230, proteinG: 8, fatG: 5, carbsG: 38, source: 'curated' }],
  })).reverse()
  await context.route(/\/rest\/v1\/meals/, (r) => {
    const since = Date.parse(/logged_at=gte\.([^&]+)/.exec(decodeURIComponent(r.request().url()))?.[1] ?? '') || 0
    return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(rows.filter((m) => Date.parse(m.logged_at) >= since)) })
  })
}

test('the plant has one leaf for each day in the streak, and is not there in Classic', async ({ app: page, context }) => {
  await days(context, 9)
  await openToday(page)
  const progress = page.locator('[data-tour="tabbar"]').getByRole('button', { name: 'Progress' })
  await progress.click()
  const plant = page.getByTestId('streak-plant')
  await expect(plant).toHaveAttribute('data-leaves', '9')
  await expect(plant).toHaveAttribute('data-flowers', '1')
  await expect(plant).toContainText('21 more days until the next flower')
  await page.evaluate(() => { localStorage.setItem('nutryos.effects.v1', 'classic'); window.dispatchEvent(new Event('nutryos-effects')) })
  await expect(plant).toHaveCount(0)
})

test('one new badge arrives wrapped, stays wrapped after a reload, and opens with a tap', async ({ app: page, context }) => {
  await days(context, 2)
  await openToday(page)
  const progress = page.locator('[data-tour="tabbar"]').getByRole('button', { name: 'Progress' })
  await progress.click()
  const gift = page.getByRole('button', { name: /New badge/ })
  await expect(gift).toHaveCount(1)
  await page.reload()
  await page.getByRole('button', { name: 'Skip' }).click().catch(() => {})
  await progress.click()
  await gift.click()
  await expect(gift).toHaveCount(0)
  await expect(page.locator('.ach-card', { hasText: 'First Bite' })).toContainText('Earned')
})
