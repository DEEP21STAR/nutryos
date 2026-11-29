import { describe, expect, it } from 'vitest'
import { liftPattern } from '@/lib/liftPattern'

describe('liftPattern', () => {
  it.each([
    ['Back Squat', 'squat'], ['Walking Lunge', 'squat'], ['Leg Press', 'squat'],
    ['Bench Press', 'bench'], ['Incline Dumbbell Press', 'press'], ['Push-up', 'bench'],
    ['Deadlift', 'deadlift'], ['Romanian Deadlift', 'deadlift'], ['Hip Thrust', 'deadlift'],
    ['Barbell Row', 'row'], ['Lat Pulldown', 'row'], ['Pull-up', 'row'],
    ['Overhead Press', 'press'], ['Seated Shoulder Press', 'press'],
    ['Barbell Curl', 'curl'], ['Triceps Pushdown', 'curl'],
    ['Something Unknown', 'squat'],
  ])('%s -> %s', (n, p) => expect(liftPattern(n)).toBe(p))
})
