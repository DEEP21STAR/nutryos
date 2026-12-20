import { describe, expect, it } from 'vitest'
import { weeklyReview, type WeekNumbers } from '@/lib/weeklyReview'

const base: WeekNumbers = { loggedDays: 6, avgKcal: 2200, goalKcal: 2200, weightChangeKg: -0.4, sessions: 3, sessionGoal: 3 }

describe('weeklyReview', () => {
  it('says there is not enough data instead of guessing', () => {
    const r = weeklyReview({ ...base, loggedDays: 2 })
    expect(r.headline).toMatch(/not enough/i)
    expect(r.tone).toBe('nudge')
    expect(r.lines.join(' ')).not.toMatch(/Average/)
  })
  it('praises a week that is on track', () => {
    const r = weeklyReview(base)
    expect(r.tone).toBe('good')
    expect(r.lines.some((l) => l.includes('−0.4 kg'))).toBe(true)
  })
  it('flags calories well over or well under the goal', () => {
    expect(weeklyReview({ ...base, avgKcal: 2600 }).headline).toMatch(/above/)
    expect(weeklyReview({ ...base, avgKcal: 1500 }).headline).toMatch(/under/)
  })
  it('treats within 10% over and 15% under as on target', () => {
    expect(weeklyReview({ ...base, avgKcal: 2400 }).tone).toBe('good')
    expect(weeklyReview({ ...base, avgKcal: 1900 }).tone).toBe('good')
  })
  it('points at training when food is fine but sessions are short', () => {
    const r = weeklyReview({ ...base, sessions: 1 })
    expect(r.headline).toMatch(/training is behind/)
    expect(r.suggestion).toMatch(/2 sessions short/)
  })
  it('omits the weight line when there is no weight data', () => {
    expect(weeklyReview({ ...base, weightChangeKg: null }).lines.some((l) => /Weight/.test(l))).toBe(false)
  })
})
