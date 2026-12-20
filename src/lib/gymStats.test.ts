import { describe, expect, it } from 'vitest'
import { cycleDay, EMPTY_PLAN, prBoard, progressionHint, sessionsThisWeek, todaysRoutine, weekdayIndex, weekStart, weekStreak, weeklyVolume, type WeekPlan } from '@/lib/gymStats'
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

describe('weekly plan', () => {
  const routines = [{ id: 'a' }, { id: 'b' }]
  it('Monday is index 0 and Sunday is 6', () => {
    expect(weekdayIndex(new Date(2026, 11, 14))).toBe(0) // Mon 14 Dec 2026
    expect(weekdayIndex(new Date(2026, 11, 20))).toBe(6) // Sun
  })
  it('a day cycles rest -> routines in order -> rest, and a deleted routine counts as rest', () => {
    let p = [...EMPTY_PLAN]
    p = cycleDay(p, 2, routines); expect(p[2]).toBe('a')
    p = cycleDay(p, 2, routines); expect(p[2]).toBe('b')
    p = cycleDay(p, 2, routines); expect(p[2]).toBeNull()
    expect(cycleDay(['gone', null, null, null, null, null, null], 0, routines)[0]).toBe('a')
  })
  it("today's routine is found by weekday, null on rest days or deleted routines", () => {
    const plan: WeekPlan = ['a', null, 'zzz', null, null, null, null]
    expect(todaysRoutine(plan, routines, new Date(2026, 11, 14))?.id).toBe('a')
    expect(todaysRoutine(plan, routines, new Date(2026, 11, 15))).toBeNull()
    expect(todaysRoutine(plan, routines, new Date(2026, 11, 16))).toBeNull()
  })
})

describe('progressionHint', () => {
  it('no history -> nothing to suggest', () => {
    expect(progressionHint(null)).toBeNull()
    expect(progressionHint([{ weightKg: 0, reps: 0 }])).toBeNull()
  })
  it('all top-weight sets at 10+ reps -> add a small step by load size', () => {
    expect(progressionHint([{ weightKg: 80, reps: 10 }, { weightKg: 80, reps: 11 }])).toMatchObject({ weightKg: 82.5 })
    expect(progressionHint([{ weightKg: 30, reps: 10 }])).toMatchObject({ weightKg: 31.25 })
    expect(progressionHint([{ weightKg: 10, reps: 12 }])).toMatchObject({ weightKg: 10.5 })
  })
  it('otherwise keep the weight and chase one more rep on the weakest set', () => {
    const h = progressionHint([{ weightKg: 60, reps: 8 }, { weightKg: 60, reps: 6 }, { weightKg: 50, reps: 12 }])
    expect(h).toMatchObject({ weightKg: 60 })
    expect(h?.text).toContain('7 reps')
  })
})

import { activityGrid, patternSets, trainingTotals } from '@/lib/gymStats'
describe('training dashboard stats', () => {
  const now = new Date(2026, 11, 16, 12) // Wed 16 Dec 2026
  const mk = (id: string, iso: string, name: string, sets: [number, number][]): StrengthSession => ({
    id, startedAt: iso, endedAt: new Date(Date.parse(iso) + 3600e3).toISOString(),
    exercises: [{ name, sets: sets.map(([w, r]) => ({ weightKg: w, reps: r, at: iso })) }],
  } as StrengthSession)
  const list = [
    mk('a', new Date(2026, 11, 14, 9).toISOString(), 'Back squat', [[100, 5], [100, 5]]),
    mk('b', new Date(2026, 11, 15, 9).toISOString(), 'Bench press', [[60, 8]]),
    mk('old', new Date(2026, 8, 1, 9).toISOString(), 'Barbell row', [[50, 10]]),
  ]
  it('totals only the recent finished sessions', () => {
    const t = trainingTotals(list, 4, now)
    expect(t.sessions).toBe(2); expect(t.sets).toBe(3); expect(t.volumeKg).toBe(100 * 5 * 2 + 60 * 8)
  })
  it('grid marks the right days and leaves future days empty', () => {
    const g = activityGrid(list, 12, now)
    expect(g).toHaveLength(12)
    const last = g[11] // this week: Mon 14, Tue 15, Wed 16 (today), Thu..Sun in the future
    expect(last[0]).toBe(1); expect(last[1]).toBe(1); expect(last[2]).toBe(0); expect(last[3]).toBeNull()
  })
  it('counts sets per movement pattern in the window', () => {
    const p = patternSets(list, 28, now)
    expect(p.squat).toBe(2); expect(p.bench).toBe(1); expect(p.row).toBe(0)
  })
})

import { personalBests } from '@/lib/gymStats'
describe('personalBests', () => {
  const mk = (id: string, day: number, name: string, sets: [number, number][]): StrengthSession => ({
    id, startedAt: new Date(2026, 10, day, 9).toISOString(), endedAt: new Date(2026, 10, day, 10).toISOString(),
    exercises: [{ name, sets: sets.map(([w, r]) => ({ weightKg: w, reps: r, at: '' })) }],
  } as StrengthSession)
  it('keeps the best set per exercise with its date, strongest lift first', () => {
    const list = [
      mk('a', 2, 'Bench press', [[60, 8]]),
      mk('b', 9, 'Bench press', [[70, 5], [62.5, 8]]),
      mk('c', 5, 'Back squat', [[100, 5]]),
    ]
    const pb = personalBests(list)
    expect(pb.map((p) => p.name)).toEqual(['Back squat', 'Bench press'])
    const bench = pb[1]
    expect(bench.heaviestKg).toBe(70)
    expect(new Date(bench.heaviestAt).getDate()).toBe(9)
    expect(bench.sessions).toBe(2)
    expect(bench.best1RM).toBeGreaterThan(79)
  })
  it('ignores unfinished sessions', () => {
    const open = { ...mk('x', 3, 'Deadlift', [[140, 3]]), endedAt: undefined } as StrengthSession
    expect(personalBests([open])).toEqual([])
  })
})
