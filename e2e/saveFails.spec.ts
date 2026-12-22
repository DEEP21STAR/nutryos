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
