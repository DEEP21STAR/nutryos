import { describe, expect, it } from 'vitest'
import { loadExerciseLibrary, searchExerciseLibrary } from '@/lib/exerciseLibrary'

describe('exercise library', () => {
  it('loads the large open library plus Mimi and finds the lifts the short list missed', async () => {
    const lib = await loadExerciseLibrary()
    expect(lib.length).toBeGreaterThan(900)
    const incline = searchExerciseLibrary(lib, 'incline bench press', 8)
    expect(incline.length).toBeGreaterThan(2)
    for (const n of incline) expect(n.toLowerCase()).toMatch(/incline/)
    expect(searchExerciseLibrary(lib, 'db curl', 5).join('|').toLowerCase()).toMatch(/dumbbell/)
    expect(searchExerciseLibrary(lib, 'bulgarian split squat', 3)[0]).toMatch(/Bulgarian/i)
    expect(searchExerciseLibrary(lib, 'xqzv blorp', 5)).toEqual([])
  })
  it('ignores plurals and returns nothing for an empty query or before it has loaded', async () => {
    const lib = await loadExerciseLibrary()
    expect(searchExerciseLibrary(lib, 'lunges', 3).length).toBeGreaterThan(0)
    expect(searchExerciseLibrary(lib, '   ', 3)).toEqual([])
    expect(searchExerciseLibrary(null, 'squat', 3)).toEqual([])
  })
})
