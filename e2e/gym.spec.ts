import { readFileSync } from 'node:fs'
import { installFakeMic } from './support/fakeMic'
import { test, expect, openToday } from './fixtures'

test('my gym: goal ring, starter split, strongest lifts after a session', async ({ app: page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('nutrios.displayName.v1', 'Deep') } catch { /* ignore */ } })
  await openToday(page)
  const hub = page.getByTestId('gym-hub')
  await expect(hub).toBeVisible()
  await expect(hub.getByText('0/3')).toBeVisible()
  await hub.getByRole('button', { name: '+ Push' }).click()
  await expect(page.getByRole('button', { name: 'Start: Push' })).toBeVisible()
  await expect(hub.getByRole('button', { name: 'Up next: Push' })).toBeVisible()
  await expect(hub.getByTestId('gym-greeting')).toHaveText(/^Kia ora(, \w+)?\. Next up: Push\.$/)
  await hub.getByRole('button', { name: 'More sessions per week' }).click()
  await expect(hub.getByText('0/4')).toBeVisible()

  await page.getByRole('button', { name: '+ Start a strength session' }).click()
  await page.getByLabel('Exercise').fill('Squat')
  await page.getByLabel('Weight (kg)').fill('100')
  await page.getByLabel('Reps', { exact: true }).fill('5')
  await page.getByRole('button', { name: 'Add set' }).click()
  await page.getByRole('button', { name: 'Finish' }).click()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(hub.getByText('1/4')).toBeVisible()
  await expect(hub.getByText('1-week streak')).toBeVisible()
  await expect(hub.getByText('squat')).toBeVisible()
  await expect(hub.getByRole('link', { name: /How to do squat/ })).toHaveAttribute('href', /exercises\?q=squat/)
  await hub.getByRole('button', { name: /squat, 117 kilograms/ }).click()
  await expect(hub.getByRole('img', { name: /squat: animated squat movement/ })).toBeVisible()
  await expect(hub.getByText('Log this lift in one more session')).toBeVisible()
  await hub.scrollIntoViewIfNeeded()
  await page.screenshot({ path: 'test-results/gym-hub.png' })
})

test('weekly plan: tap a day to give it a routine, Today shows it, and the next session suggests a weight', async ({ app: page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('nutrios.displayName.v1', 'Deep') } catch { /* ignore */ } })
  await openToday(page)
  const hub = page.getByTestId('gym-hub')
  await expect(hub.getByTestId('gym-plan')).toHaveCount(0) // no routines yet: nothing to plan with
  await hub.getByRole('button', { name: '+ Push' }).click()
  const todayIdx = await page.evaluate(() => (new Date().getDay() + 6) % 7)
  const day = hub.getByTestId(`plan-day-${todayIdx}`)
  await expect(day).toContainText('Rest')
  await day.click()
  await expect(day).toContainText('Push')
  await expect(hub.getByTestId('gym-greeting')).toContainText('Today: Push.')
  await expect(hub.getByRole('button', { name: 'Today: Push' })).toBeVisible() // the highlighted button follows the plan
  await page.reload()
  await openToday(page)
  await expect(page.getByTestId('gym-hub').getByTestId(`plan-day-${todayIdx}`)).toContainText('Push') // saved on this device
  await page.getByTestId('gym-hub').getByTestId(`plan-day-${todayIdx}`).click()
  await expect(page.getByTestId('gym-hub').getByTestId(`plan-day-${todayIdx}`)).toContainText('Rest')

  // progression: finish 3 sets of 10 at 60 kg, then the next session suggests 62.5 kg
  await page.getByRole('button', { name: '+ Start a strength session' }).click()
  await page.getByLabel('Exercise').fill('Bench Press')
  for (let i = 0; i < 3; i++) {
    await page.getByLabel('Weight (kg)').fill('60')
    await page.getByLabel('Reps', { exact: true }).fill('10')
    await page.getByRole('button', { name: 'Add set' }).click()
  }
  await page.getByRole('button', { name: 'Finish' }).click()
  await page.getByRole('button', { name: 'Done' }).click()
  await page.getByRole('button', { name: '+ Start a strength session' }).click()
  await page.getByLabel('Exercise').fill('Bench Press')
  await expect(page.getByTestId('progression-hint')).toContainText('Try 62.5 kg')
})

