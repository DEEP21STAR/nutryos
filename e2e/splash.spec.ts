import { test as base, expect } from '@playwright/test'
import { blockRealtime, mockBackend } from './support/mockSupabase'

const test = base.extend({})

test.beforeEach(async ({ page, context }) => {
  await mockBackend(context)
  await blockRealtime(page)
})

test('greeting splash shows the greeting and has no progress dashes', async ({ page }) => {
  // First run (no intro-seen flag) is the case where the dashes used to appear under the greeting.
  await page.addInitScript(() => {
    try {
      localStorage.clear()
      localStorage.setItem('nutryos.introStyle.v1', 'classic')
    } catch {
      /* ignore */
    }
    // The greeting is only held for 1.6 s, so the page itself watches every frame of it.
    const seen = { full: 0, dashes: 0 }
    Object.assign(window, { splashSeen: seen })
    const look = () => {
      const g = document.querySelector('[data-testid="splash-greeting"]')
      if (g && getComputedStyle(g).opacity === '1') {
        seen.full++
        seen.dashes = Math.max(seen.dashes, document.querySelectorAll('[data-testid="splash-progress-dash"]').length)
      }
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
  await page.goto('./')
  const greeting = page.getByTestId('splash-greeting')
  await expect(greeting).toContainText(/Good (Morning|Afternoon|Evening)/)
  await expect(greeting).toHaveCSS('opacity', '0', { timeout: 15_000 }) // held, then gone
  const seen = await page.evaluate(() => (window as unknown as { splashSeen: { full: number; dashes: number } }).splashSeen)
  expect(seen.full).toBeGreaterThan(3)
  expect(seen.dashes).toBe(0)
})

test('category tour (first run) still shows its six progress dashes after the greeting', async ({ page }) => {
  await page.addInitScript(() => {
    try {
      localStorage.clear()
      localStorage.setItem('nutryos.introStyle.v1', 'classic')
    } catch {
      /* ignore */
    }
  })
  await page.goto('./')
  await expect(page.getByTestId('splash-progress-dash')).toHaveCount(6, { timeout: 8000 })
})

test('splash aurora backdrop is decorative: present, non-interactive, and never blocks Skip', async ({ page }) => {
  await page.addInitScript(() => {
    try {
      localStorage.clear()
      localStorage.setItem('nutryos.introStyle.v1', 'classic')
    } catch {
      /* ignore */
    }
  })
  await page.goto('./')
  const aurora = page.getByTestId('splash-aurora')
  await expect(aurora).toHaveCount(1)
  await expect(aurora).toHaveAttribute('aria-hidden', 'true')
  // The shader reads this element's centre as the shockwave origin; without it the waves fall back
  // to the screen centre, which sits visibly off the logo ring.
  await expect(page.locator('[data-splash-anchor]')).toHaveCount(1)
  await expect(aurora).toHaveCSS('pointer-events', 'none')
  // The canvas sits behind the Skip button: tapping Skip must still dismiss the splash.
  await page.getByRole('button', { name: 'Skip' }).click()
  await expect(page.getByTestId('splash-greeting')).toHaveCount(0, { timeout: 5000 })
})

for (const width of [320, 390]) {
  test(`splash tagline keeps a side margin at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.addInitScript(() => {
      try {
        localStorage.clear()
        localStorage.setItem('nutryos.introStyle.v1', 'classic')
      } catch {
        /* ignore */
      }
    })
    await page.goto('./')
    const tagline = page.getByTestId('splash-tagline')
    await expect(tagline).toHaveCount(1)
    const box = await tagline.evaluate((el) => {
      const words = [...el.querySelectorAll('span')].map((s) => s.getBoundingClientRect())
      return {
        left: Math.min(...words.map((w) => w.left)),
        right: Math.max(...words.map((w) => w.right)),
        vw: window.innerWidth,
      }
    })
    // Regression: at 390px the old styling made the row ~386px wide, touching both screen edges.
    expect(box.left).toBeGreaterThanOrEqual(16)
    expect(box.right).toBeLessThanOrEqual(box.vw - 16)
  })
}

test('the intro stays a dark stage in the light theme (greeting must not vanish on a pale background)', async ({ page }) => {
  await page.addInitScript(() => {
    try {
      localStorage.clear()
      localStorage.setItem('nutryos.introStyle.v1', 'classic')
      localStorage.setItem('nutrios.theme.v1', 'light')
    } catch {
      /* ignore */
    }
  })
  await page.goto('./')
  await expect(page.getByTestId('splash-greeting')).toBeVisible()
  const bg = await page.getByTestId('splash-greeting').evaluate((el) => {
    let n: HTMLElement | null = el as HTMLElement
    while (n && n.parentElement) {
      const c = getComputedStyle(n).backgroundColor
      if (c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') return c
      n = n.parentElement
    }
    return 'none'
  })
  const [r, g, b] = (bg.match(/\d+/g) ?? ['255', '255', '255']).map(Number)
  expect(r + g + b).toBeLessThan(120) // dark, not the pale light-theme page colour
})
