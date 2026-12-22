import { beforeEach, describe, expect, it } from 'vitest'
import { parseSetPhrase, numberWordsToDigits } from '@/lib/setPhrase'
import { parsePrivateText } from '@/lib/privateTextParser'
import { loadCuratedFoods, type CuratedFood } from '@/lib/curatedFoods'
import { EXERCISES, type StrengthSession } from '@/lib/strength'
import { calculateGoals, minimumCalories, goalWasRaised } from '@/lib/bmr'
import { mergeGym, type GymBlob } from '@/lib/gymSync'
import { EMPTY_PLAN, personalBests, progressionHint } from '@/lib/gymStats'
import { jointAngle, type Landmark } from '@/lib/repCounter'
import { getStreakFreezeStatus, spendFreeze } from '@/lib/streakFreeze'
import { isLoggedOn } from '@/lib/stats'
import type { Meal } from '@/lib/types'

/** Regression tests for the 2026-12-22 audit: each one failed before its fix. */
const foods: CuratedFood[] = await loadCuratedFoods()
const parse = (t: string) => parsePrivateText(t, foods)
const g = (t: string) => parse(t).map((p) => p.estimatedGrams)
const names = (t: string) => parse(t).map((p) => p.name)

describe('food text: things you did NOT have are never logged', () => {
  it.each([
    ['coffee with no sugar', ['coffee']],
    ['flat white without sugar', ['flat white']],
    ['toast with no butter', ['toast']],
    ['toast without any butter and two eggs', ['toast', 'egg']],
  ])('%s', (t, want) => expect(names(t)).toEqual(want))
  it('"black coffee no milk" is not coffee with milk', () => {
    expect(parse('black coffee no milk')).toHaveLength(1)
    expect(names('black coffee no milk')[0]).not.toMatch(/milk/)
  })
  it('"i did not have any milk" logs nothing', () => expect(parse('i did not have any milk')).toEqual([]))
  it('a sugar-free soft drink stays sugar-free', () => {
    expect(parse('coke no sugar')[0].matchedId).toBe(parse('coke zero')[0].matchedId)
    expect(parse('coke no sugar')[0].matchedId).not.toBe(parse('coke')[0].matchedId)
  })
})

describe('food text: quantities', () => {
  it('reads thousands separators', () => {
    expect(g('1,200 g chicken breast')).toEqual([1200])
    expect(g('1,000 ml milk')).toEqual([1000])
  })
  it('still splits a list written without spaces', () => expect(parse('toast,2 eggs')).toHaveLength(2))
  it('reads fractions of a unit', () => {
    expect(g('two thirds of a cup of rice')[0]).toBeCloseTo(120, 0)
    expect(g('a third of a cup of oats')[0]).toBeCloseTo(g('1 cup of oats')[0] / 3, 0)
    expect(g('three quarters of a cup of rice')[0]).toBeCloseTo(135, 0)
    expect(g('half of a banana')).toEqual([60])
    expect(g('a cup and a half of rice')).toEqual([270])
  })
  it('"X and a half Y" is two foods', () => {
    expect(names('chicken breast and a half banana')).toEqual(['chicken breast', 'banana'])
    expect(g('two eggs and a half avocado')).toEqual([100, 75])
    expect(g('two and a half eggs')).toEqual([125])
  })
  it('millilitres never multiply a whole serving', () => expect(g('fifteen hundred ml water')).toEqual([1500]))
})

describe('a real food is never "corrected" into a different one', () => {
  it.each(['salad', 'salami', 'beetroot salad', 'beets', 'goat', 'toffee', 'mints', 'ginger', 'mustard', 'ravioli', 'curry', 'soup', 'scallops'])('%s', (t) => {
    for (const speech of [false, true]) {
      const hit = parsePrivateText(t, foods, { fromSpeech: speech })[0]
      expect(hit.matchedId ?? 'none').toMatch(/^(none|beetroot.*)$/)
    }
  })
  it('real typos are still understood', () => {
    expect(parse('protien powder')[0].matchedId).toBe('whey-protein-powder')
    expect(parse('bannana')[0].name).toBe('banana')
    expect(parse('chedar cheese')[0].name).toBe('cheddar cheese')
  })
})

