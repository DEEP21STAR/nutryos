import { describe, expect, it } from 'vitest'
import { prBoard, sessionsThisWeek, weekStart, weekStreak, weeklyVolume } from '@/lib/gymStats'
import type { StrengthSession } from '@/lib/strength'

const mk = (iso: string, w = 100, r = 5, name = 'Squat'): StrengthSession => ({ id: iso, startedAt: iso, endedAt: iso, exercises: [{ name, sets: [{ weightKg: w, reps: r, at: iso }] }] })
const now = new Date(2026, 10, 29, 10) // Sunday 29 Nov 2026 local

describe('gym stats', () => {
  it('weeks start on Monday', () => { expect(weekStart(now).getDay()).toBe(1); expect(weekStart(now).getDate()).toBe(23) })
  it('counts only finished sessions this week', () => {
    const open: StrengthSession = { ...mk(new Date(2026, 10, 25, 8).toISOString()), endedAt: undefined }
    expect(sessionsThisWeek([mk(new Date(2026, 10, 24, 8).toISOString()), mk(new Date(2026, 10, 22, 8).toISOString()), open], now)).toBe(1)
  })
  it('buckets weekly volume, oldest first', () => {
    const v = weeklyVolume([mk(new Date(2026, 10, 24, 8).toISOString(), 100, 5), mk(new Date(2026, 10, 17, 8).toISOString(), 50, 10)], 4, now)
    expect(v).toEqual([0, 0, 500, 500])
  })
  it('streak counts back from this or last week', () => {
    expect(weekStreak([mk(new Date(2026, 10, 24).toISOString()), mk(new Date(2026, 10, 17).toISOString()), mk(new Date(2026, 10, 10).toISOString())], now)).toBe(3)
    expect(weekStreak([mk(new Date(2026, 10, 17).toISOString())], now)).toBe(1)
    expect(weekStreak([mk(new Date(2026, 9, 1).toISOString())], now)).toBe(0)
  })
  it('ranks PRs by estimated 1RM', () => {
    const b = prBoard([mk(new Date(2026, 10, 24).toISOString(), 100, 5, 'Squat'), mk(new Date(2026, 10, 24).toISOString(), 140, 3, 'Deadlift')])
    expect(b[0].name).toBe('deadlift')
  })
})

describe('gym stats across the NZ spring clock change', () => {
  it('puts a late-September session in the right week bar', () => {
    // NZ DST began Sun 27 Sep 2026; a week spanning it is 7 days minus 1 hour
    const s = mk(new Date(2026, 8, 24, 8).toISOString(), 100, 10)
    const v = weeklyVolume([s, mk(new Date(2026, 9, 8, 8).toISOString(), 50, 10)], 8, new Date(2026, 9, 12, 10))
    expect(v).toEqual([0, 0, 0, 0, 1000, 0, 500, 0])
  })
})

import { nextRoutine } from '@/lib/gymStats'
describe('nextRoutine', () => {
  const R = [
    { id: 'a', name: 'Push', exercises: ['Bench Press', 'Overhead Press'] },
    { id: 'b', name: 'Pull', exercises: ['Barbell Row', 'Lat Pulldown'] },
    { id: 'c', name: 'Legs', exercises: ['Squat', 'Leg Press'] },
  ]
  const sess = (names: string[]): StrengthSession => ({ id: 'x', startedAt: new Date(2026, 10, 25).toISOString(), endedAt: new Date(2026, 10, 25).toISOString(), exercises: names.map((n) => ({ name: n, sets: [{ weightKg: 50, reps: 5, at: '' }] })) })
  it('first routine with no history', () => { expect(nextRoutine([], R)?.name).toBe('Push') })
  it('the one after the routine just done, wrapping', () => {
    expect(nextRoutine([sess(['Bench Press', 'Overhead Press'])], R)?.name).toBe('Pull')
    expect(nextRoutine([sess(['squat', 'Leg Press'])], R)?.name).toBe('Push')
  })
  it('falls back to the first when the last session matches nothing', () => { expect(nextRoutine([sess(['Curl'])], R)?.name).toBe('Push') })
  it('null without routines', () => { expect(nextRoutine([], [])).toBeNull() })
})

import { liftSeries } from '@/lib/gymStats'
describe('liftSeries', () => {
  it('best 1RM per session for one lift, oldest first', () => {
    const a = mk(new Date(2026, 10, 10).toISOString(), 100, 5, 'Squat')
    const b = mk(new Date(2026, 10, 17).toISOString(), 110, 5, 'squat')
    const c = mk(new Date(2026, 10, 24).toISOString(), 80, 5, 'Bench Press')
    const s = liftSeries([b, c, a], 'SQUAT')
    expect(s.map((p) => p.best1RM)).toEqual([117, 128])
  })
  it('limits to the most recent sessions', () => {
    const many = Array.from({ length: 20 }, (_, i) => mk(new Date(2026, 9, 1 + i).toISOString(), 50 + i, 5))
    expect(liftSeries(many, 'Squat', 12)).toHaveLength(12)
  })
})

describe('nextRoutine ignores empty routines', () => {
  it('never suggests a routine with no exercises', () => {
    const R = [{ id: 'e', name: 'Empty', exercises: [] as string[] }, { id: 'p', name: 'Push', exercises: ['Bench Press'] }]
    expect(nextRoutine([], R)?.name).toBe('Push')
    expect(nextRoutine([], [{ id: 'e', name: 'Empty', exercises: [] }])).toBeNull()
  })
})
