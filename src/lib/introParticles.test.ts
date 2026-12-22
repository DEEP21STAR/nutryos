import { describe, expect, it } from 'vitest'
import { buildParticles, FLOATS, RINGS } from '@/lib/introParticles'

describe('intro particles', () => {
  const n = 4000, d = buildParticles(n)
  it('is the same film every time, with no bad numbers', () => {
    expect(d.length).toBe(n * FLOATS)
    expect(d.every(Number.isFinite)).toBe(true)
    expect(buildParticles(n)).toEqual(d)
  })
  it('lands every particle on one of the four Today rings', () => {
    for (let i = 0; i < n; i++) {
      const r = Math.hypot(d[i * FLOATS + 6], d[i * FLOATS + 7])
      expect(RINGS.some((g) => Math.abs(r - g.r) <= g.w / 2 + 1e-5)).toBe(true)
    }
  })
  it('keeps the food on the plate', () => {
    for (let i = 0; i < n; i++) expect(Math.hypot(d[i * FLOATS + 3], d[i * FLOATS + 5])).toBeLessThan(1.03)
  })
})
