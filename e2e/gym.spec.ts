import { readFileSync } from 'node:fs'
import { installFakeMic } from './support/fakeMic'
import { test, expect, openToday } from './fixtures'

test('my gym: goal ring, starter split, then personal bests on Training and the figure in the session', async ({ app: page }) => {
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
  // The lifts and trends moved off Today: personal bests are on the Training tab.
  await page.getByRole('button', { name: /Training/ }).click()
  await expect(page.getByTestId('personal-bests')).toContainText(/squat/i)
  await expect(page.getByTestId('personal-bests')).toContainText('117 kg')
  await page.getByRole('button', { name: /Today/ }).first().click()
  // In the session screen: the animated figure and the how-to link follow the exercise being done.
  await page.getByRole('button', { name: '+ Start a strength session' }).click()
  await page.getByLabel('Exercise').fill('Squat')
  const fig = page.getByTestId('session-figure')
  await expect(fig.getByRole('img', { name: /squat: animated squat movement/i })).toBeVisible()
  await expect(fig.getByRole('link', { name: /How to do Squat/ })).toHaveAttribute('href', /exercises\?q=squat/i)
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
  await page.getByRole('button', { name: /Training/ }).click()
  await expect(page.getByTestId('personal-bests')).toContainText(/zercher squat/i) // came from the other device
  await page.getByRole('button', { name: /Today/ }).first().click()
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
  await expect(page.getByTestId('body-card')).toContainText('not set') // no height yet
  await page.getByTestId('body-height-input').fill('172')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByTestId('body-card')).toContainText('172 cm')
  await expect(page.getByTestId('body-figure')).toBeVisible()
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
  await page.getByRole('button', { name: '+ Start a strength session' }).click()
  await page.getByLabel('Exercise').fill('Back squat')
  const hub = page.getByTestId('session-figure')
  const pick = hub.getByTestId('figure-sex')
  await expect(pick).toBeVisible()
  await pick.getByRole('button', { name: 'Female' }).click()
  await expect(hub.locator('svg[aria-label*="animated"] path').first()).toHaveAttribute('stroke', '#ff5ea8')
  await page.reload()
  await openToday(page)
  await page.getByRole('button', { name: '+ Start a strength session' }).click()
  await page.getByLabel('Exercise').fill('Back squat')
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
  await page.getByRole('button', { name: '+ Start a strength session' }).click()
  await page.getByLabel('Exercise').fill('Back squat')
  const hub = page.getByTestId('session-figure')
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
  await page.getByLabel('Exercise').fill('Zercher squat')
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

test('camera rep counter: offered only for liftable-by-camera exercises, loads the on-device pose model and asks for the whole body', async ({ app: page, browserName }) => {
  test.skip(browserName !== 'chromium', 'uses the Chromium fake camera')
  test.setTimeout(120_000)
  await openToday(page)
  await page.getByRole('button', { name: '+ Start a strength session' }).click()
  await page.getByLabel('Exercise').fill('Bench press')
  await expect(page.getByTestId('open-rep-camera')).toHaveCount(0) // not reliably countable from a camera
  await page.getByLabel('Exercise').fill('Back squat')
  await page.getByTestId('open-rep-camera').click()
  const cam = page.getByTestId('rep-camera')
  await expect(cam).toBeVisible()
  await expect(cam.getByTestId('rep-status')).toContainText(/whole body/i, { timeout: 90_000 }) // model loaded, no person in the fake video
  await expect(cam.getByTestId('rep-use')).toBeDisabled()
  await expect(cam.getByTestId('rep-count')).toHaveText('0')
  await page.getByRole('button', { name: 'Close camera' }).click()
  await expect(cam).toHaveCount(0)
})

test('exercise photo: asks for consent first, sends nothing if refused, and only fills the exercise when you tap Use it', async ({ app: page }) => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
  let calls = 0
  let sentKeys: string[] = []
  await page.route('**/functions/v1/identify-food', async (route) => {
    calls++
    sentKeys = Object.keys(route.request().postDataJSON() ?? {})
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ exercise: { exercise: 'Back squat', confidence: 'medium', equipment: 'barbell' } }) })
  })
  await openToday(page)
  await page.getByRole('button', { name: '+ Start a strength session' }).click()
  const photo = page.getByTestId('exercise-photo')
  // 1) refuse: nothing is sent
  await photo.getByTestId('exercise-photo-input').setInputFiles({ name: 'rack.png', mimeType: 'image/png', buffer: png })
  await expect(page.getByRole('dialog', { name: /Identify the exercise with AI/ })).toBeVisible()
  await page.getByRole('button', { name: /Stay private/ }).click()
  await expect(photo).toContainText('Nothing was sent')
  expect(calls).toBe(0)
  // 2) allow once: the guess appears, and the exercise stays empty until Use it
  await photo.getByTestId('exercise-photo-input').setInputFiles({ name: 'rack.png', mimeType: 'image/png', buffer: png })
  await page.getByRole('button', { name: 'Allow once' }).click()
  await expect(photo.getByTestId('exercise-photo-result')).toContainText('Back squat')
  await expect(page.getByLabel('Exercise')).toHaveValue('')
  expect(sentKeys).toEqual(['exercise']) // only the photo and exercise names went out
  await photo.getByTestId('exercise-photo-use').click()
  await expect(page.getByLabel('Exercise')).toHaveValue(/back squat/i)
})

