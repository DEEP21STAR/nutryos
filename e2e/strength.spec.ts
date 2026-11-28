import { test, expect, openToday } from './fixtures'
import type { Page } from '@playwright/test'

/** Strength log, end to end in the real built app (mocked backend). */
async function logSet(page: Page, weight: string, reps: string) {
  await page.getByLabel('Weight (kg)').fill(weight)
  await page.getByLabel('Reps', { exact: true }).fill(reps)
  await page.getByRole('button', { name: 'Add set' }).click()
}

test('strength log: session, last time, record, persistence', async ({ app: page }) => {
  await openToday(page)
  await page.getByRole('button', { name: '+ Start a strength session' }).click()
  const sheet = page.getByRole('dialog', { name: 'Strength session' })
  await expect(sheet).toBeVisible()

  // first session: bench press 2 sets
  await page.getByLabel('Exercise').fill('Bench press')
  await expect(sheet.getByText('First time logging this exercise')).toBeVisible()
  await logSet(page, '60', '8')
  await logSet(page, '60', '8')
  await expect(sheet.getByText('Set 2: 60 kg × 8')).toBeVisible()
  // the rest timer started by itself after a set
  await expect(sheet.getByText(/^1:\d\d$/)).toBeVisible()

  // closing and reopening keeps the unfinished session (saved after every change)
  await page.getByRole('button', { name: 'Close' }).click()
  await page.reload()
  await openToday(page)
  await page.getByRole('button', { name: 'Resume session' }).click()
  await expect(sheet.getByText('Set 2: 60 kg × 8')).toBeVisible()

  await page.getByRole('button', { name: 'Finish' }).click()
  await expect(page.getByRole('dialog', { name: 'Session summary' })).toBeVisible()
  await expect(page.getByText('Volume kg')).toBeVisible()
  await expect(page.getByText(/No new records this time/)).toBeVisible() // nothing earlier to beat
  await page.getByRole('button', { name: 'Done' }).click()

  // second session: "last time" shows, a heavier set is a record
  await page.getByRole('button', { name: '+ Start a strength session' }).click()
  await page.getByLabel('Exercise').fill('bench press')
  await expect(sheet.getByText('Last time: 60×8, 60×8')).toBeVisible()
  await logSet(page, '65', '6')
  await page.getByRole('button', { name: 'Finish' }).click()
  await expect(page.getByText('New personal records')).toBeVisible()
  await expect(page.getByText(/Bench press: heaviest set 65 kg/)).toBeVisible()
  await page.screenshot({ path: 'test-results/e2e/strength-summary.png' })
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByText(/2 sets|1 set\b/).first()).toBeVisible()
})

test('strength log: bad numbers cannot be added', async ({ app: page }) => {
  await openToday(page)
  await page.getByRole('button', { name: '+ Start a strength session' }).click()
  await page.getByLabel('Exercise').fill('Squat')
  await page.getByLabel('Weight (kg)').fill('-5')
  await page.getByLabel('Reps', { exact: true }).fill('5')
  await expect(page.getByRole('button', { name: 'Add set' })).toBeDisabled()
  await page.getByLabel('Weight (kg)').fill('100')
  await page.getByLabel('Reps', { exact: true }).fill('0')
  await expect(page.getByRole('button', { name: 'Add set' })).toBeDisabled()
  await page.getByLabel('Reps', { exact: true }).fill('5')
  await expect(page.getByRole('button', { name: 'Add set' })).toBeEnabled()
})

