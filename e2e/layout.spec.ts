import { test, expect, openToday } from './fixtures'
import type { Page } from '@playwright/test'

const VIEWPORTS = [
  { width: 360, height: 740 },
  { width: 412, height: 915 },
  { width: 390, height: 844 },
]

type Box = { x: number; y: number; width: number; height: number }
const intersects = (a: Box, b: Box) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y

async function scrollToBottom(page: Page) {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await page.waitForTimeout(500)
}

/** The last content card on Today: the last <section>/card-like block above the footer. */
async function lastCardBox(page: Page): Promise<Box> {
  const box = await page.evaluate(() => {
    const main = document.querySelector('div.relative.z-10') as HTMLElement
    const footer = main.querySelector('footer')
    const kids = Array.from(main.children).filter((el) => {
      const r = (el as HTMLElement).getBoundingClientRect()
      return r.height > 20 && el !== footer && !(el as HTMLElement).matches('[aria-hidden], nav, [data-tour="orb"], header') && !el.contains(footer)
    })
    const last = kids[kids.length - 1] as HTMLElement
    const r = last.getBoundingClientRect()
    return { x: r.x, y: r.y, width: r.width, height: r.height }
  })
  return box
}

for (const vp of VIEWPORTS) {
  test(`Today bottom: last card clears FAB and tab bar at ${vp.width}x${vp.height}`, async ({ app: page }) => {
    await page.setViewportSize(vp)
    await openToday(page)
    await scrollToBottom(page)

    const card = await lastCardBox(page)
    const fab = (await page.locator('[data-tour="orb"]').boundingBox())!
    const tab = (await page.locator('[data-tour="tabbar"]').boundingBox())!
    expect(fab && tab && card.height > 0).toBeTruthy()
    expect(intersects(card, fab), `last card ${JSON.stringify(card)} vs FAB ${JSON.stringify(fab)}`).toBe(false)
    expect(intersects(card, tab), `last card ${JSON.stringify(card)} vs tab bar ${JSON.stringify(tab)}`).toBe(false)

    // Every interactive control in the last-but-one and last cards ('Set cost', 'Log a workout', ...)
    // must also be clear of the FAB/tab bar once scrolled to the bottom.
    const controls = await page.evaluate(() => {
      const out: Array<{ label: string; x: number; y: number; width: number; height: number }> = []
      const main = document.querySelector('div.relative.z-10') as HTMLElement
      for (const el of Array.from(main.querySelectorAll('button, a, input, select, textarea')) as HTMLElement[]) {
        if (el.closest('nav') || el.closest('[data-tour="orb"]')) continue
        const r = el.getBoundingClientRect()
        if (r.width === 0 || r.height === 0) continue
        out.push({ label: (el.innerText || el.getAttribute('aria-label') || el.tagName).slice(0, 30), x: r.x, y: r.y, width: r.width, height: r.height })
      }
      return out
    })
    for (const c of controls) {
      expect(intersects(c, fab), `control "${c.label}" under FAB`).toBe(false)
      expect(intersects(c, tab), `control "${c.label}" under tab bar`).toBe(false)
    }
  })
}

test('Today top (first fold): FAB does not cover any control or text', async ({ app: page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openToday(page)
  const fab = (await page.locator('[data-tour="orb"]').boundingBox())!
  const tab = (await page.locator('[data-tour="tabbar"]').boundingBox())!
  // FAB is docked inside the tab bar, not floating over page content.
  expect(fab.y).toBeGreaterThanOrEqual(tab.y - 1)
  expect(fab.y + fab.height).toBeLessThanOrEqual(tab.y + tab.height + 1)
  // Page content that is visible (not under the opaque tab bar) never intersects the FAB.
  const covered = await page.evaluate((f) => {
    const hits: string[] = []
    const main = document.querySelector('div.relative.z-10') as HTMLElement
    const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT)
    let n: Node | null
    while ((n = walker.nextNode())) {
      if (!n.textContent?.trim()) continue
      const el = n.parentElement as HTMLElement
      if (el.closest('[data-tour="tabbar"]')) continue
      const range = document.createRange()
      range.selectNodeContents(n)
      for (const r of Array.from(range.getClientRects())) {
        const visibleBottom = Math.min(r.y + r.height, f.tabTop)
        if (r.width && visibleBottom > r.y && r.x < f.x + f.width && r.x + r.width > f.x && r.y < f.y + f.height && visibleBottom > f.y) hits.push(n.textContent.trim().slice(0, 30))
      }
    }
    return hits
  }, { ...fab, tabTop: tab.y })
  expect(covered, 'visible text under the FAB in the first fold').toEqual([])
})

