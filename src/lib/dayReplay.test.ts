import { describe, expect, it } from 'vitest'
import { byTime, followTurn, totalsAfter, turnOf } from '@/lib/dayReplay'
import type { Meal } from '@/lib/types'

const meal = (id: string, at: string, calories: number): Meal => ({ id, photoDataUrl: null, loggedAt: at, items: [{ id, name: id, estimatedGrams: 100, calories, proteinG: 1, fatG: 1, carbsG: 1 }] })

describe('replaying the day', () => {
  const day = byTime([meal('dinner', '2026-12-22T18:00:00', 700), meal('breakfast', '2026-12-22T07:00:00', 300), meal('lunch', '2026-12-22T12:00:00', 500)])
  it('runs in eating order and ends on the real total', () => {
    expect(day.map((m) => m.id)).toEqual(['breakfast', 'lunch', 'dinner'])
    expect([0, 1, 2, 3].map((n) => totalsAfter(day, n).calories)).toEqual([0, 300, 800, 1500])
  })
  it('reads the finger clockwise from the top', () => {
    expect(turnOf(0, -1)).toBeCloseTo(0); expect(turnOf(1, 0)).toBeCloseTo(0.25); expect(turnOf(0, 1)).toBeCloseTo(0.5); expect(turnOf(-1, 0)).toBeCloseTo(0.75)
  })
  it('does not jump from the end of the day to the start when the finger crosses the top', () => {
    expect(followTurn(0.95, 0.95, 0.05)).toBe(1)
    expect(followTurn(0.05, 0.05, 0.95)).toBe(0)
    expect(followTurn(0.5, 0.5, 0.4)).toBeCloseTo(0.4)
  })
})
