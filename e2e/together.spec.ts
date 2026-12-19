import { test, expect, openToday } from './fixtures'

test.use({ viewport: { width: 390, height: 844 } })

test('Together preview shows a three-plinth podium in rank order, all visible once settled', async ({ app: page }) => {
  await openToday(page)
  await page.getByRole('button', { name: 'Together' }).click()
  const plinths = page.getByTestId('podium-plinth')
  await expect(plinths).toHaveCount(3)
  await page.waitForTimeout(1500) // rise animation (0.8s + up to 0.24s stagger) has finished
  for (let i = 0; i < 3; i++) {
    await expect(plinths.nth(i)).toHaveText(String(i + 1))
    await expect(plinths.nth(i)).toHaveCSS('opacity', '1')
  }
  // First place is the tallest plinth.
  const h = await plinths.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))
  expect(h[0]).toBeGreaterThan(h[1])
  expect(h[1]).toBeGreaterThan(h[2])
})

test('Together: two columns on desktop (settings left, leaderboard right), single stacked column on phone', async ({ app: page }) => {
  await openToday(page)
  await page.getByRole('button', { name: 'Together' }).click()
  const pos = () =>
    page.evaluate(() => {
      const rect = (el: Element | null) => el?.getBoundingClientRect()
      const plinth = rect(document.querySelector('[data-testid="podium-plinth"]'))!
      const create = rect([...document.querySelectorAll('button')].find((b) => /create household/i.test(b.textContent ?? '')) ?? null)!
      return { plinthLeft: plinth.left, createLeft: create.left, createBottom: create.bottom, plinthTop: plinth.top, vw: window.innerWidth }
    })
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.waitForTimeout(300)
  const d = await pos()
  expect(d.plinthLeft).toBeGreaterThan(d.createLeft + 300) // leaderboard sits in the right column
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(300)
  const m = await pos()
  expect(Math.abs(m.plinthLeft - m.createLeft)).toBeLessThan(m.vw) // same single column…
  expect(m.plinthTop).toBeGreaterThan(m.createBottom) // …leaderboard below the household card
})

test('Progress: an empty week shows a hint over the Trends chart instead of bare axes', async ({ app: page }) => {
  await openToday(page)
  await page.getByRole('button', { name: 'Progress' }).click()
  await expect(page.getByTestId('trends-empty-hint')).toBeVisible()
  await expect(page.getByTestId('trends-empty-hint')).toHaveText('Log a meal to start your week')
})
