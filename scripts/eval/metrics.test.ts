import { describe, expect, it } from 'vitest'
// @ts-expect-error plain JS module shared with the eval runner
import { matchItems, nameSim, scoreMeal, summarize, tokens } from './metrics.mjs'
// @ts-expect-error plain JS module
import { typicalRange as evalRange } from './plausibility.mjs'
import { typicalRange as appRange } from '../../src/lib/portionGuard'

const table: Record<string, number> = { rice: 130, chicken: 165, egg: 143, peas: 81 }
const kcalFn = (name: string, g: number, override?: number) => {
  const per = override ?? Object.entries(table).find(([k]) => name.toLowerCase().includes(k))?.[1]
  return per === undefined ? null : (per * g) / 100
}

describe('names', () => {
  it('normalises case, plurals and filler words', () => {
    expect(tokens('Cooked White Rice')).toEqual(['white', 'rice'])
    expect(tokens('boiled eggs')).toEqual(['boiled', 'egg'])
  })
  it('similarity is over the shorter name', () => {
    expect(nameSim('rice', 'white rice')).toBe(1)
    expect(nameSim('rice', 'chicken breast')).toBe(0)
    expect(nameSim('', 'rice')).toBe(0)
  })
})

describe('matching', () => {
  it('pairs one to one, best first, and reports missed and extra', () => {
    const truth = [{ name: 'white rice', grams: 200 }, { name: 'chicken breast', grams: 150 }, { name: 'peas', grams: 60 }]
    const pred = [{ name: 'rice', grams: 250 }, { name: 'grilled chicken', grams: 140 }, { name: 'gravy', grams: 50 }]
    const m = matchItems(truth, pred)
    expect(m.pairs).toHaveLength(2)
    expect(m.missed.map((x: { name: string }) => x.name)).toEqual(['peas'])
    expect(m.extra.map((x: { name: string }) => x.name)).toEqual(['gravy'])
  })
  it('one predicted item cannot match two truth items', () => {
    const m = matchItems([{ name: 'rice', grams: 100 }, { name: 'rice pudding', grams: 100 }], [{ name: 'rice', grams: 100 }])
    expect(m.pairs).toHaveLength(1)
  })
})

describe('scoreMeal', () => {
  const truth = [{ name: 'white rice', grams: 200 }, { name: 'chicken breast', grams: 100 }]
  it('perfect prediction: zero error, full recall and precision', () => {
    const r = scoreMeal(truth, [{ name: 'rice', grams: 200 }, { name: 'chicken', grams: 100 }], kcalFn)
    expect(r.itemRecall).toBe(1)
    expect(r.itemPrecision).toBe(1)
    expect(r.gramErrPct).toEqual([0, 0])
    expect(r.kcalErrPct).toBe(0)
  })
  it('signed gram error and total kcal error', () => {
    const r = scoreMeal(truth, [{ name: 'rice', grams: 300 }, { name: 'chicken', grams: 100 }], kcalFn)
    expect(r.gramErrPct).toEqual([50, 0])
    // truth 260 + 165 = 425; predicted 390 + 165 = 555 -> +30.6%
    expect(r.kcalErrPct).toBe(30.6)
  })
  it('a food missing from the table makes the kcal figure unavailable, not wrong', () => {
    const r = scoreMeal(truth, [{ name: 'rice', grams: 200 }, { name: 'mystery goo', grams: 100 }], kcalFn)
    expect(r.kcalComplete).toBe(false)
    expect(r.kcalErrPct).toBeNull()
  })
  it('a truth kcal override beats the table (packaged food with a label)', () => {
    const r = scoreMeal([{ name: 'protein bar', grams: 60, kcalPer100g: 400 }], [{ name: 'protein bar', grams: 60 }], (n: string, g: number, o?: number) => ((o ?? 350) * g) / 100)
    expect(r.truthKcal).toBe(240)
    expect(r.predKcal).toBe(210)
  })
})

describe('summarize', () => {
  it('absolute error, lean, within-20% rate and median', () => {
    const results = [
      { itemRecall: 1, itemPrecision: 1, gramErrPct: [10, -30], kcalErrPct: 10 },
      { itemRecall: 0.5, itemPrecision: 1, gramErrPct: [50], kcalErrPct: -40 },
      { itemRecall: 1, itemPrecision: 0.5, gramErrPct: [], kcalErrPct: null },
    ]
    const s = summarize(results)
    expect(s.meals).toBe(3)
    expect(s.itemRecall).toBe(83.3)
    expect(s.gramMAPE).toBe(30)
    expect(s.gramBias).toBe(10)
    expect(s.gramWithin20).toBe(33.3)
    expect(s.kcalMeals).toBe(2)
    expect(s.kcalMAPE).toBe(25)
    expect(s.kcalBias).toBe(-15)
    expect(s.kcalWithin20).toBe(50)
  })
})

describe('plausibility table parity with the app', () => {
  it('gives the same range as src/lib/portionGuard.ts for a spread of food names', () => {
    for (const n of ['banana', 'fried egg', 'white rice cooked', 'olive oil', 'chicken breast', 'caesar salad', 'tomato sauce', 'cheese slice', 'sausage', 'toast', 'apple pie', 'spaceship', 'flat white coffee', 'cheeseburger', 'beef curry', 'greek yoghurt', 'hot chips', 'blueberry muffin', 'baked beans', 'bacon']) {
      expect(evalRange(n)).toEqual(appRange(n)?.typical ?? null)
    }
  })
})