test('strength log: save a routine, start it, "up next" follows what you log', async ({ app: page }) => {
  await openToday(page)
  await page.getByRole('button', { name: '+ Start a strength session' }).click()
  await page.getByLabel('Exercise').fill('Bench press')
  await logSet(page, '60', '8')
  await page.getByLabel('Exercise').fill('Barbell row')
  await logSet(page, '50', '10')
  await page.getByRole('button', { name: 'Finish' }).click()

  await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled()
  await page.getByLabel(/Save this session's exercises as a routine/).fill('Push day')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('status')).toContainText('Routine saved')
  await page.getByRole('button', { name: 'Done' }).click()

  await page.reload()
  await openToday(page)
  await page.getByRole('button', { name: 'Start: Push day' }).click()
  const next = page.getByLabel('Up next')
  await expect(next.getByRole('button', { name: 'Bench press' })).toBeVisible()
  await expect(next.getByRole('button', { name: 'Barbell row' })).toBeVisible()
  await next.getByRole('button', { name: 'Bench press' }).click()
  await expect(page.getByText('Last time: 60×8')).toBeVisible()
  await page.getByRole('button', { name: 'Add set' }).click() // pre-filled from last time
  await expect(next.getByRole('button', { name: 'Bench press' })).toHaveCount(0)
  await expect(next.getByRole('button', { name: 'Barbell row' })).toBeVisible()
})

test('body measurements: add, change vs previous, bad numbers refused', async ({ app: page }) => {
  await openToday(page)
  await page.getByRole('button', { name: /Progress/ }).click()
  const add = page.getByRole('button', { name: 'Add', exact: true })
  await page.getByLabel('Size (cm)').fill('5')
  await expect(add).toBeDisabled()
  await page.getByLabel('Size (cm)').fill('91')
  await page.getByLabel('Date').fill('2026-10-01')
  await add.click()
  await page.getByLabel('Size (cm)').fill('88.5')
  await page.getByLabel('Date').fill('2026-11-01')
  await add.click()
  await expect(page.getByText('88.5 cm').first()).toBeVisible()
  await expect(page.getByText('−2.5 cm')).toBeVisible()
  await page.reload()
  await openToday(page)
  await page.getByRole('button', { name: /Progress/ }).click()
  await expect(page.getByText('88.5 cm').first()).toBeVisible() // kept on this device
})

test('weight tracking works without the database weight table (kept on this device)', async ({ app: page }) => {
  // the database says the weight table does not exist (the real "migration not run" answer)
  await page.route('**/rest/v1/weight_logs*', (route) =>
    route.fulfill({ status: 404, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ code: 'PGRST205', message: 'Could not find the table public.weight_logs in the schema cache' }) }),
  )
  await openToday(page)
  await page.getByRole('button', { name: /Progress/ }).click()
  await expect(page.getByText(/Weights are kept on this device only/)).toBeVisible()
  await page.getByPlaceholder('Weight (kg)').fill('10')
  await page.getByRole('button', { name: 'Log weight' }).click()
  await expect(page.getByText('Enter a weight between 20 and 400 kg.')).toBeVisible()
  await page.getByPlaceholder('Weight (kg)').fill('80.4')
  await page.getByRole('button', { name: 'Log weight' }).click()
  await expect(page.getByLabel('Weight summary')).toContainText('80.4 kg')
  await page.reload()
  await openToday(page)
  await page.getByRole('button', { name: /Progress/ }).click()
  await expect(page.getByLabel('Weight summary')).toContainText('80.4 kg') // still there after a reload
})

