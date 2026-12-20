import { describe, expect, it, beforeEach } from 'vitest'
import {
  addSet, bestByExercise, canonicalName, detectPRs, epley1RM, finishSession, lastTimeSets, loadSessions, newSession,
  removeSet, updateSet, saveSessions, sessionVolume, suggestExercises, validSet, upNext, routineFromSession, upsertRoutine, loadRoutines, saveRoutines, MAX_ROUTINES, type StrengthSession,
} from './strength'

const at = (iso: string) => new Date(iso)

function done(id: string, start: string, sets: Array<[string, number, number]>): StrengthSession {
  let s: StrengthSession = { id, startedAt: start, exercises: [] }
  for (const [name, w, r] of sets) s = addSet(s, name, w, r, at(start))
  return finishSession(s, at(new Date(Date.parse(start) + 3_600_000).toISOString()))
}

describe('strength maths', () => {
  it('Epley: one rep is the weight itself, 5 reps at 100 kg is 116.7', () => {
    expect(epley1RM(100, 1)).toBe(100)
    expect(Math.round(epley1RM(100, 5) * 10) / 10).toBe(116.7)
  })
  it('volume is weight x reps summed over every set', () => {
    const s = done('a', '2026-11-01T09:00:00Z', [['Bench press', 60, 8], ['Bench press', 60, 8], ['Row', 50, 10]])
    expect(sessionVolume(s)).toBe(60 * 8 * 2 + 50 * 10)
  })
  it('validates sets: 0 kg is allowed (bodyweight), negative, NaN, 0 reps and fractional reps are not', () => {
    expect(validSet(0, 10)).toBe(true)
    expect(validSet(-1, 5)).toBe(false)
    expect(validSet(NaN, 5)).toBe(false)
    expect(validSet(50, 0)).toBe(false)
    expect(validSet(50, 5.5)).toBe(false)
    expect(validSet(5000, 5)).toBe(false)
  })
})

describe('building a session', () => {
  it('groups sets under one exercise whatever the case or spacing', () => {
    let s = newSession(at('2026-11-02T09:00:00Z'))
    s = addSet(s, 'Bench  press', 60, 8)
    s = addSet(s, 'bench press', 62.5, 6)
    expect(s.exercises).toHaveLength(1)
    expect(s.exercises[0].sets).toHaveLength(2)
  })
  it('ignores an invalid set instead of storing it', () => {
    const s = addSet(newSession(), 'Squat', 100, 0)
    expect(s.exercises).toHaveLength(0)
  })
  it('removing the last set removes the exercise; removing one keeps the others', () => {
    let s = newSession()
    s = addSet(s, 'Squat', 100, 5); s = addSet(s, 'Squat', 100, 5)
    s = removeSet(s, 'squat', 0)
    expect(s.exercises[0].sets).toHaveLength(1)
    s = removeSet(s, 'Squat', 0)
    expect(s.exercises).toHaveLength(0)
  })
})

describe('history, records and "last time"', () => {
  const s1 = done('s1', '2026-10-01T09:00:00Z', [['Squat', 100, 5]])
  const s2 = done('s2', '2026-10-08T09:00:00Z', [['Squat', 105, 5]])

  it('last time returns the most recent FINISHED session, not the one in progress', () => {
    const open = addSet(newSession(at('2026-10-15T09:00:00Z')), 'Squat', 110, 5)
    expect(lastTimeSets([s1, s2, open], 'squat', open.id)?.[0].weightKg).toBe(105)
    expect(lastTimeSets([s1, s2], 'Deadlift')).toBeNull()
  })
  it('a heavier or higher-estimate set beats the earlier best; a first-ever exercise is not a record', () => {
    const s3 = done('s3', '2026-10-15T09:00:00Z', [['Squat', 110, 5], ['Overhead press', 40, 8]])
    const prs = detectPRs(s3, [s1, s2, s3])
    expect(prs.map((p) => `${p.exercise}:${p.kind}`).sort()).toEqual(['Squat:estimated 1RM', 'Squat:heaviest set'])
  })
  it('a lighter session sets no record', () => {
    const s4 = done('s4', '2026-10-22T09:00:00Z', [['Squat', 90, 5]])
    expect(detectPRs(s4, [s1, s2, s4])).toEqual([])
  })
  it('best per exercise ignores the excluded session', () => {
    const b = bestByExercise([s1, s2], 's2')
    expect(b['squat'].heaviestKg).toBe(100)
  })
  it('suggests own exercises first, then the built-in list, filtered by the query', () => {
    const mine = done('m', '2026-10-01T09:00:00Z', [['Zercher squat', 60, 5]])
    expect(suggestExercises('squat', [mine])[0]).toBe('Zercher squat')
    expect(suggestExercises('squat', [mine])).toContain('Back squat')
    expect(suggestExercises('zzzz', [])).toEqual([])
  })
})

