import { mkdirSync } from 'node:fs'
import { test, expect, openToday } from './fixtures'
import { typeAndSend } from './support/flows'
import type { Page } from '@playwright/test'

// Phase 6: private mode makes 0 requests to the AI function or Google, even with cloud AI opted in.
const SHOTS = process.env.SHOTS_DIR
const FOODS = ['whey protein powder', 'flat white', 'banana', 'zorbleflax', 'two scrambled eggs', 'chicken rice and broccoli']

function watch(page: Page) {
  const seen = { functionCalls: 0, google: 0, hosts: new Set<string>() }
  page.on('request', (r) => {
    const u = new URL(r.url())
    if (u.protocol === 'data:' || u.protocol === 'blob:') return
    seen.hosts.add(u.host)
    if (/\/functions\/v1\//.test(u.pathname)) seen.functionCalls++
    if (/generativelanguage\.googleapis\.com/.test(u.host)) seen.google++
  })
  return seen
}

test('private mode: 6 foods typed, 0 AI function calls, 0 Google requests, even though cloud AI was opted in', async ({ app: page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('nutryos.cloudAiOptIn.v1', 'true')
    localStorage.setItem('nutryos.privateMode.v1', 'true')
  })
  const seen = watch(page)
  for (const food of FOODS) {
    await typeAndSend(page, food)
    await expect(page.getByTestId('item-row').first()).toBeVisible()
    await page.reload()
  }
  expect(seen.functionCalls).toBe(0)
  expect(seen.google).toBe(0)
})

test('Settings shows the private-mode switch, the Gemini terms note, and the daily limit', async ({ app: page }, info) => {
  await openToday(page)
  await page.getByRole('button', { name: /menu/i }).first().click()
  const sw = page.getByTestId('private-mode-switch')
  await sw.scrollIntoViewIfNeeded()
  await expect(sw).not.toBeChecked()
  await sw.check()
  await expect(sw).toBeChecked()
  expect(await page.evaluate(() => localStorage.getItem('nutryos.privateMode.v1'))).toBe('true')
  await expect(page.getByText(/may be\s+read by people/)).toBeVisible()
  await expect(page.getByText(/AI estimates a day/)).toBeVisible()
  if (SHOTS) {
    mkdirSync(SHOTS, { recursive: true })
    await page.screenshot({ path: `${SHOTS}/phase6-${info.project.name}-settings.png` })
  }
})

test('control: with private mode OFF and cloud AI opted in, the same watcher does see the AI function call', async ({ app: page }) => {
  await page.addInitScript(() => localStorage.setItem('nutryos.cloudAiOptIn.v1', 'true'))
  const seen = watch(page)
  await typeAndSend(page, 'zorbleflax')
  await expect(page.getByTestId('item-row').first()).toBeVisible()
  await expect.poll(() => seen.functionCalls).toBeGreaterThan(0)
})
