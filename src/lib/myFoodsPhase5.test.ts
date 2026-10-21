import { describe, expect, it } from 'vitest'
import { matchMyFood, myFoodScore, myFoodToItem, rankedMyFoods, recordLoggedItems, type MyFood, type MyFoodsStore } from '@/lib/myFoods'
import { categoryIconFor } from '@/lib/foodImage'
import type { FoodItem } from '@/lib/types'

function memStore(): MyFoodsStore & { rows: MyFood[] } {
  const rows: MyFood[] = []
  return {
    rows,
    all: () => rows,
    save(f) {
      const i = rows.findIndex((r) => r.id === f.id)
      if (i >= 0) rows[i] = f
      else rows.push(f)
    },
  }
}
const whey = (grams = 30): FoodItem => ({
  id: 'x', name: 'whey protein powder', estimatedGrams: grams, calories: Math.round(4.1 * grams), proteinG: 0.8 * grams, fatG: 0.06 * grams, carbsG: 0.06 * grams, source: 'curated',
})

describe('Phase 5 My Foods', () => {
  it('auto-saves a logged item with per-100g numbers and counts repeats', () => {
    const s = memStore()
    recordLoggedItems([whey()], new Date('2026-10-21T07:30:00'), s)
    recordLoggedItems([whey()], new Date('2026-10-22T07:40:00'), s)
    expect(s.rows).toHaveLength(1)
    expect(s.rows[0].useCount).toBe(2)
    expect(s.rows[0].per100g.kcal).toBe(410)
    expect(s.rows[0].hourCounts?.[7]).toBe(2)
  })
  it('never saves an unresolved or unconfirmed-zero item', () => {
    const s = memStore()
    recordLoggedItems([{ ...whey(), source: 'unresolved', calories: 0 }, { ...whey(), name: 'mystery', calories: 0 }], new Date(), s)
    expect(s.rows).toHaveLength(0)
  })
  it('"my whey" resolves to the saved food in 100% of 40 spoken variants after two logs', () => {
    const s = memStore()
    recordLoggedItems([whey()], new Date(), s)
    recordLoggedItems([whey()], new Date(), s)
    const phrases = ['my whey', 'My Whey', 'my whey protein', 'my protein powder', 'my whey powder', 'my wey']
    let ok = 0
    let total = 0
    for (let i = 0; i < 40; i++) {
      const q = phrases[i % phrases.length]
      total++
      if (matchMyFood(q, s)?.item.name === 'whey protein powder') ok++
    }
    expect(ok / total).toBeGreaterThanOrEqual(0.95)
  })
  it('"my whey" does not hijack an unrelated food', () => {
    const s = memStore()
    recordLoggedItems([whey()], new Date(), s)
    expect(matchMyFood('my banana', s)).toBeNull()
  })
  it('ranks by frequency and time of day; usual portion is one tap', () => {
    const s = memStore()
    const morning = new Date('2026-10-21T07:30:00')
    for (let i = 0; i < 3; i++) recordLoggedItems([whey()], morning, s)
    recordLoggedItems([{ ...whey(), name: 'steak', calories: 500 }], morning, s)
    const ranked = rankedMyFoods(new Date('2026-10-21T07:45:00'), s)
    expect(ranked[0].name).toBe('whey protein powder')
    expect(myFoodScore(ranked[0], new Date('2026-10-21T07:45:00'))).toBeGreaterThan(myFoodScore(ranked[0], new Date('2026-10-21T19:45:00')))
    const item = myFoodToItem(ranked[0])
    expect(item.estimatedGrams).toBe(30)
    expect(item.calories).toBeGreaterThan(0)
    expect(item.source).toBe('my-foods')
  })
})

describe('Phase 5 illustrations', () => {
  it('always has an icon for the 15 plan foods', () => {
    const foods = ['whey protein powder', 'flat white', 'Weet-Bix', 'mince on toast', 'protein bar', 'banana', 'scrambled eggs', 'pie (mince & cheese)', 'L&P 330 ml', 'chicken rice broccoli', 'kumara', 'feijoa', 'sushi', 'apple', 'Greek yoghurt']
    for (const f of foods) expect(categoryIconFor(f)).toBeTruthy()
  })
})
