import { test, expect, openToday } from './fixtures'

test('weekly review: with no logged meals it says there is not enough data, and gives one suggestion', async ({ app: page }) => {
  await openToday(page)
  await page.getByRole('button', { name: /Progress/ }).click()
  const card = page.getByTestId('weekly-review')
  await expect(card).toBeVisible()
  await expect(card.getByTestId('weekly-review-headline')).toContainText(/not enough logged days/i)
  await expect(card).toContainText('One thing to try')
})
