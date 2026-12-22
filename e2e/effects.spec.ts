import { test, expect, openToday } from './fixtures'
import { mockMealSave } from './support/capture'

const ml = (app: import('@playwright/test').Page) => app.getByRole('progressbar', { name: 'Water today' })

test('liquid water: buttons add, Undo takes it back, holding the glass pours a real amount', async ({ app }) => {
  await openToday(app)
  await ml(app).scrollIntoViewIfNeeded()
  await app.getByRole('button', { name: /\+Bottle/ }).click()
  await expect(ml(app)).toHaveAttribute('aria-valuenow', '500')
  await app.getByRole('button', { name: 'Undo 500 ml' }).click()
  await expect(ml(app)).toHaveAttribute('aria-valuenow', '0')
  const b = (await app.getByTestId('liquid-glass').boundingBox())!
  await app.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
  await app.mouse.down()
  await expect(app.getByText(/Pouring \d+ ml/)).toBeVisible()
  await app.waitForTimeout(900)
  await app.mouse.up()
  await expect(app.getByRole('button', { name: /Undo \d+ ml/ })).toBeVisible()
  const poured = Number(await ml(app).getAttribute('aria-valuenow'))
  expect(poured).toBeGreaterThan(0)
  expect(poured % 10).toBe(0)
  expect(await app.evaluate(() => JSON.parse(localStorage.getItem('nutrios.water.v1')!).ml)).toBe(poured)
})

test('tipping the glass or a quick tap adds nothing', async ({ app }) => {
  await openToday(app)
  await ml(app).scrollIntoViewIfNeeded()
  const b = (await app.getByTestId('liquid-glass').boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height / 2
  await app.mouse.click(x, y)
  await app.mouse.move(x, y); await app.mouse.down(); await app.mouse.move(x + 40, y, { steps: 4 })
  await app.waitForTimeout(500)
  await app.mouse.up()
  await expect(ml(app)).toHaveAttribute('aria-valuenow', '0')
})

test('a logged meal is stamped, never blocks the screen, cleans up, and the ring shows the real total', async ({ app }) => {
  const errors: string[] = []
  app.on('pageerror', (e) => errors.push(e.message))
  await mockMealSave(app)
  await openToday(app)
  await app.getByRole('button', { name: '+ Log a meal' }).click()
  await app.getByRole('button', { name: /type it/i }).first().click()
  await app.getByRole('textbox').first().fill('chicken breast 200g')
  await app.getByRole('button', { name: 'Send', exact: true }).click()
  await app.getByRole('button', { name: 'Log this meal' }).click()
  const light = app.locator('#meal-light')
  await expect(light).toHaveCount(1)
  await expect(light).toHaveCSS('pointer-events', 'none')
  await expect(light).toHaveCount(0, { timeout: 8000 })
  const kcal = /(\d+) kcal/.exec(await app.locator('[data-tour="timeline"]').innerText())![1]
  expect(Number(kcal)).toBeGreaterThan(200)
  await expect(app.locator('[data-tour="ring"]')).toContainText(new RegExp(`^${kcal}`))
  expect(errors).toEqual([])
})

test('Classic effects bring back the original glass and no meal light', async ({ app }) => {
  await openToday(app)
  await app.getByRole('button', { name: /menu/i }).click()
  await app.getByRole('group', { name: 'Effects' }).getByRole('button', { name: 'classic' }).click()
  await app.getByRole('button', { name: 'Close' }).first().click()
  await expect(app.locator('.wg-level')).toHaveCount(1)
  await expect(app.getByTestId('liquid-glass')).toHaveCount(0)
})