test('tab bar is opaque enough: background alpha >= 0.9 and blurred backdrop', async ({ app: page }) => {
  await openToday(page)
  const info = await page.evaluate(() => {
    const el = document.querySelector('[data-tour="tabbar"]') as HTMLElement
    const cs = getComputedStyle(el)
    const m = cs.backgroundColor.match(/[\d.]+/g)!.map(Number)
    const filter = cs.backdropFilter || (cs as any).webkitBackdropFilter || ''
    return { bg: cs.backgroundColor, alpha: m.length === 4 ? m[3] : 1, filter }
  })
  expect(info.alpha, info.bg).toBeGreaterThanOrEqual(0.9)
  expect(info.filter).toContain('blur')
})

test('desktop Today: hero column (ring + Log a meal) stays in view while the cards scroll; section labels group the stack', async ({ app: page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await openToday(page)
  await expect(page.getByTestId('section-eyebrow')).toHaveCount(2)
  // "Today at a glance": four tiles with the real numbers from the mocked goals row (2200 kcal / 140 g).
  await expect(page.getByTestId('today-glance')).toBeVisible()
  await expect(page.getByTestId('glance-left')).toContainText('2,200')
  await expect(page.getByTestId('glance-protein')).toContainText('140')
  await page.evaluate(() => window.scrollTo(0, 650))
  await page.waitForTimeout(500)
  const box = await page.locator('.today-hero-col').evaluate((el) => {
    const r = el.getBoundingClientRect()
    return { top: r.top, bottom: r.bottom, vh: window.innerHeight }
  })
  expect(box.top).toBeGreaterThanOrEqual(0)
  expect(box.top).toBeLessThan(120) // pinned near the top, not scrolled away
  expect(box.bottom).toBeGreaterThan(300)
})

test('Today cards carry their colour identity (edge light) so the stack is not one flat grey', async ({ app: page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await openToday(page)
  const tones = await page.evaluate(() =>
    [...document.querySelectorAll('.card-tone')].map((el) => getComputedStyle(el).getPropertyValue('--tone').trim()),
  )
  expect(tones.length).toBeGreaterThanOrEqual(5)
  expect(new Set(tones).size).toBeGreaterThanOrEqual(3) // pink, violet, blue, green
  // The edge light is actually painted (a background-image), not a dead class name.
  const painted = await page.locator('.card-tone').first().evaluate((el) => getComputedStyle(el).backgroundImage)
  expect(painted).toContain('linear-gradient')
})

test('Today at a glance: right under the ring on a phone (first screen), top of the card column on desktop, rendered once', async ({ app: page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openToday(page)
  await expect(page.getByTestId('today-glance')).toHaveCount(1)
  const ring = await page.locator('[data-tour="ring"]').boundingBox()
  const glance = await page.getByTestId('today-glance').boundingBox()
  expect(glance!.y).toBeGreaterThan(ring!.y + ring!.height - 20) // below the ring
  expect(glance!.y).toBeLessThan(844) // inside the first screen
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.waitForTimeout(400)
  await expect(page.getByTestId('today-glance')).toHaveCount(1) // moved, not duplicated
  const g2 = await page.getByTestId('today-glance').boundingBox()
  const ring2 = await page.locator('[data-tour="ring"]').boundingBox()
  expect(g2!.x).toBeGreaterThan(ring2!.x + ring2!.width) // right-hand column
})

test('My gym: an empty weekly-volume chart says what fills it instead of showing blank bars', async ({ app: page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openToday(page)
  await expect(page.getByTestId('gym-vol-empty')).toBeVisible()
  await expect(page.getByTestId('gym-vol-empty')).toContainText('Finish a strength session')
  await expect(page.getByTestId('gym-vol-peak')).toHaveCount(0)
})

test('desktop Today at 1280x800: the stuck hero column keeps "Log a meal" above the tab bar', async ({ app: page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await openToday(page)
  await page.evaluate(() => window.scrollTo(0, 650))
  await page.waitForTimeout(400)
  const btn = await page.getByRole('button', { name: /log a meal/i }).first().boundingBox()
  const tab = await page.locator('nav').last().boundingBox()
  expect(btn!.y + btn!.height).toBeLessThanOrEqual(tab!.y)
})

test('each tab has its own top colour wash, behind the content and not blocking taps', async ({ app: page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openToday(page)
  const read = () =>
    page.getByTestId('tab-wash').evaluate((el) => ({ cls: el.className, z: getComputedStyle(el).zIndex, pe: getComputedStyle(el).pointerEvents }))
  const today = await read()
  expect(today.cls).toContain('tab-wash-today')
  expect(today.z).toBe('-1')
  expect(today.pe).toBe('none')
  await page.getByRole('button', { name: 'Progress' }).click()
  expect((await read()).cls).toContain('tab-wash-progress')
  await page.getByRole('button', { name: 'Together' }).click()
  expect((await read()).cls).toContain('tab-wash-together')
  await expect(page.getByTestId('tab-wash')).toHaveCount(1)
})
