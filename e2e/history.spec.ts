import { test, expect, openToday } from './fixtures'

// Badges and Together were once fed today's meals only, so a 9-day logger saw "1/7" and "1 days".
test('badges and the Together streak use the whole meal history, not just today', async ({ app: page, context }) => {
  const now = Date.now()
  const rows = Array.from({ length: 9 }, (_, d) => ({
    id: `m${d}`, user_id: '00000000-0000-4000-8000-000000000001', photo_url: null,
    logged_at: new Date(now - d * 864e5).toISOString(),
    items: [{ id: 'i', name: 'Porridge', estimatedGrams: 250, calories: 230, proteinG: 8, fatG: 5, carbsG: 38, source: 'curated' }],
  })).reverse()
  await context.route(/\/rest\/v1\/meals/, (r) => {
    const since = Date.parse(/logged_at=gte\.([^&]+)/.exec(decodeURIComponent(r.request().url()))?.[1] ?? '') || 0
    return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(rows.filter((m) => Date.parse(m.logged_at) >= since)) })
  })
  await openToday(page)
  const tabs = page.locator('[data-tour="tabbar"]')
  await tabs.getByRole('button', { name: 'Progress' }).click()
  const badge = page.locator('.ach-card', { hasText: '7-Day Streak' })
  await expect(badge).toContainText('Earned')
  await expect(page.locator('.ach-card', { hasText: '30-Day Streak' })).toContainText('9/30')
  await tabs.getByRole('button', { name: 'Together' }).click()
  await expect(page.getByText('9 days', { exact: true })).toBeVisible()
})