test('Today workout strip: appears when today has a planned routine, says done after a session, hidden on rest days', async ({ app: page }) => {
  await openToday(page)
  const hub = page.getByTestId('gym-hub')
  const strip = page.getByTestId('today-workout-strip')
  await expect(strip).toContainText('No workout planned today') // always there: the workout glass
  await expect(page.getByTestId('workout-glass')).toBeVisible()
  await hub.getByRole('button', { name: '+ Push' }).click()
  const todayIdx = await page.evaluate(() => (new Date().getDay() + 6) % 7)
  await hub.getByTestId(`plan-day-${todayIdx}`).click()
  await expect(strip).toContainText('Today: Push')
  await strip.getByRole('button', { name: 'Start Push' }).click() // one tap starts the planned routine
  await expect(page.getByRole('dialog', { name: 'Strength session' })).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Strength session' }).getByText('Up next:')).toBeVisible()
  await page.getByRole('button', { name: 'Close' }).click()
  await page.getByRole('button', { name: 'Resume session' }).click()
  await page.getByLabel('Exercise').fill('Bench Press')
  await page.getByLabel('Weight (kg)').fill('60')
  await page.getByLabel('Reps', { exact: true }).fill('8')
  await page.getByRole('button', { name: 'Add set' }).click()
  await page.getByRole('button', { name: 'Finish' }).click()
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(strip).toContainText('Done today')
  await expect(page.getByTestId('workout-glass')).toHaveAttribute('data-fill', /^(?!0$)\d+$/) // the glass filled with the finished session
  await hub.getByTestId(`plan-day-${todayIdx}`).click() // Push -> rest
  await expect(strip).toContainText('Done today')
})

test('cloud backup: says so plainly when the gym table has not been created, and keeps working', async ({ app: page }) => {
  await page.route('**/rest/v1/gym_state*', (route) =>
    route.fulfill({ status: 404, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ code: 'PGRST205', message: "Could not find the table 'public.gym_state' in the schema cache" }) }),
  )
  await openToday(page)
  const hub = page.getByTestId('gym-hub')
  await expect(hub.getByTestId('gym-sync-note')).toContainText('saved on this device only')
  await hub.getByRole('button', { name: '+ Push' }).click() // the gym still works
  await expect(page.getByRole('button', { name: 'Start: Push' })).toBeVisible()
})

