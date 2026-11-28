import { test, expect, openToday } from './fixtures'

// The thank-you ask: never for a new user; after the first week and 5+ days of use it shows once, links to the shared coffee page, and "Not now" is remembered.
const pad = (n: number) => String(n).padStart(2, '0')
const iso = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const seed = (app: import('@playwright/test').Page, mem: string | null, days: string[]) => app.addInitScript(([m, d]) => { try { if (!sessionStorage.getItem('seeded')) { if (m) localStorage.setItem('nutryos:support:v1', m); localStorage.setItem('nutryos:active-days:v1', d); sessionStorage.setItem('seeded', '1') } } catch { /* ignore */ } }, [mem, JSON.stringify(days)] as const)
const earned = () => JSON.stringify({ firstSeen: iso(10), lastAsked: null, dismissals: 0, supported: null })

test('a new user is never asked', async ({ app }) => {
  await seed(app, null, [])
  await openToday(app)
  await app.waitForTimeout(800)
  await expect(app.getByTestId('support-nudge')).toHaveCount(0)
})

test('after the first week and 5+ days of use it shows once, with the shared coffee link and tap-sized controls', async ({ app }) => {
  await seed(app, earned(), [iso(9), iso(7), iso(5), iso(3), iso(1)])
  await openToday(app)
  const strip = app.getByTestId('support-nudge')
  await strip.scrollIntoViewIfNeeded()
  await expect(strip).toBeVisible()
  await expect(strip.getByRole('link', { name: /Buy me a coffee/ })).toHaveAttribute('href', 'https://buymeacoffee.com/nutryos')
  for (const el of [...(await strip.getByRole('button').all()), ...(await strip.getByRole('link').all())]) expect((await el.boundingBox())!.height).toBeGreaterThanOrEqual(44)
})

test('"Not now" hides it and it stays hidden after a reload', async ({ app }) => {
  await seed(app, earned(), [iso(9), iso(7), iso(5), iso(3), iso(1)])
  await openToday(app)
  await app.getByTestId('support-nudge').getByRole('button', { name: 'Not now' }).click()
  await expect(app.getByTestId('support-nudge')).toHaveCount(0)
  await app.reload()
  await app.getByRole('button', { name: 'Skip' }).click().catch(() => {})
  await expect(app.getByRole('heading', { name: 'Today' })).toBeVisible()
  await app.waitForTimeout(600)
  await expect(app.getByTestId('support-nudge')).toHaveCount(0)
  expect(JSON.parse(await app.evaluate(() => localStorage.getItem('nutryos:support:v1') || '{}')).dismissals).toBe(1)
})

test('not enough days of use means no ask, even after the first week', async ({ app }) => {
  await seed(app, earned(), [iso(2), iso(1)])
  await openToday(app)
  await app.waitForTimeout(600)
  await expect(app.getByTestId('support-nudge')).toHaveCount(0)
})
