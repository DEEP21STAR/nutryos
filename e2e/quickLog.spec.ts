import { test, expect, openToday } from './fixtures'
import type { BrowserContext } from '@playwright/test'

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }
/** Seven past meals; every meal the app saves is recorded. */
async function past(context: BrowserContext, slowMs = 0) {
  const saved: string[] = []
  const rows = ['Porridge', 'Chicken bowl', 'Yoghurt', 'Toast', 'Banana', 'Salad', 'Soup'].map((name, i) => ({
    id: `m${i}`, user_id: '00000000-0000-4000-8000-000000000001', photo_url: null, logged_at: new Date(Date.now() - (i + 1) * 86_400_000).toISOString(),
    items: [{ id: 'i', name, estimatedGrams: 200, calories: 300 + i, proteinG: 10, fatG: 5, carbsG: 20, source: 'curated' }],
  }))
  await context.route(/\/rest\/v1\/meals/, async (r) => {
    if (r.request().method() !== 'POST') return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify(rows) })
    const b = r.request().postDataJSON(); saved.push(b.items[0].name)
    if (slowMs) await new Promise((f) => setTimeout(f, slowMs))
    return r.fulfill({ status: 201, contentType: 'application/json', headers: CORS, body: JSON.stringify({ id: `n${saved.length}`, photo_url: null, logged_at: new Date().toISOString(), ...b }) })
  })
  return saved
}

test('Quick log: one tap or one Enter saves one meal, and an impatient double tap is still one', async ({ app: page, context }, info) => {
  const saved = await past(context, 500)
  await openToday(page)
  const chip = (n: RegExp) => page.getByRole('button', { name: n }).first()
  await chip(/Salad/).scrollIntoViewIfNeeded()
  if (info.project.name.startsWith('chromium')) await chip(/Salad/).tap(); else await chip(/Salad/).click()
  await page.waitForTimeout(1500)
  expect(saved).toEqual(['Salad'])
  await chip(/Soup/).focus(); await page.keyboard.press('Enter')
  await page.waitForTimeout(1500)
  expect(saved).toEqual(['Salad', 'Soup'])
  await chip(/Toast/).dblclick()
  await page.waitForTimeout(1500)
  expect(saved).toEqual(['Salad', 'Soup', 'Toast'])
})

test('Quick log: swiping the row saves nothing, and holding opens the edit screen instead', async ({ app: page, context }, info) => {
  const saved = await past(context)
  await openToday(page)
  const chip = page.getByRole('button', { name: /Yoghurt/ }).first()
  await chip.evaluate((e) => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(400) // clear of the tab bar
  if (info.project.name.startsWith('chromium')) {
    const y = (await chip.boundingBox())!.y + 20, c = await context.newCDPSession(page)
    // raw finger movement: Chromium's ready-made scroll gesture only sends a tap here
    await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 250, y }] })
    for (let k = 1; k <= 10; k++) { await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 250 - 15 * k, y }] }); await page.waitForTimeout(16) }
    await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await page.waitForTimeout(800)
    expect(saved).toEqual([])
    expect(await chip.evaluate((e) => e.parentElement!.scrollLeft)).toBeGreaterThan(50)
  }
  const toast = page.getByRole('button', { name: /Toast/ }).first()
  await toast.hover(); await page.mouse.down(); await page.waitForTimeout(650); await page.mouse.up()
  await expect(page.getByRole('heading', { name: 'Confirm meal' })).toBeVisible()
  expect(saved).toEqual([])
})
