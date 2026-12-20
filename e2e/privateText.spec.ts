import { mkdirSync } from 'node:fs'
import { test, expect } from './fixtures'
import { openTypeIt, typeAndSend } from './support/flows'
import type { Page } from '@playwright/test'

/**
 * Private text path, NOTHING on the parse path mocked: the identify-food edge function and every
 * non-local host are refused, so any attempt to reach them is counted. Both engines.
 */
const SHOTS = process.env.SHOTS_DIR
const engine = (name: string) => (name.startsWith('chromium') ? 'chromium' : 'firefox')

function watch(page: Page) {
  const seen = { functionCalls: 0, hosts: new Set<string>(), localhostOllama: 0 }
  page.on('request', (r) => {
    const u = new URL(r.url())
    if (u.protocol === 'data:' || u.protocol === 'blob:') return
    seen.hosts.add(u.host)
    if (/\/functions\/v1\//.test(u.pathname)) seen.functionCalls++
    if (u.port === '11434' || u.hostname === 'localhost') seen.localhostOllama++
  })
  return seen
}

test('"Type it" is a visible entry in the capture sheet', async ({ app: page }) => {
  await openTypeIt(page)
  await expect(page.getByRole('textbox')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeVisible()
})

test('zorbleflax ends at "Needs numbers" with a working manual path, no AI chat, no network', async ({ app: page }, info) => {
  const seen = watch(page)
  await typeAndSend(page, 'zorbleflax')

  await expect(page.getByTestId('needs-numbers')).toHaveCount(1)
  await expect(page.getByTestId('source-badge')).toHaveText('Needs numbers')
  const log = page.getByRole('button', { name: 'Log this meal' })
  await expect(log).toBeDisabled()
  // Manual entry works: type kcal and the item becomes loggable.
  await page.getByLabel('Kcal', { exact: true }).fill('150')
  await expect(log).toBeEnabled()
  await expect(page.getByTestId('needs-numbers')).toHaveCount(0)

  expect(seen.functionCalls).toBe(0) // no Supabase/Gemini parse
  expect(seen.localhostOllama).toBe(0) // no localhost / Ollama probe
  // Allowed: the app itself, Supabase (auth/data, never the parse), Open Food Facts (resolution step 3,
  // sends only the food name). fonts.googleapis.com is the known Phase 6 self-hosting item (addendum 9).
  const allowed = /^(127\.0\.0\.1:\d+|[a-z0-9]+\.supabase\.co|world\.openfoodfacts\.org|fonts\.googleapis\.com|fonts\.gstatic\.com)$/
  expect([...seen.hosts].filter((h) => !allowed.test(h))).toEqual([])
  expect([...seen.hosts].filter((h) => /generativelanguage|googleapis\.com$/.test(h) && !/^fonts\./.test(h))).toEqual([]) // no Gemini

  if (SHOTS) {
    mkdirSync(SHOTS, { recursive: true })
    await page.waitForTimeout(300)
    await page.screenshot({ path: `${SHOTS}/nutryos_p2_${engine(info.project.name)}_zorbleflax_manual.png` })
  }
})

test('zorbleflax: the "Log with 0 for this item" escape hatch is enabled', async ({ app: page }) => {
  await typeAndSend(page, 'zorbleflax')
  const zero = page.getByRole('button', { name: 'Log with 0 for this item' })
  await expect(zero).toBeEnabled()
  await zero.click()
  await page.getByRole('button', { name: 'Log with 0', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Log this meal' })).toBeEnabled()
})

test('the example sentence parses to four items with table grams, offline of any AI', async ({ app: page }) => {
  const seen = watch(page)
  await typeAndSend(page, 'two scrambled eggs, a flat white and 30 grams of whey protein powder, half a banana')
  const names = await page.locator('input[placeholder="Food name"]').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value))
  expect(names).toHaveLength(4)
  const grams = await page.getByTestId('portion-input').evaluateAll((els) => els.map((e) => Number((e as HTMLInputElement).value)))
  expect(grams).toEqual([120, 220, 30, 60])
  await expect(page.getByTestId('needs-numbers')).toHaveCount(0)
  expect(seen.functionCalls).toBe(0)
  expect(seen.localhostOllama).toBe(0)
})

test('text the parser cannot read stays in the box with a note (no chat) and "Add by hand"', async ({ app: page }) => {
  const seen = watch(page)
  await openTypeIt(page)
  await page.getByRole('textbox').fill('um okay so')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByTestId('parse-note')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add by hand' })).toBeEnabled()
  expect(seen.functionCalls).toBe(0)
})

test("Subway order (Deep's real voice phrase) resolves to Subway's own numbers on the confirm screen, offline, no AI", async ({ app: page }, info) => {
  const seen = watch(page)
  await typeAndSend(page, 'Subway Footlong Chicken Classic Double Meat on the Italian Herbs Bread')

  await expect(page.getByRole('heading', { name: 'Confirm meal' })).toBeVisible()
  // One row, named as a Subway footlong, with real numbers and a provenance badge: not "Needs numbers".
  await expect(page.getByTestId('needs-numbers')).toHaveCount(0)
  await expect(page.getByText('Subway Footlong Chicken Classic, double meat').first()).toBeVisible()
  await expect(page.getByText('1214').first()).toBeVisible() // 2*481 + 2*126 kcal, from Subway NZ's Oct 2025 table
  await expect(page.getByTestId('source-badge')).toContainText('Subway NZ official')
  // Its weights are Subway's printed values, so the generic "guessed from a photo" range must not appear.
  await expect(page.getByText('weights guessed from a photo')).toHaveCount(0)
  await expect(page.getByTestId('portion-note')).toHaveCount(0) // and it is not judged as a "piece of meat"
  await expect(page.getByRole('button', { name: 'Log this meal' })).toBeEnabled()
  expect(seen.functionCalls).toBe(0) // resolved on-device: nothing sent to the cloud AI
  if (SHOTS) {
    mkdirSync(SHOTS, { recursive: true })
    await page.screenshot({ path: `${SHOTS}/subway_confirm_${engine(info.project.name)}.png` })
  }
})

test('a typed/voice meal has no photo scrim over its panel (it drew a black band in the light theme)', async ({ app: page }) => {
  await typeAndSend(page, 'two eggs')
  await expect(page.getByRole('heading', { name: 'Confirm meal' })).toBeVisible()
  await expect(page.getByTestId('photo-scrim')).toHaveCount(0)
  // With no photo involved, the range note must not claim weights were guessed from one.
  await expect(page.getByTestId('range-note')).toContainText('typical serving sizes')
  await expect(page.getByText('guessed from a photo')).toHaveCount(0)
})

test("Domino's order: 2 slices resolve to the official per-slice numbers with a Domino's badge, offline, no AI", async ({ app: page }) => {
  const seen = watch(page)
  await typeAndSend(page, "two slices of Dominos pepperoni")
  await expect(page.getByRole('heading', { name: 'Confirm meal' })).toBeVisible()
  await expect(page.getByTestId('needs-numbers')).toHaveCount(0)
  await expect(page.getByTestId('source-badge')).toContainText("Domino's NZ official")
  await expect(page.getByText('guessed from a photo')).toHaveCount(0)
  expect(seen.functionCalls).toBe(0)
})

test('a partial match says what you said and what it found, so a stand-in is never silent ("pineapple lump" is not pineapple)', async ({ app: page }) => {
  const seen = watch(page)
  await typeAndSend(page, 'a pineapple lump')
  await expect(page.getByRole('heading', { name: 'Confirm meal' })).toBeVisible()
  await expect(page.getByText('you said "pineapple lump"').first()).toBeVisible()
  // A way out: estimate what was SAID. It asks consent first, and nothing is sent until the user chooses.
  const offer = page.getByRole('button', { name: 'Estimate "pineapple lump" with AI' })
  await expect(offer).toBeVisible()
  await offer.click()
  await expect(page.getByRole('button', { name: 'Allow once', exact: true })).toBeVisible()
  expect(seen.functionCalls).toBe(0)
})

test('"a bottle of L&P" reaches the confirm screen as its own item with a way to add numbers (it used to vanish)', async ({ app: page }) => {
  await typeAndSend(page, 'a bottle of L&P')
  await expect(page.getByRole('heading', { name: 'Confirm meal' })).toBeVisible()
  await expect(page.locator('input[value="l&p"]').first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Estimate with AI' }).first()).toBeVisible()
})

test("Deep's meal: three lamb cutlets with potato mash resolves from the databases, and Fix it can re-read a fresh description", async ({ app: page }) => {
  await typeAndSend(page, 'lamb loin chop and potato') // two items, like the real meal
  // typed as a Fix it (not a correction): the phone cannot apply it, so it offers to read it as the meal
  const box = page.getByTestId('fixit-input')
  if (!(await box.isVisible())) await page.getByTestId('fixit-toggle').click()
  await box.fill('Three lamb cutlets with potato mash')
  await page.getByTestId('fixit-submit').click()
  await expect(page.getByTestId('fixit-unhandled')).toBeVisible()
  await page.getByTestId('fixit-reread').click()
  await expect(page.getByTestId('fixit-summary')).toContainText('Replaced the meal with')
  await expect(page.locator('input[value="Lamb cutlet, grilled"]')).toBeVisible()
  await expect(page.locator('input[value="Mashed potato"]')).toBeVisible()
  await expect(page.getByText(/AFCD F004918/)).toBeVisible() // the national-database record is shown
  await expect(page.getByText(/USDA SR Legacy 168555/)).toBeVisible()
})