test('personal best moment: beating an earlier record celebrates, a first-ever lift does not', async ({ app: page }) => {
  await page.addInitScript(() => {
    const d = new Date(Date.now() - 3 * 86400e3)
    localStorage.setItem('nutryos_strength_v1_00000000-0000-4000-8000-000000000001', JSON.stringify([{
      id: 'sold', startedAt: d.toISOString(), endedAt: new Date(d.getTime() + 3600e3).toISOString(),
      exercises: [{ name: 'Bench press', sets: [{ weightKg: 60, reps: 8, at: d.toISOString() }] }],
    }]))
  })
  await openToday(page)
  await page.getByRole('button', { name: '+ Start a strength session' }).click()
  await page.getByLabel('Exercise').fill('Deadlift') // never logged: nothing to beat
  await page.getByLabel('Weight (kg)').fill('120')
  await page.getByLabel('Reps', { exact: true }).fill('5')
  await page.getByRole('button', { name: 'Add set' }).click()
  await expect(page.getByTestId('pr-banner')).toHaveCount(0)
  await page.getByLabel('Exercise').fill('Bench press')
  await page.getByLabel('Weight (kg)').fill('70')
  await page.getByLabel('Reps', { exact: true }).fill('8')
  await page.getByRole('button', { name: 'Add set' }).click()
  await expect(page.getByTestId('pr-banner')).toContainText(/New personal best: bench press/i)
})

test('"Say a meal" shortcut: the home-screen link opens straight into the microphone', async ({ app: page }) => {
  await page.goto('./?action=log-voice')
  await page.getByRole('button', { name: 'Skip' }).click().catch(() => {})
  await expect(page.getByText('Listening…')).toBeVisible({ timeout: 20_000 })
  expect(page.url()).not.toContain('action=') // the link is used once, so a reload does not reopen it
})

test('sets: a wrong set can be edited, deleted with Undo, and repeated with Same again', async ({ app: page }) => {
  await openToday(page)
  await page.getByRole('button', { name: '+ Start a strength session' }).click()
  await page.getByLabel('Exercise').fill('Incline bench press')
  for (const [w, r] of [['60', '8'], ['70', '5']]) {
    await page.getByLabel('Weight (kg)').fill(w)
    await page.getByLabel('Reps', { exact: true }).fill(r)
    await page.getByRole('button', { name: 'Add set' }).click()
  }
  await expect(page.getByText('Set 1: 60 kg × 8')).toBeVisible()
  // edit set 1 (it was entered wrong)
  await page.getByRole('button', { name: 'Edit set 1' }).click()
  await page.getByLabel('Weight for set 1').fill('62.5')
  await page.getByLabel('Reps for set 1').fill('10')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Set 1: 62.5 kg × 10')).toBeVisible()
  await expect(page.getByTestId('set-voice-result')).toContainText('Changed set 1')
  // an invalid edit cannot be saved
  await page.getByRole('button', { name: 'Edit set 1' }).click()
  await page.getByLabel('Reps for set 1').fill('0')
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Cancel' }).click()
  // delete set 2, then undo
  await page.getByRole('button', { name: 'Delete set 2' }).click()
  await expect(page.getByText('Set 2: 70 kg × 5')).toHaveCount(0)
  await page.getByTestId('set-voice-undo').click()
  await expect(page.getByText('Set 2: 70 kg × 5')).toBeVisible()
  // same again repeats the last set
  await page.getByTestId('same-again').click()
  await expect(page.getByText('Set 3: 70 kg × 5')).toBeVisible()
})

test('exercise search: any lift can be found (Incline bench press and many more), not just a short list', async ({ app: page }) => {
  await openToday(page)
  await page.getByRole('button', { name: '+ Start a strength session' }).click()
  await page.getByLabel('Exercise').fill('incline bench press')
  const chips = page.getByRole('button', { name: /incline/i })
  await expect.poll(async () => await chips.count(), { timeout: 15_000 }).toBeGreaterThan(2) // the library has loaded
  await page.getByLabel('Exercise').fill('db curl')
  await expect(page.getByRole('button', { name: /dumbbell/i }).first()).toBeVisible()
  await page.getByLabel('Exercise').fill('Smith Machine Incline Bench Press')
  await page.getByRole('button', { name: 'Smith Machine Incline Bench Press' }).first().click()
  await expect(page.getByLabel('Exercise')).toHaveValue('Smith Machine Incline Bench Press')
})
