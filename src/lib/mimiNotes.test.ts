import { describe, expect, it } from 'vitest'
import { findMimiExercise, mimiLabel } from '@/lib/mimiNotes'
import { MIMI_EXERCISES } from '@/data/mimiExercises'

describe('Mimi notes matching', () => {
  it('every exercise has cues and a usable id', () => {
    expect(MIMI_EXERCISES.length).toBeGreaterThanOrEqual(12)
    for (const e of MIMI_EXERCISES) { expect(e.id).toMatch(/^[a-z0-9-]+$/); expect(e.cues.length).toBeGreaterThan(0) }
  })
  it('finds the formal name and the names people type', () => {
    expect(findMimiExercise('Back squat')?.id).toBe('barbell-back-squat')
    expect(findMimiExercise('squat')?.id).toBe('barbell-back-squat')
    expect(findMimiExercise('RDL')?.id).toBe('romanian-deadlift')
    expect(findMimiExercise('Barbell bench press')?.id).toBe('bench-press')
    expect(findMimiExercise('OHP')?.id).toBe('overhead-press')
    expect(findMimiExercise('Hip thrust')?.id).toBe('barbell-hip-thrust')
    expect(findMimiExercise('lat pulldown')?.id).toBe('lat-pulldown')
    expect(findMimiExercise('Bulgarian split squat')?.name).toBe('Bulgarian Split Squat') // from the larger library
  })
  it('refuses near-misses instead of giving the wrong coaching', () => {
    expect(findMimiExercise('Front squat')).toBeNull()
    expect(findMimiExercise('Incline bench press')).toBeNull()
    expect(findMimiExercise('Zercher squat')).toBeNull()
    expect(findMimiExercise('')).toBeNull()
  })
  it('progression and regression always show as readable names, never raw ids', () => {
    for (const e of MIMI_EXERCISES) {
      for (const id of [e.progression, e.regression]) {
        if (!id) continue
        const label = mimiLabel(id)
        expect(label, `${e.id}: ${id}`).toBeTruthy()
        expect(label).not.toMatch(/[-_]/)
      }
    }
    expect(mimiLabel('front-squat')).toBe('Front squat')
    expect(mimiLabel('goblet-squat')).toBe('Goblet Squat')
  })
})
