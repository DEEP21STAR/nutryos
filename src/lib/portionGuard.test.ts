import { describe, expect, it } from 'vitest'
import { bigMealNote, checkPortion, kcalRange, suggestedGrams, typicalRange } from './portionGuard'

describe('typicalRange', () => {
  it('matches the specific class first (fried rice is rice, olive oil is fat, not a salad)', () => {
    expect(typicalRange('fried rice')?.label).toBe('rice, pasta or grains')
    expect(typicalRange('olive oil')?.label).toBe('fat or dressing')
    expect(typicalRange('chicken caesar salad')?.label).toBe('meat or fish') // meat rule is listed before vegetables
    expect(typicalRange('spaceship')).toBeNull()
  })
})

describe('checkPortion', () => {
  it('is quiet about a normal portion and about unknown foods', () => {
    expect(checkPortion('cooked white rice', 180)).toBeNull()
    expect(checkPortion('mystery dish', 5000)).toBeNull()
  })
  it('flags a clearly large and a clearly small portion with the typical range', () => {
    const big = checkPortion('white rice cooked', 900)!
    expect(big.level).toBe('high')
    expect(big.typical).toEqual([60, 500])
    expect(big.message).toContain('60 to 500 g')
    const small = checkPortion('boiled egg', 5)!
    expect(small.level).toBe('low')
    expect(suggestedGrams(small)).toBe(40)
    expect(suggestedGrams(big)).toBe(500)
  })
  it('uses a known serving size first: over 3.5x or under 0.2x of it is flagged', () => {
    expect(checkPortion('anything', 300, 100)).toBeNull()
    expect(checkPortion('anything', 400, 100)?.level).toBe('high')
    expect(checkPortion('anything', 10, 100)?.level).toBe('low')
  })
  it('ignores unusable weights', () => {
    for (const g of [0, -5, NaN, Infinity]) expect(checkPortion('rice', g)).toBeNull()
  })
})

describe('kcalRange and bigMealNote', () => {
  it('gives x0.8 to x1.25 rounded to 10', () => {
    expect(kcalRange(500)).toEqual({ low: 400, high: 630 })
    expect(kcalRange(0)).toBeNull()
    expect(kcalRange(NaN)).toBeNull()
  })
  it('notes only a very large meal', () => {
    expect(bigMealNote(1800)).toBeNull()
    expect(bigMealNote(2400)).toContain('2400 kcal')
    expect(bigMealNote(NaN)).toBeNull()
  })
})