describe('spoken sets', () => {
  const p = (t: string) => parseSetPhrase(t, EXERCISES)
  it('ignores the full stop dictation adds', () => {
    expect(p('three sets of ten at fifty.')).toMatchObject({ sets: 3, reps: 10, weightKg: 50 })
  })
  it('keeps two numbers said in a row apart', () => {
    expect(numberWordsToDigits('sixty twelve')).toBe('60 12')
    expect(numberWordsToDigits('ten ten')).toBe('10 10')
    expect(numberWordsToDigits('one twenty for five')).toBe('120 for 5')
    expect(p('bench press sixty twelve')).toMatchObject({ weightKg: 60, reps: 12 })
  })
  it('keeps the number of sets when it is said last or on its own', () => {
    expect(p('leg press 200 kg 10 reps 3 sets')).toMatchObject({ sets: 3, reps: 10, weightKg: 200 })
    expect(p('bench press 60kg for 8 reps for 3 sets')).toMatchObject({ sets: 3, reps: 8, weightKg: 60 })
  })
  it('converts pounds', () => expect(p('bench press 135 pounds for 8')).toMatchObject({ weightKg: 61.2, reps: 8 }))
  it('reads sets x reps when the weight is said separately', () => {
    expect(p('deadlift 3 x 10 at 50')).toMatchObject({ sets: 3, reps: 10, weightKg: 50 })
    expect(p('squat 5x5 at 100 kg')).toMatchObject({ sets: 5, reps: 5, weightKg: 100 })
    expect(p('bench press 60 x 8')).toMatchObject({ sets: 1, reps: 8, weightKg: 60 })
    expect(p('bench press 60 kg x 8')).toMatchObject({ sets: 1, reps: 8, weightKg: 60 })
  })
  it('never files a named lift under whatever is in the box', () => {
    expect(p('squat 100 for 5')?.exercise).toBe('Squat')
    expect(p('bodyweight pull ups 10 reps')).toMatchObject({ exercise: 'Pull-up', weightKg: 0, reps: 10 })
    expect(p('push up 20 reps')?.exercise).toBe('Push-up')
  })
})

describe('gym sync', () => {
  const s = (sets: number, editedAt?: string): StrengthSession => ({
    id: 'a', startedAt: '2026-12-01T10:00:00Z', endedAt: '2026-12-01T11:00:00Z', editedAt,
    exercises: [{ name: 'Bench press', sets: Array.from({ length: sets }, () => ({ weightKg: 60, reps: 8, at: '' })) }],
  })
  const b = (x: StrengthSession): GymBlob => ({ sessions: [x], routines: [], plan: [...EMPTY_PLAN], planAt: '', tombs: { sessions: {}, routines: {} } })
  const count = (m: GymBlob) => m.sessions[0].exercises[0].sets.length
  it('a deleted set stays deleted, whichever side the edit was made on', () => {
    const edited = b(s(2, '2026-12-02T00:00:00Z'))
    for (const old of [b(s(3)), b(s(3, '2026-12-01T11:00:00Z'))]) {
      expect(count(mergeGym(edited, old))).toBe(2)
      expect(count(mergeGym(old, edited))).toBe(2)
    }
  })
})

describe('gym numbers', () => {
  it('keeps quarter-kilo steps', () => expect(progressionHint([{ weightKg: 20, reps: 10 }])?.text).toContain('21.25 kg'))
  it('repeating a best does not move its date', () => {
    const mk = (id: string, at: string): StrengthSession => ({ id, startedAt: at, endedAt: at, exercises: [{ name: 'Row', sets: [{ weightKg: 50, reps: 8, at }] }] })
    expect(personalBests([mk('1', '2026-12-01T00:00:00Z'), mk('2', '2026-12-08T00:00:00Z')])[0].best1RMAt).toBe('2026-12-01T00:00:00Z')
  })
  it('measures joint angles in real proportions, not squashed ones', () => {
    // A true 90 degree knee in a 480 x 640 portrait picture, as the pose model reports it (0..1 on each axis).
    const px = (x: number, y: number): Landmark => ({ x: x / 480, y: y / 640, visibility: 1 })
    const lm: Landmark[] = []
    lm[23] = px(100, 100); lm[25] = px(200, 200); lm[27] = px(100, 300)
    expect(jointAngle('squat', lm, 480 / 640)).toBeCloseTo(90, 5)
  })
})

describe('calorie goal floor', () => {
  const small = { sex: 'female' as const, age: 60, heightCm: 150, weightKg: 50, activityLevel: 'sedentary' as const, goalDirection: 'lose' as const, goalRateKgPerWeek: 0.5 }
  it('never sets a loss goal below the minimum, or above what the person burns', () => {
    expect(minimumCalories('female')).toBe(1200)
    const maintain = calculateGoals({ ...small, goalDirection: 'maintain' }).calorieGoal
    expect(calculateGoals(small).calorieGoal).toBe(Math.min(1200, maintain))
    expect(goalWasRaised(small)).toBe(true)
  })
  it('leaves an ordinary goal alone', () => {
    const a = { ...small, sex: 'male' as const, age: 32, heightCm: 178, weightKg: 80, activityLevel: 'moderate' as const }
    expect(goalWasRaised(a)).toBe(false)
  })
})

describe('days', () => {
  beforeEach(() => localStorage.clear())
  const meal = (d: Date): Meal => ({ id: d.toISOString(), photoDataUrl: '', items: [], loggedAt: d.toISOString() }) as Meal
  const day = (n: number) => new Date(2026, 5, n, 12)
  it("yesterday's meal is not today's", () => {
    expect(isLoggedOn(meal(day(1)), day(1))).toBe(true)
    expect(isLoggedOn(meal(day(1)), day(2))).toBe(false)
  })
  it('a streak freeze can be earned again after a streak breaks', () => {
    const run = (from: number) => Array.from({ length: 7 }, (_, i) => meal(day(from + i)))
    expect(getStreakFreezeStatus(run(1), day(7)).freezesAvailable).toBe(1)
    spendFreeze('2026-06-08')
    getStreakFreezeStatus([...run(1), meal(day(12))], day(12))
    expect(getStreakFreezeStatus([...run(1), ...run(12)], day(18)).freezesAvailable).toBe(1)
  })
})
