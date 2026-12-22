import { test, expect, openToday } from './fixtures'
import type { BrowserContext, Page } from '@playwright/test'

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }
/** Records every goal the app saves. */
async function savedGoals(context: BrowserContext) {
  const saved: { calorie_goal: number }[] = []
  await context.route(/\/rest\/v1\/goals/, async (r) => {
    if (r.request().method() === 'POST') { saved.push(r.request().postDataJSON()); return r.fulfill({ status: 201, headers: CORS, body: '' }) }
    return r.fallback()
  })
  return saved
}
const plan = (page: Page) => page.addInitScript(() => localStorage.setItem('nutryos.plan.v1', JSON.stringify({ sex: 'male', age: 40, heightCm: 178, weightKg: 90, targetWeightKg: 80, activityLevel: 'moderate', goalRate: 0.5, savedOn: new Date().toISOString() })))
const kcal = async (page: Page) => Number((await page.getByTestId('pace-kcal').innerText()).replace(/\D/g, ''))
async function openPlan(page: Page) {
  await openToday(page)
  await page.getByRole('button', { name: /menu|settings/i }).first().click()
  await page.getByTestId('my-plan').getByRole('button', { name: 'Change my plan' }).click()
  await expect(page.getByText('Change my plan. Step 1 of 5')).toBeVisible()
}

test('Change my plan: old answers are filled in, the flag moves the plan, and it is saved once', async ({ app: page, context }) => {
  await plan(page)
  const saved = await savedGoals(context)
  await openPlan(page)
  const next = page.getByRole('button', { name: 'Continue' })
  await expect(page.getByPlaceholder('Weight')).toHaveValue('90')
  await next.click(); await next.click(); await next.click()
  const before = await kcal(page), date = await page.getByTestId('pace-date').innerText()
  const c = (await page.getByTestId('pace-chart').boundingBox())!
  await page.mouse.move(c.x + c.width * 0.5, c.y + c.height * 0.6); await page.mouse.down(); await page.mouse.move(c.x + c.width * 0.36, c.y + c.height * 0.6, { steps: 5 }); await page.mouse.up()
  expect(await kcal(page)).toBeLessThan(before)
  await expect(page.getByTestId('pace-date')).not.toHaveText(date)
  await page.getByRole('slider', { name: /Pace/ }).focus(); await page.keyboard.press('Home')
  await expect(page.getByText('0.1 kg a week')).toBeVisible()
  const chosen = await kcal(page)
  expect(chosen).toBeGreaterThan(before)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  expect(saved).toHaveLength(0)
  await next.click()
  await page.getByRole('button', { name: 'Use this plan' }).click()
  await expect(page.locator('[data-tour="ring"]')).toContainText(`of ${chosen} kcal`)
  expect(saved.map((g) => g.calorie_goal)).toEqual([chosen])
})

test('Cancel keeps the plan and saves nothing', async ({ app: page, context }) => {
  await plan(page)
  const saved = await savedGoals(context)
  await openPlan(page)
  const stored = await page.evaluate(() => localStorage.getItem('nutryos.plan.v1'))
  await page.getByPlaceholder('Weight').fill('70')
  await page.getByRole('button', { name: 'Cancel, keep my plan' }).click()
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
  expect(saved).toHaveLength(0)
  expect(await page.evaluate(() => localStorage.getItem('nutryos.plan.v1'))).toBe(stored)
})

test('a target below the healthy range gets a doctor note instead of a finish date', async ({ app: page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await plan(page)
  await openPlan(page)
  const next = page.getByRole('button', { name: 'Continue' })
  await next.click()
  await page.getByPlaceholder('Target weight').fill('55')
  await next.click(); await next.click()
  await expect(page.getByText(/below the healthy weight range/)).toBeVisible()
  await expect(page.getByTestId('pace-date')).toHaveText('Ask first')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})