test('cloud backup: a session logged on another device appears here, and a save here uploads', async ({ app: page }) => {
  const remote = {
    user_id: 'x', plan: [], plan_at: null, tombs: {}, routines: [],
    sessions: [{ id: 'sfromphone', startedAt: '2026-12-10T08:00:00.000Z', endedAt: '2026-12-10T09:00:00.000Z',
      exercises: [{ name: 'Zercher squat', sets: [{ weightKg: 100, reps: 5, at: '2026-12-10T08:10:00.000Z' }] }] }],
  }
  const uploads: unknown[] = []
  await page.route('**/rest/v1/gym_state*', async (route) => {
    const req = route.request()
    const h = { 'access-control-allow-origin': '*' }
    if (req.method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', headers: h, body: JSON.stringify(remote) })
    uploads.push(req.postDataJSON())
    return route.fulfill({ status: 201, contentType: 'application/json', headers: h, body: '{}' })
  })
  await openToday(page)
  const hub = page.getByTestId('gym-hub')
  await expect(hub.getByText('Zercher squat').first()).toBeVisible() // came from the other device
  await expect(hub.getByTestId('gym-sync-note')).toHaveCount(0)
  await expect.poll(() => uploads.length).toBeGreaterThan(0) // and the merged copy was uploaded
  const last = uploads[uploads.length - 1] as { sessions: { id: string }[] }
  expect(last.sessions.map((s) => s.id)).toContain('sfromphone')
})

test('Training tab: empty until a session is done, then shows totals, balance, strongest lifts, personal bests and weight', async ({ app: page }) => {
  await openToday(page)
  await page.getByRole('button', { name: /Training/ }).click()
  await expect(page.getByTestId('td-empty')).toBeVisible()
  await expect(page.getByTestId('pb-empty')).toBeVisible()
  await expect(page.getByTestId('training-weight')).toBeVisible()
  await page.getByRole('button', { name: /Today/ }).first().click()
  await page.getByRole('button', { name: '+ Start a strength session' }).click()
  const sheet = page.getByRole('dialog', { name: 'Strength session' })
  await page.getByLabel('Exercise').fill('Bench press')
  await page.getByLabel('Weight (kg)').fill('60')
  await page.getByLabel('Reps', { exact: true }).fill('8')
  await page.getByRole('button', { name: 'Add set' }).click()
  await expect(sheet.getByText('Set 1: 60 kg × 8')).toBeVisible()
  await page.getByRole('button', { name: 'Finish' }).click()
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await page.getByRole('button', { name: /Training/ }).click()
  const td = page.getByTestId('training-dashboard')
  await expect(td.getByTestId('td-totals')).toContainText('Sessions')
  await expect(td.getByTestId('td-balance')).toContainText('Chest')
  await expect(td.getByTestId('td-lifts')).toContainText(/bench press/i)
  await expect(page.getByTestId('personal-bests')).toContainText(/bench press/i)
  await expect(page.getByTestId('personal-bests')).toContainText('est. 1 rep max')
})

test('lift figure follows the male/female choice and remembers it', async ({ app: page }) => {
  await page.addInitScript(() => {
    const d = new Date(Date.now() - 86400e3)
    localStorage.setItem('nutryos_strength_v1_00000000-0000-4000-8000-000000000001', JSON.stringify([{
      id: 'sfig', startedAt: d.toISOString(), endedAt: new Date(d.getTime() + 3600e3).toISOString(),
      exercises: [{ name: 'Back squat', sets: [{ weightKg: 100, reps: 5, at: d.toISOString() }] }],
    }]))
  })
  await openToday(page)
  const hub = page.getByTestId('gym-hub')
  await hub.getByRole('button', { name: /back squat/i }).first().click()
  const pick = hub.getByTestId('figure-sex')
  await expect(pick).toBeVisible()
  await pick.getByRole('button', { name: 'Female' }).click()
  await expect(hub.locator('svg[aria-label*="animated"] path').first()).toHaveAttribute('stroke', '#ff5ea8')
  await page.reload()
  await openToday(page)
  await hub.getByRole('button', { name: /back squat/i }).first().click()
  await expect(hub.locator('svg[aria-label*="animated"] path').first()).toHaveAttribute('stroke', '#ff5ea8')
  await expect(hub.getByTestId('figure-sex').getByRole('button', { name: 'Female' })).toHaveAttribute('aria-pressed', 'true')
})

test("Mimi's coaching notes show for a known lift, and the women's note follows the Female choice", async ({ app: page }) => {
  await page.addInitScript(() => {
    const d = new Date(Date.now() - 86400e3)
    localStorage.setItem('nutryos_strength_v1_00000000-0000-4000-8000-000000000001', JSON.stringify([{
      id: 'smimi', startedAt: d.toISOString(), endedAt: new Date(d.getTime() + 3600e3).toISOString(),
      exercises: [{ name: 'Back squat', sets: [{ weightKg: 100, reps: 5, at: d.toISOString() }] }, { name: 'Zercher squat', sets: [{ weightKg: 80, reps: 5, at: d.toISOString() }] }],
    }]))
  })
  await openToday(page)
  const hub = page.getByTestId('gym-hub')
  await hub.getByRole('button', { name: /back squat/i }).first().click()
  const notes = hub.getByTestId('mimi-notes')
  await expect(notes).toBeVisible()
  await notes.getByText("Mimi's coaching notes").click()
  await expect(notes).toContainText('Common mistake')
  await expect(notes.getByTestId('mimi-sets-reps')).toBeVisible()
  await expect(notes.getByTestId('mimi-women-note')).toHaveCount(0) // no choice made yet
  await hub.getByTestId('figure-sex').getByRole('button', { name: 'Female' }).click()
  await expect(notes.getByTestId('mimi-women-note')).toBeVisible()
  await hub.getByTestId('figure-sex').getByRole('button', { name: 'Male', exact: true }).click()
  await expect(notes.getByTestId('mimi-women-note')).toHaveCount(0)
  // a lift Mimi has no notes for shows none (no wrong coaching)
  await hub.getByRole('button', { name: /back squat/i }).first().click() // close
  await hub.getByRole('button', { name: /zercher squat/i }).first().click()
  await expect(hub.getByTestId('mimi-notes')).toHaveCount(0)
})

test('say your set: records, turns the voice into text on this device, and says plainly what it could not log', async ({ app: page }) => {
  test.setTimeout(180_000)
  // A food sentence is played into the fake microphone: it must be transcribed, and refused because it has no exercise/weight/reps.
  const clip = readFileSync('e2e/fixtures/voice/s01.wav').toString('base64')
  await page.addInitScript((b) => { (window as unknown as { __fakeMicClip: string }).__fakeMicClip = b }, clip)
  await installFakeMic(page)
  await openToday(page)
  await page.getByRole('button', { name: '+ Start a strength session' }).click()
  await page.getByRole('button', { name: 'Say your set' }).click()
  const stop = page.getByRole('button', { name: 'Stop and log the set' })
  await expect(stop).toBeVisible()
  await page.waitForTimeout(6000)
  await stop.click()
  await expect(page.getByTestId('set-voice-result')).toContainText(/Heard/, { timeout: 150_000 })
  await expect(page.getByTestId('set-voice-undo')).toHaveCount(0) // nothing was added
})
