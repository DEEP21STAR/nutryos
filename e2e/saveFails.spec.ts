import { test, expect, openToday } from './fixtures'
import { typeAndSend } from './support/flows'

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }

test('a meal that cannot be saved stays on screen with its edits, and saves once on the second try', async ({ app: page, context }) => {
  let down = true
  const saved: { items: { name: string; estimatedGrams: number }[] }[] = []
  await context.route(/\/rest\/v1\/meals/, (r) => {
    if (r.request().method() !== 'POST') return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: '[]' })
    if (down) return r.abort('internetdisconnected')
    const b = r.request().postDataJSON(); saved.push(b)
    return r.fulfill({ status: 201, contentType: 'application/json', headers: CORS, body: JSON.stringify({ id: 'n1', photo_url: null, logged_at: new Date().toISOString(), ...b }) })
  })
  await typeAndSend(page, 'one banana')
  const grams = page.getByTestId('portion-input').first()
  await grams.fill('155'); await grams.blur()
  const kcal = await page.getByLabel('Kcal', { exact: true }).first().inputValue()
  const log = page.getByRole('button', { name: 'Log this meal' })
  await log.click()

  await expect(page.getByTestId('save-problem')).toContainText('Your meal is still here', { timeout: 20_000 })
  await expect(page.getByTestId('save-problem')).toBeInViewport()
  await expect(grams).toHaveValue('155')
  await expect(page.getByLabel('Kcal', { exact: true }).first()).toHaveValue(kcal)
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT })

  down = false
  await log.click()
  await expect(page.getByRole('heading', { name: 'Confirm meal' })).toBeHidden()
  await expect.poll(() => saved.length).toBe(1)
  expect(saved[0].items.map((i) => i.estimatedGrams)).toEqual([155])
})

test('a Quick log that cannot be saved says so where it can be seen, and works on the next tap', async ({ app: page, context }) => {
  let down = true
  const saved: string[] = []
  const row = { id: 'm1', user_id: '00000000-0000-4000-8000-000000000001', photo_url: null, logged_at: new Date(Date.now() - 86_400_000).toISOString(), items: [{ id: 'i', name: 'Porridge', estimatedGrams: 200, calories: 300, proteinG: 10, fatG: 5, carbsG: 20, source: 'curated' }] }
  await context.route(/\/rest\/v1\/meals/, (r) => {
    if (r.request().method() !== 'POST') return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify([row]) })
    if (down) return r.abort('internetdisconnected')
    const b = r.request().postDataJSON(); saved.push(b.items[0].name)
    return r.fulfill({ status: 201, contentType: 'application/json', headers: CORS, body: JSON.stringify({ id: 'n1', photo_url: null, logged_at: new Date().toISOString(), ...b }) })
  })
  await openToday(page)
  const chip = page.getByRole('button', { name: /^Porridge.*kcal/ }).first()
  await chip.click()
  const note = page.getByText('No connection, so that meal was not saved. Please try again.')
  await expect(note).toBeInViewport({ timeout: 20_000 })
  down = false
  await chip.click()
  await expect.poll(() => saved).toEqual(['Porridge'])
  await expect(note).toBeHidden()
})

/** A small stand-in for the meals table that refuses a repeated id, as the real one does. The first reply can be lost after the row is stored. */
test('a reply lost after the meal was stored never makes a second copy, and an edit before the retry is kept', async ({ app: page, context }) => {
  type Row = { id: string; items: { name: string; estimatedGrams: number }[] }
  const table = new Map<string, Row>()
  let loseReply = true, n = 0
  await context.route(/\/rest\/v1\/meals/, async (r) => {
    const q = r.request(), send = (status: number, body: unknown) => r.fulfill({ status, contentType: 'application/json', headers: CORS, body: JSON.stringify(body) })
    if (q.method() === 'PATCH') {
      const id = /id=eq\.([^&]+)/.exec(q.url())![1], row = { ...table.get(id)!, ...q.postDataJSON() }
      table.set(id, row); return send(200, row)
    }
    if (q.method() !== 'POST') return send(200, [])
    const b = q.postDataJSON(), id = b.id ?? `made-${++n}`
    if (table.has(id)) return send(409, { code: '23505', message: 'duplicate key value violates unique constraint "meals_pkey"' })
    const row = { photo_url: null, logged_at: new Date().toISOString(), ...b, id }
    table.set(id, row)
    if (loseReply) { loseReply = false; return r.abort('connectionreset') }
    return send(201, row)
  })
  await typeAndSend(page, 'one banana')
  const log = page.getByRole('button', { name: 'Log this meal' })
  await log.click()
  await expect(page.getByTestId('save-problem')).toBeVisible({ timeout: 20_000 })
  expect(table.size).toBe(1)
  const grams = page.getByTestId('portion-input').first()
  await grams.fill('155'); await grams.blur()
  await log.click()
  await expect(page.getByRole('heading', { name: 'Confirm meal' })).toBeHidden()
  await page.waitForTimeout(800)
  expect([...table.values()].map((m) => m.items[0].estimatedGrams)).toEqual([155])

  // the next meal is a new one, not an update of the last
  await page.locator('[data-tour="orb"] button').click({ force: true })
  await page.getByRole('button', { name: 'Type it', exact: true }).click()
  await page.getByRole('textbox').fill('one banana')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await log.click()
  await expect.poll(() => table.size, { timeout: 20_000 }).toBe(2)
})
