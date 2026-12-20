import { test, expect } from './fixtures'

/** The "Your look" step in first-run setup: build, avatar and an optional selfie, kept on the device. */
test('setup has an optional Your look step: build and avatar follow the male/female choice, selfie stays on the device', async ({ app: page }) => {
  // No saved goals row: the app shows first-run setup.
  await page.route('**/rest/v1/goals*', (route) => {
    const h = { 'access-control-allow-origin': '*' }
    if (route.request().method() !== 'GET') return route.fulfill({ status: 201, contentType: 'application/json', headers: h, body: '{}' })
    const wantsObject = (route.request().headers()['accept'] ?? '').includes('vnd.pgrst.object')
    if (wantsObject) return route.fulfill({ status: 406, contentType: 'application/json', headers: h, body: JSON.stringify({ code: 'PGRST116', message: 'no rows' }) })
    return route.fulfill({ status: 200, contentType: 'application/json', headers: h, body: '[]' }) // an empty list: this person has no goals yet
  })
  await page.goto('./')
  await page.getByRole('button', { name: 'Skip' }).click().catch(() => {})
  await expect(page.getByText("Let's set your goals")).toBeVisible()
  await page.getByRole('button', { name: /continue/i }).click() // welcome
  await page.getByRole('button', { name: /continue/i }).click() // name (optional)
  await page.getByRole('button', { name: 'Female', exact: true }).click()
  await page.getByRole('button', { name: /continue/i }).click()

  const look = page.getByTestId('look-picker')
  await expect(look).toBeVisible()
  await expect(look.getByRole('button', { name: 'Avatar f2' })).toBeVisible() // female presets
  await expect(look.getByRole('button', { name: 'Avatar m1' })).toHaveCount(0)
  await look.getByRole('button', { name: /Athletic/ }).click()
  await look.getByRole('button', { name: 'Avatar f2' }).click()
  await expect(look.getByRole('button', { name: 'Avatar f2' })).toHaveAttribute('aria-pressed', 'true')

  // A selfie replaces the avatar and is only ever kept on this device.
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
  await look.getByTestId('selfie-input').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: png })
  await expect(look.getByAltText('Your selfie')).toBeVisible()
  await expect(look.getByRole('button', { name: 'Avatar f2' })).toHaveAttribute('aria-pressed', 'false')

  await page.getByRole('button', { name: /continue/i }).click() // on to age: the step never blocks
  await expect(page.getByText('How old are you?')).toBeVisible()
  const kept = await page.evaluate(() => ({ build: localStorage.getItem('nutryos.build.v1'), avatar: localStorage.getItem('nutryos.avatar.v1'), selfie: (localStorage.getItem('nutryos.selfie.v1') ?? '').slice(0, 11) }))
  expect(kept.build).toBe('athletic')
  expect(kept.avatar).toBe('f2')
  expect(kept.selfie).toBe('data:image/')
})
