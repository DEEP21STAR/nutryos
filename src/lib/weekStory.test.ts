import { describe, expect, it } from 'vitest'
import { weekStory } from '@/lib/weekStory'
import { noteFor } from '@/lib/sounds'
import type { Goals, Meal } from '@/lib/types'

const goals: Goals = { calorieGoal: 2000, proteinGoalG: 100, fatGoalG: 60, carbsGoalG: 200 }
const now = new Date(2026, 11, 22, 15)
const at = (ago: number) => new Date(2026, 11, 22 - ago, 9).toISOString()
const meal = (id: string, ago: number, name: string, calories: number, proteinG = 50): Meal => ({ id, photoDataUrl: null, loggedAt: at(ago), items: [{ id, name, estimatedGrams: 100, calories, proteinG, fatG: 1, carbsG: 1 }] })

describe('week story', () => {
  it('has nothing to tell without a logged day in the week', () => {
    expect(weekStory([meal('old', 9, 'Toast', 300)], goals, [], {}, now)).toBeNull()
  })
  it('counts only the last seven days, and leaves out what has no data', () => {
    const s = weekStory([meal('a', 0, 'Oats', 2000), meal('b', 1, 'oats', 1500, 120), meal('c', 3, 'Rice', 2100), meal('old', 7, 'Oats', 9000)], goals, [], {}, now)!
    expect(s).toMatchObject({ loggedDays: 3, meals: 3, avgKcal: 1867, proteinDays: 1, water: null, training: null })
    expect(s.topFood).toEqual({ name: 'Oats', times: 2 })
    expect(s.closest?.calories).toBe(2100) // today is exactly on goal but not finished
  })
  it('adds water and finished training from the same days', () => {
    const set = { weightKg: 50, reps: 10, at: at(1) }
    const s = weekStory([meal('a', 0, 'Oats', 500)], goals, [
      { id: 's', startedAt: at(1), endedAt: new Date(Date.parse(at(1)) + 1800e3).toISOString(), exercises: [{ name: 'Squat', sets: [set, set] }] },
      { id: 'open', startedAt: at(1), exercises: [] },
      { id: 'old', startedAt: at(8), endedAt: at(8), exercises: [{ name: 'Squat', sets: [set] }] },
    ], { '2026-12-22': 1000, '2026-12-21': 2000, '2026-12-01': 9000 }, now)!
    expect(s.training).toEqual({ sessions: 1, minutes: 30, volumeKg: 1000 })
    expect(s.water).toEqual({ days: 2, avgMl: 1500 })
    expect(s.closest).toBeNull()
  })
})
describe('replay notes', () => {
  it('climb, and stop climbing after two octaves', () => {
    expect(noteFor(5)).toBeCloseTo(noteFor(0) * 2)
    expect(noteFor(20)).toBeCloseTo(noteFor(5))
  })
})