describe('names', () => {
  it('reuses the earlier spelling, then the built-in one, then what was typed', () => {
    const mine = done('m', '2026-10-01T09:00:00Z', [['Zercher Squat', 60, 5]])
    expect(canonicalName('zercher  squat', [mine])).toBe('Zercher Squat')
    expect(canonicalName('bench PRESS', [])).toBe('Bench press')
    expect(canonicalName('  My odd lift ', [])).toBe('My odd lift')
  })
})

describe('storage', () => {
  beforeEach(() => localStorage.clear())
  it('round-trips per user and survives corrupt data', () => {
    const s = done('x', '2026-11-01T09:00:00Z', [['Row', 50, 10]])
    expect(saveSessions('u1', [s])).toBe(true)
    expect(loadSessions('u1')).toHaveLength(1)
    expect(loadSessions('u2')).toEqual([])
    localStorage.setItem('nutryos_strength_v1_u3', '{not json')
    expect(loadSessions('u3')).toEqual([])
    localStorage.setItem('nutryos_strength_v1_u4', JSON.stringify([{ nope: 1 }, s]))
    expect(loadSessions('u4')).toHaveLength(1)
  })
})

describe('routines', () => {
  beforeEach(() => localStorage.clear())
  const s = done('r1', '2026-11-01T09:00:00Z', [['Bench press', 60, 8], ['Row', 50, 10], ['Bench press', 60, 8]])
  it('builds a routine from a session in first-logged order, once per exercise', () => {
    const r = routineFromSession(s, '  Push   day ')
    expect(r?.name).toBe('Push day')
    expect(r?.exercises).toEqual(['Bench press', 'Row'])
  })
  it('refuses a routine with no name or no sets', () => {
    expect(routineFromSession(s, '   ')).toBeNull()
    expect(routineFromSession(newSession(), 'Empty')).toBeNull()
  })
  it('a new routine with an existing name replaces it; the list is capped', () => {
    let list = [] as ReturnType<typeof loadRoutines>
    list = upsertRoutine(list, routineFromSession(s, 'Push day')!)
    list = upsertRoutine(list, routineFromSession(s, 'push DAY')!)
    expect(list).toHaveLength(1)
    for (let i = 0; i < 20; i++) list = upsertRoutine(list, routineFromSession(s, `R${i}`)!)
    expect(list).toHaveLength(MAX_ROUTINES)
    expect(list.at(-1)?.name).toBe('R19')
  })
  it('up next lists planned exercises that have no set yet', () => {
    let a = newSession(undefined, ['Bench press', 'Row', 'Squat'])
    expect(upNext(a)).toEqual(['Bench press', 'Row', 'Squat'])
    a = addSet(a, 'bench press', 60, 8)
    expect(upNext(a)).toEqual(['Row', 'Squat'])
    expect(upNext(newSession())).toEqual([])
  })
  it('stores per user and ignores corrupt data', () => {
    expect(saveRoutines('u1', [routineFromSession(s, 'Push day')!])).toBe(true)
    expect(loadRoutines('u1')).toHaveLength(1)
    expect(loadRoutines('u2')).toEqual([])
    localStorage.setItem('nutryos_strength_routines_v1_u3', '[{"id":1}]')
    expect(loadRoutines('u3')).toEqual([])
  })
})


describe('updateSet', () => {
  const base = (): StrengthSession => ({ id: 's', startedAt: '2026-12-20T09:00:00Z', exercises: [{ name: 'Bench press', sets: [{ weightKg: 60, reps: 8, at: 'a' }, { weightKg: 70, reps: 5, at: 'b' }] }] } as StrengthSession)
  it('changes one set and keeps the others and the time', () => {
    const out = updateSet(base(), 'bench press', 0, 62.5, 10)
    expect(out.exercises[0].sets[0]).toEqual({ weightKg: 62.5, reps: 10, at: 'a' })
    expect(out.exercises[0].sets[1]).toEqual({ weightKg: 70, reps: 5, at: 'b' })
  })
  it('refuses numbers that are not a real set', () => {
    const s = base()
    expect(updateSet(s, 'Bench press', 0, 60, 0)).toBe(s)
    expect(updateSet(s, 'Bench press', 0, 5000, 5)).toBe(s)
  })
})
