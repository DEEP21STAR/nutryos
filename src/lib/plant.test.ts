import { describe, expect, it } from 'vitest'
import { plantFor, plantLine } from '@/lib/plant'

describe('streak plant', () => {
  it('is only a seed at zero, and never shrinks as the streak grows', () => {
    expect(plantFor(0)).toMatchObject({ height: 0, leaves: 0, flowers: 0, bud: false })
    for (let d = 1; d < 130; d++) {
      expect(plantFor(d).height).toBeGreaterThan(plantFor(d - 1).height)
      expect(plantFor(d).leaves).toBeGreaterThanOrEqual(plantFor(d - 1).leaves)
    }
  })
  it('one leaf a day, a bud before the first flower, flowers at 7, 30 and 100', () => {
    expect(plantFor(3).leaves).toBe(3)
    expect([3, 4, 6, 7].map((d) => plantFor(d).bud)).toEqual([false, true, true, false])
    expect([6, 7, 29, 30, 99, 100].map((d) => plantFor(d).flowers)).toEqual([0, 1, 1, 2, 2, 3])
  })
  it('says the true number of days left', () => {
    expect(plantLine(6, true)).toBe('1 more day until it flowers.')
    expect(plantLine(9, true)).toBe('21 more days until the next flower.')
    expect(plantLine(9, false)).toMatch(/today/)
    expect(plantLine(140, true)).toBe('In full bloom.')
  })
})