test('progress photos: show as avatar, compare as avatar, setting remembered', async ({ app: page }) => {
  const fs = await import('node:fs')
  const path = await import('node:path')
  const dir = path.join(process.cwd(), 'e2e', 'fixtures', 'meals')
  const file = fs.readdirSync(dir).find((f) => /\.(jpe?g|png)$/i.test(f))!
  const bytes = fs.readFileSync(path.join(dir, file))
  const type = /png$/i.test(file) ? 'image/png' : 'image/jpeg'
  const cors = { 'access-control-allow-origin': '*' }
  const rows = [
    { id: 'p2', taken_at: '2026-11-20T08:00:00Z', weight_kg: 80, note: null, storage_path: 'u/p2.jpg', pose: 'front' },
    { id: 'p1', taken_at: '2026-10-01T08:00:00Z', weight_kg: 84, note: null, storage_path: 'u/p1.jpg', pose: 'front' },
  ]
  await page.route(/\.supabase\.co\/rest\/v1\/progress_photos/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(rows) }))
  await page.route(/\.supabase\.co\/storage\/v1\/object\/sign\//, (r) => {
    if (r.request().method() === 'GET') return r.fulfill({ status: 200, contentType: type, headers: cors, body: bytes })
    const p = new URL(r.request().url()).pathname.split('/object/sign/')[1]
    return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ signedURL: `/object/sign/${p}?token=t` }) })
  })
  await openToday(page)
  await page.getByRole('button', { name: /Progress/ }).click()
  const grid = page.locator('section', { hasText: 'Progress Photos' })
  await expect(grid.locator('img').first()).toBeVisible()
  const realSrc = await grid.locator('img').first().getAttribute('src')
  expect(realSrc).toMatch(/^https?:/)

  await page.getByRole('button', { name: 'Cartoon', exact: true }).click()
  await expect.poll(async () => (await grid.locator('img').first().getAttribute('src')) ?? '', { timeout: 15000 }).toMatch(/^blob:/)
  await page.getByRole('button', { name: 'Pixel', exact: true }).click()
  await expect.poll(async () => (await grid.locator('img').first().getAttribute('src')) ?? '', { timeout: 15000 }).toMatch(/^blob:/)

  // compare mode shows the avatar versions too
  await page.getByRole('button', { name: 'Compare', exact: true }).click()
  await grid.locator('button:has(img)').nth(0).click()
  await grid.locator('button:has(img)').nth(1).click()
  await expect(page.getByLabel('Comparison slider')).toBeVisible()
  await expect.poll(async () => (await page.locator('[aria-label="Comparison slider"]').locator('xpath=preceding-sibling::div[1]//img').first().getAttribute('src')) ?? '', { timeout: 15000 }).toMatch(/^blob:/)
  await page.screenshot({ path: 'test-results/e2e/avatar-compare.png' })

  // the choices are remembered, and "Photo" brings the real picture back
  await page.reload()
  await openToday(page)
  await page.getByRole('button', { name: /Progress/ }).click()
  await expect(page.getByRole('button', { name: 'Pixel', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByLabel('New photos are saved as').selectOption('toon')
  await expect(page.getByText(/never uploaded/)).toBeVisible()
  await page.getByRole('button', { name: 'Photo', exact: true }).click()
  await expect.poll(async () => (await page.locator('section', { hasText: 'Progress Photos' }).locator('img').first().getAttribute('src')) ?? '').toMatch(/^https?:/)
})

test('strength session can be counted toward calories burned (estimate, only on tap)', async ({ app: page }) => {
  await openToday(page)
  await page.getByRole('button', { name: '+ Start a strength session' }).click()
  await page.getByLabel('Exercise').fill('Squat')
  await logSet(page, '100', '5')
  await page.getByRole('button', { name: 'Finish' }).click()
  await expect(page.getByText(/Count this toward today's calories burned/)).toBeVisible()
  await page.getByLabel('Minutes').fill('30')
  await page.getByLabel('Your weight (kg)').fill('80')
  // weight training MET 5.0 x 80 kg x 0.5 h = 200 kcal
  await expect(page.getByRole('button', { name: 'Add 200 kcal' })).toBeEnabled()
  await page.getByLabel('Your weight (kg)').fill('10') // not a plausible weight
  await expect(page.getByRole('button', { name: 'Add', exact: true })).toBeDisabled()
  await page.getByLabel('Your weight (kg)').fill('80')
  await page.getByRole('button', { name: 'Add 200 kcal' }).click()
  await expect(page.getByRole('status').filter({ hasText: "Added 200 kcal to today's workouts." })).toBeVisible()
})

test('Settings: "judge portions by size" is off by default, switches on, and is remembered', async ({ app: page }) => {
  await openToday(page)
  await page.getByRole('button', { name: /menu/i }).first().click()
  const sw = page.getByTestId('portion-size-switch')
  await sw.scrollIntoViewIfNeeded()
  await expect(sw).not.toBeChecked()
  await sw.check()
  await expect(sw).toBeChecked()
  expect(await page.evaluate(() => localStorage.getItem('nutryos_photo_portion_mode'))).toBe('size')
  await page.reload()
  await openToday(page)
  await page.getByRole('button', { name: /menu/i }).first().click()
  const again = page.getByTestId('portion-size-switch')
  await again.scrollIntoViewIfNeeded()
  await expect(again).toBeChecked()
  await again.uncheck()
  expect(await page.evaluate(() => localStorage.getItem('nutryos_photo_portion_mode'))).toBe('grams')
})
