import { test, expect, openToday } from './fixtures'

test('desk display: off by default, test push sends calories and gym tiles, nothing is sent while off', async ({ app: page }) => {
  const posts: { app: string; tiles: { id: string; value: string }[] }[] = []
  await page.route('**/push/app', (r) => { posts.push(JSON.parse(r.request().postData() ?? '{}')); return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true}' }) })
  await openToday(page)
  await page.waitForTimeout(2500)
  expect(posts).toHaveLength(0) // off by default: no request at all
  await page.getByRole('button', { name: /menu/i }).first().click()
  const box = page.getByLabel('Show on my desk display')
  await box.scrollIntoViewIfNeeded()
  await expect(box).not.toBeChecked()
  await box.check()
  await expect(page.getByLabel('Feed address')).toHaveValue('http://127.0.0.1:8780')
  await page.getByRole('button', { name: 'Send a test' }).click()
  await expect(page.getByTestId('display-link-msg')).toContainText('Sent')
  expect(posts.length).toBeGreaterThan(0)
  const last = posts[posts.length - 1]
  expect(last.app).toBe('nutryos')
  expect(last.tiles.some((t) => t.id === 'kcal')).toBe(true)
  // a non-local address is refused and nothing is sent
  const before = posts.length
  await page.getByLabel('Feed address').fill('https://example.com/feed')
  await page.getByRole('button', { name: 'Send a test' }).click()
  await expect(page.getByTestId('display-link-msg')).toContainText('not on this computer')
  expect(posts.length).toBe(before)
  // switching off clears the display (back on the local address, which is the one that gets the clear)
  await page.getByLabel('Feed address').fill('http://127.0.0.1:8780')
  await box.uncheck()
  await expect.poll(() => posts.length).toBeGreaterThan(before)
  expect(posts[posts.length - 1].tiles).toHaveLength(0)
})
