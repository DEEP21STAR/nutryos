import { test, expect } from './fixtures'

const USER = '00000000-0000-4000-8000-000000000001'

test('leaving the app open overnight starts a fresh day (yesterday\'s food is not counted as today\'s)', async ({ app: page, context }) => {
  // The page clock moves; the fake backend answers from the same meal, filtered by the date the app asks for.
  // Animation off: the simulated clock would otherwise replay every frame, which takes longer than the test is allowed.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const lunch = new Date(); lunch.setHours(12, 0, 0, 0)
  await page.clock.install({ time: new Date(lunch.getTime() + 60 * 60_000) })
  const row = {
    id: 'm1', user_id: USER, photo_url: null, logged_at: lunch.toISOString(),
    items: [{ id: 'i1', name: 'Test lunch', estimatedGrams: 300, calories: 640, proteinG: 30, fatG: 20, carbsG: 70 }],
    total_calories: 640, total_protein_g: 30, total_fat_g: 20, total_carbs_g: 70,
  }
  await context.route(/\/rest\/v1\/meals/, (route) => {
    const since = /gte\.([^&]+)/.exec(decodeURIComponent(route.request().url()))?.[1] ?? ''
    const body = Date.parse(row.logged_at) >= Date.parse(since) ? [row] : []
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) })
  })
  await page.goto('./')
  await expect(async () => { // the greeting closes by itself when animation is off
    await page.clock.runFor(1000)
    await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible({ timeout: 200 })
  }).toPass({ timeout: 30_000 })
  await page.clock.runFor(3000)
  const left = page.getByText(/You have \d+ kcal left/)
  await expect(left).toContainText('1560')
  await page.clock.fastForward('14:00:00')
  await page.clock.runFor(35_000)
  await expect(left).toHaveCount(0)
  await expect(page.getByText(/Nothing logged yet/)).toBeVisible()
})
