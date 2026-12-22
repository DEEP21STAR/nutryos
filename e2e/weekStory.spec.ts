import { test, expect, openToday } from './fixtures'
import type { BrowserContext } from '@playwright/test'

async function week(context: BrowserContext) {
  const rows = [3, 2, 1].map((ago, i) => {
    const at = new Date(); at.setDate(at.getDate() - ago); at.setHours(12, 0, 0, 0)
    return { id: `m${ago}`, user_id: '00000000-0000-4000-8000-000000000001', photo_url: null, logged_at: at.toISOString(),
      items: [{ id: 'i', name: 'Porridge', estimatedGrams: 250, calories: 1500 + i * 300, proteinG: 60, fatG: 5, carbsG: 38, source: 'curated' }] }
  })
  await context.route(/\/rest\/v1\/meals/, (r) => {
    const since = Date.parse(/logged_at=gte\.([^&]+)/.exec(decodeURIComponent(r.request().url()))?.[1] ?? '') || 0
    return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(rows.filter((m) => Date.parse(m.logged_at) >= since)) })
  })
}

test('Play my week: true numbers, only pages with data, keyboard and touch both work', async ({ app: page, context }) => {
  await week(context)
  await openToday(page)
  await page.locator('[data-tour="tabbar"]').getByRole('button', { name: 'Progress' }).click()
  await page.getByRole('button', { name: 'Play my week' }).click()
  const story = page.getByTestId('week-story')
  await expect(story).toContainText('3 of 7 days')
  await expect(story.locator('[data-page="water"]')).toHaveCount(0)
  await expect(story.locator('[data-page="training"]')).toHaveCount(0)
  await expect(story.getByRole('button', { name: 'Back' })).toBeDisabled()
  await page.keyboard.press('ArrowRight')
  const energy = story.locator('[data-page="energy"]')
  await expect(energy).toHaveClass(/here/)
  await expect(energy).toContainText('1,800 kcal')
  await page.waitForTimeout(500)
  await energy.locator('.ws-bars button').nth(5).click() // yesterday
  await expect(energy).toContainText('2,100 kcal')
  await story.getByRole('button', { name: 'Next' }).click()
  await expect(story.locator('[data-page="protein"]')).toHaveClass(/here/)
  await expect(story).toContainText('Porridge, 3 times')
  await page.waitForTimeout(500)
  await story.getByRole('button', { name: 'Next' }).click()
  await expect(story.locator('[data-page="next"]')).toHaveClass(/here/)
  await page.keyboard.press('Escape')
  await expect(story).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Play my week' })).toBeVisible()
})

test('Sounds: Off means the app never starts audio, and it is remembered', async ({ app: page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { audioStarted: number }
    w.audioStarted = 0
    const start = AudioScheduledSourceNode.prototype.start
    AudioScheduledSourceNode.prototype.start = function (...a: [number?]) { w.audioStarted++; return start.apply(this, a) }
  })
  await openToday(page)
  const started = () => page.evaluate(() => (window as unknown as { audioStarted: number }).audioStarted)
  await page.getByRole('button', { name: /Settings/ }).click()
  const group = page.getByRole('group', { name: 'Sounds' })
  await group.getByRole('button', { name: 'Off' }).click()
  await page.reload()
  await page.getByRole('button', { name: 'Skip' }).click()
  await page.getByRole('button', { name: /Settings/ }).click()
  await expect(group.getByRole('button', { name: 'Off' })).toHaveAttribute('aria-pressed', 'true')
  expect(await started()).toBe(0)
  await group.getByRole('button', { name: 'On', exact: true }).click()
  expect(await started()).toBeGreaterThan(0)
})
