import { test, expect, openToday } from './fixtures'
import type { BrowserContext, Page } from '@playwright/test'

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }
async function threeMeals(context: BrowserContext) {
  const at = (m: number) => { const d = new Date(); d.setHours(0, 0, m, 0); return d.toISOString() }
  const rows = [['Porridge', 340], ['Chicken bowl', 620], ['Yoghurt', 180]].map(([name, calories], i) => ({
    id: `m${i}`, user_id: '00000000-0000-4000-8000-000000000001', photo_url: null, logged_at: at(i),
    items: [{ id: 'i', name, estimatedGrams: 200, calories, proteinG: 10, fatG: 5, carbsG: 20, source: 'curated' }],
  }))
  await context.route(/\/rest\/v1\/meals/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify(rows) }))
}
const point = async (page: Page, turn: number) => {
  const b = (await page.getByTestId('ring-hand').boundingBox())!
  return [b.x + b.width / 2 + Math.sin(turn * Math.PI * 2) * 118, b.y + b.height / 2 - Math.cos(turn * Math.PI * 2) * 118] as const
}

test('turning the ring back replays the day, and letting go returns to now', async ({ app: page, context }) => {
  await threeMeals(context)
  await openToday(page)
  const ring = page.locator('[data-tour="ring"]')
  await expect(ring).toContainText('1,140')
  await page.mouse.move(...(await point(page, 0.97)))
  await page.mouse.down()
  for (let t = 0.93; t > 0.34; t -= 0.05) await page.mouse.move(...(await point(page, t)))
  await expect(page.getByTestId('day-ring')).toContainText('Porridge')
  await expect(ring).toContainText('340')
  // past the start of the day it stops at nothing eaten, it does not wrap round
  for (let t = 0.3; t > -0.15; t -= 0.05) await page.mouse.move(...(await point(page, t)))
  await expect(page.getByTestId('day-ring')).toContainText('The day begins')
  await page.mouse.up()
  await expect(ring).toContainText('1,140', { timeout: 6000 })
  await expect(page.getByRole('button', { name: 'Replay my day' })).toBeVisible()
})

test('Replay my day plays every meal by itself and ends on the real total', async ({ app: page, context }) => {
  await threeMeals(context)
  await openToday(page)
  await page.getByRole('button', { name: 'Replay my day' }).click()
  for (const name of ['Porridge', 'Chicken bowl', 'Yoghurt']) await expect(page.getByTestId('day-ring')).toContainText(name)
  await expect(page.getByRole('button', { name: 'Replay my day' })).toBeVisible({ timeout: 5000 })
  await expect(page.locator('[data-tour="ring"]')).toContainText('1,140')
})

test('setup: the ruler fills nothing by itself, then agrees with the box both ways', async ({ app: page, context }) => {
  await context.route(/\/rest\/v1\/goals/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: r.request().headers().accept?.includes('object') ? 'null' : '[]' }))
  await page.goto('./')
  await page.getByRole('button', { name: 'Skip' }).click()
  const next = page.getByRole('button', { name: 'Continue' })
  await next.click(); await next.click()
  await page.getByRole('button', { name: 'Female', exact: true }).click()
  await next.click(); await next.click()
  const age = page.getByPlaceholder('Age')
  await page.waitForTimeout(400)
  await expect(age).toHaveValue('')
  await expect(next).toBeDisabled()
  const b = (await page.getByTestId('ruler').boundingBox())!
  await page.mouse.move(b.x + b.width / 2, b.y + 30); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2 - 55, b.y + 30, { steps: 5 }); await page.mouse.up()
  await expect(age).toHaveValue('40')
  await expect(next).toBeEnabled()
  await age.fill('62')
  await expect.poll(() => page.locator('.ruler').evaluate((e) => Math.round(e.scrollLeft / 11) + 13)).toBe(62)
  await expect(age).toHaveValue('62')
})

test('on a small phone the unit stays inside its box, the ring clears the buttons, and every tab label fits', async ({ app: page, context }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await openToday(page)
  const right = await page.locator('[data-tour="tabbar"] span').evaluateAll((els) => Math.max(...els.map((e) => e.getBoundingClientRect().right)))
  expect(right).toBeLessThanOrEqual(320)
  await context.route(/\/rest\/v1\/goals/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: r.request().headers().accept?.includes('object') ? 'null' : '[]' }))
  await page.reload()
  await page.getByRole('button', { name: 'Skip' }).click()
  const next = page.getByRole('button', { name: 'Continue' })
  await next.click(); await next.click()
  await page.getByRole('button', { name: 'Male', exact: true }).click()
  await next.click(); await next.click()
  const box = await page.getByPlaceholder('Age').evaluate((e) => ({ box: e.parentElement!.getBoundingClientRect().right, unit: e.nextElementSibling!.getBoundingClientRect().right }))
  expect(box.unit).toBeLessThan(box.box)
  const ring = (await page.getByTestId('setup-ring').boundingBox())!
  expect(ring.y + ring.height).toBeLessThanOrEqual((await next.boundingBox())!.y)
})
