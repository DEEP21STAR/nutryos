import { beforeEach, describe, expect, it } from 'vitest'
import { mergeGym, type GymBlob } from '@/lib/gymSync'
import { loadTombs, saveSessions, saveRoutines, loadSessions, type StrengthSession } from '@/lib/strength'
import { EMPTY_PLAN } from '@/lib/gymStats'

const sess = (id: string, sets: number, startedAt = '2026-12-01T10:00:00Z', endedAt?: string): StrengthSession => ({
  id, startedAt, endedAt,
  exercises: [{ name: 'Bench press', sets: Array.from({ length: sets }, () => ({ weightKg: 60, reps: 8 })) }],
} as StrengthSession)
const blob = (over: Partial<GymBlob> = {}): GymBlob => ({
  sessions: [], routines: [], plan: [...EMPTY_PLAN], planAt: '', tombs: { sessions: {}, routines: {} }, ...over,
})

describe('mergeGym', () => {
  it('returns the local copy when there is no cloud copy yet', () => {
    const l = blob({ sessions: [sess('a', 3)] })
    expect(mergeGym(l, null)).toBe(l)
  })
  it('keeps sessions from both devices (nothing is lost)', () => {
    const m = mergeGym(blob({ sessions: [sess('a', 3, '2026-12-02T10:00:00Z')] }), blob({ sessions: [sess('b', 4, '2026-12-01T10:00:00Z')] }))
    expect(m.sessions.map((s) => s.id)).toEqual(['b', 'a']) // oldest first
  })
  it('does not bring back a session that was deleted on this device', () => {
    const m = mergeGym(
      blob({ tombs: { sessions: { a: '2026-12-03T00:00:00Z' }, routines: {} } }),
      blob({ sessions: [sess('a', 3)] }),
    )
    expect(m.sessions).toHaveLength(0)
  })
  it('does not bring back a session that was deleted on the other device', () => {
    const m = mergeGym(blob({ sessions: [sess('a', 3)] }), blob({ tombs: { sessions: { a: '2026-12-03T00:00:00Z' }, routines: {} } }))
    expect(m.sessions).toHaveLength(0)
  })
  it('for the same session keeps the one with more sets, then the finished one', () => {
    expect(mergeGym(blob({ sessions: [sess('a', 2)] }), blob({ sessions: [sess('a', 5)] })).sessions[0].exercises[0].sets).toHaveLength(5)
    const done = mergeGym(blob({ sessions: [sess('a', 3)] }), blob({ sessions: [sess('a', 3, '2026-12-01T10:00:00Z', '2026-12-01T11:00:00Z')] }))
    expect(done.sessions[0].endedAt).toBeTruthy()
  })
  it('keeps the newer weekly plan edit', () => {
    const local = blob({ plan: ['r1', null, null, null, null, null, null], planAt: '2026-12-01T00:00:00Z' })
    const remote = blob({ plan: [null, 'r2', null, null, null, null, null], planAt: '2026-12-05T00:00:00Z' })
    expect(mergeGym(local, remote).plan[1]).toBe('r2')
    expect(mergeGym(remote, local).plan[1]).toBe('r2')
  })
  it('unions routines and honours routine deletes', () => {
    const r = (id: string) => ({ id, name: id, exercises: ['Squat'], createdAt: '2026-12-01T00:00:00Z' })
    const m = mergeGym(blob({ routines: [r('x')] }), blob({ routines: [r('y'), r('z')], tombs: { sessions: {}, routines: { z: '2026-12-04T00:00:00Z' } } }))
    expect(m.routines.map((x) => x.id).sort()).toEqual(['x', 'y'])
  })
})

describe('removal tracking on this device', () => {
  beforeEach(() => localStorage.clear())
  it('remembers a deleted session and a deleted routine', () => {
    saveSessions('u1', [sess('a', 1), sess('b', 1)])
    saveSessions('u1', [sess('b', 1)])
    saveRoutines('u1', [{ id: 'r1', name: 'Push', exercises: ['Bench press'], createdAt: '2026-12-01T00:00:00Z' }])
    saveRoutines('u1', [])
    const t = loadTombs('u1')
    expect(Object.keys(t.sessions)).toEqual(['a'])
    expect(Object.keys(t.routines)).toEqual(['r1'])
    expect(loadSessions('u1').map((s) => s.id)).toEqual(['b'])
  })
  it('does not record anything when nothing was removed', () => {
    saveSessions('u2', [sess('a', 1)])
    saveSessions('u2', [sess('a', 2)])
    expect(loadTombs('u2').sessions).toEqual({})
  })
})
