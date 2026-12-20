import { readFileSync } from 'node:fs'
import { test, expect, openToday } from './fixtures'

/** A progress photo opened in 3D: the depth model runs on the device and the viewer reaches "ready". Chromium only (heavy model). */
test('3D progress photo: opens from a photo, builds depth on the device, and shows the honest note', async ({ app: page, browserName }) => {
  test.skip(browserName !== 'chromium', 'runs the 27 MB depth model; Chromium is enough for the check')
  test.setTimeout(240_000)
  const jpg = readFileSync('e2e/fixtures/meals/01-full-english-breakfast.jpg')
  const h = { 'access-control-allow-origin': '*' }
  await page.route('**/rest/v1/progress_photos*', (route) => route.fulfill({
    status: 200, contentType: 'application/json', headers: h,
    body: JSON.stringify([{ id: 'p1', taken_at: new Date().toISOString(), weight_kg: null, note: null, storage_path: 'u/p1.jpg', pose: 'front' }]),
  }))
  // One handler for both calls: signing the URL (POST, JSON) and then fetching the image from it (GET, bytes).
  await page.route('**/storage/v1/object/sign/**', (route) => {
    if (route.request().method() === 'POST') return route.fulfill({ status: 200, contentType: 'application/json', headers: h, body: JSON.stringify({ signedURL: '/object/sign/progress-photos/u/p1.jpg?token=t' }) })
    return route.fulfill({ status: 200, contentType: 'image/jpeg', headers: h, body: jpg })
  })
  await openToday(page)
  await page.getByRole('button', { name: /Progress/ }).click()
  await page.locator('button.aspect-square').first().click()
  await page.getByTestId('view-3d').click()
  const viewer = page.getByTestId('depth-viewer')
  await expect(viewer).toBeVisible()
  await expect(viewer.getByTestId('depth-canvas')).toBeVisible({ timeout: 200_000 }) // only visible once the model has produced depth and WebGL is drawing
  await expect(viewer.getByTestId('depth-note')).toContainText('never uploaded')
  await page.getByRole('button', { name: 'Close 3D view' }).click()
  await expect(viewer).toHaveCount(0)
})
