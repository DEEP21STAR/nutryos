import { beforeEach, describe, expect, it, vi } from 'vitest'
import { calculateGoals, planCaution, realRateKgPerWeek, weeksToTarget, type OnboardingAnswers } from './bmr'
import { loadPlan, savePlan } from './planAnswers'

const A: OnboardingAnswers = { sex: 'male', age: 40, heightCm: 178, weightKg: 90, activityLevel: 'moderate', goalDirection: 'lose', goalRateKgPerWeek: 0.5 }
describe('pace planning', () => {
  it('the date comes from the calories actually set', () => {
    expect(realRateKgPerWeek(A)).toBeCloseTo(0.5, 2)
    expect(weeksToTarget(A, 80)).toBe(20)
    expect(weeksToTarget({ ...A, goalDirection: 'gain' }, 95)).toBe(10)
  })
  it('a target raised to the minimum gives a later, honest date', () => {
    const small: OnboardingAnswers = { ...A, sex: 'female', age: 60, heightCm: 155, weightKg: 60, activityLevel: 'sedentary', goalRateKgPerWeek: 1 }
    expect(calculateGoals(small).calorieGoal).toBe(1200)
    expect(realRateKgPerWeek(small)).toBeLessThan(0.3)
    expect(weeksToTarget(small, 55)!).toBeGreaterThan(15)
  })
  it('never promises a date it cannot reach', () => {
    const none: OnboardingAnswers = { ...A, sex: 'female', age: 90, heightCm: 145, weightKg: 42, activityLevel: 'sedentary', goalRateKgPerWeek: 1 }
    expect(weeksToTarget(none, 38)).toBeNull()
  })
  it('asks for a doctor when the target is too low or the person is young', () => {
    expect(planCaution(A, 80)).toBeNull()
    expect(planCaution(A, 56)).toMatch(/doctor/)
    expect(planCaution({ ...A, age: 16 }, 80)).toMatch(/growing/)
    expect(planCaution({ ...A, goalDirection: 'gain', age: 16 }, 95)).toBeNull()
  })
})

describe('saved plan', () => {
  const box = new Map<string, string>()
  beforeEach(() => { box.clear(); vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v) }) })
  it('comes back, a year older', () => {
    savePlan({ sex: 'female', age: 40, heightCm: 165, weightKg: 70, targetWeightKg: 65, activityLevel: 'light', goalRate: 0.35, savedOn: new Date(Date.now() - 400 * 86_400_000).toISOString() })
    expect(loadPlan()).toMatchObject({ sex: 'female', age: 41, heightCm: 165, targetWeightKg: 65, activityLevel: 'light', goalRate: 0.35 })
  })
  it('drops damaged values and keeps good ones', () => {
    box.set('nutryos.plan.v1', '{"sex":"x","age":-2,"heightCm":170,"goalRate":9,"activityLevel":"zoom"}'); expect(loadPlan()).toEqual({ heightCm: 170 })
    box.set('nutryos.plan.v1', '{oops'); expect(loadPlan()).toEqual({})
  })
})
