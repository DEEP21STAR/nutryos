import { describe, expect, it } from 'vitest'
import { loadFoodIndex, searchFoods, stem, tokenize } from '@/lib/foodIndex'

describe('tokenize / stem', () => {
  it('meets mash, mashed and mashing in the middle', () => {
    expect(stem('mashed')).toBe(stem('mash'))
    expect(stem('potatoes')).toBe(stem('potato'))
    expect(tokenize('Potatoes, mashed, home-prepared, whole milk and butter added')).toContain('mash')
  })
})

describe('the real databases', () => {
  it('load completely and find the foods the app used to miss', async () => {
    const foods = await loadFoodIndex()
    expect(foods.length).toBeGreaterThan(9000)
    const top = (q: string) => searchFoods(foods, q, 3).map((m) => m.name)
    expect(top('potato mash')[0]).toMatch(/mashed/i)
    expect(top('lamb cutlets').join('|')).toMatch(/cutlet/i)
    expect(top('big mac').join('|')).toMatch(/BIG MAC/i)
    expect(top('prawns').join('|')).toMatch(/shrimp|prawn/i)
    expect(top('xqzv blorp')).toEqual([])
  })
  it('prefers the NZ/AU entry and the cooked form for everyday words', async () => {
    const foods = await loadFoodIndex()
    const m = searchFoods(foods, 'chicken breast', 1)[0]
    expect(m.db).toBe('AFCD')
    expect(m.name).not.toMatch(/raw/i)
    expect(searchFoods(foods, 'raw chicken breast', 1)[0].name).toMatch(/raw/i)
  })
  it('finds the food itself, not a dressing, powder or paste made for it', async () => {
    const foods = await loadFoodIndex()
    const top = (q: string) => searchFoods(foods, q, 1)[0]
    expect(top('green salad').name).toMatch(/^lettuce/i)
    expect(top('green salad').per100g.kcal).toBeLessThan(30)
    expect(top('caesar salad')).toBeUndefined() // not in the tables: asks for numbers instead of logging dressing
    expect(top('salad dressing').name).toMatch(/dressing/i)
    expect(top('mustard').name).toMatch(/^mustard, (cream|prepared)/i)
    expect(top('goat').name).toMatch(/^goat/i)
    expect(top('soup').per100g.kcal).toBeLessThan(120)
    expect(top('curry powder').name).toMatch(/curry powder/i)
  })
  it('does not accept one shared word out of a long query', async () => {
    const foods = await loadFoodIndex()
    const m = searchFoods(foods, 'quantum chicken spaceship pudding', 3)
    for (const x of m) expect(x.coverage).toBeGreaterThanOrEqual(0.5)
  })
})
