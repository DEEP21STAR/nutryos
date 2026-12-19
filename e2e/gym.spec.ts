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
  await expect(strip).toHaveCount(0) // no plan: it never nags
  await hub.getByRole('button', { name: '+ Push' }).click()
  const todayIdx = await page.evaluate(() => (new Date().getDay() + 6) % 7)
  await hub.getByTestId(`plan-day-${todayIdx}`).click()
  await expect(strip).toContainText("Today's workout")
  await expect(strip).toContainText('Push')
  await page.getByRole('button', { name: '+ Start a strength session' }).click()
  await page.getByLabel('Exercise').fill('Bench Press')
  await page.getByLabel('Weight (kg)').fill('60')
  await page.getByLabel('Reps', { exact: true }).fill('8')
  await page.getByRole('button', { name: 'Add set' }).click()
  await page.getByRole('button', { name: 'Finish' }).click()
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(strip).toContainText('Workout done today')
  await hub.getByTestId(`plan-day-${todayIdx}`).click() // Push -> rest
  await expect(strip).toHaveCount(0)
})
