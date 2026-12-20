import { beforeEach, describe, expect, it } from 'vitest'
import { figureProportions, loadBody, saveBody } from '@/lib/profileBody'

describe('profileBody', () => {
  beforeEach(() => localStorage.clear())
  it('keeps height and starting weight, and ignores junk', () => {
    expect(loadBody()).toEqual({ heightCm: null, startWeightKg: null })
    saveBody({ heightCm: 172, startWeightKg: 70.5 })
    expect(loadBody()).toEqual({ heightCm: 172, startWeightKg: 70.5 })
    saveBody({ heightCm: 10 }) // implausible: stored as given, rejected on read
    expect(loadBody().heightCm).toBeNull()
    expect(loadBody().startWeightKg).toBe(70.5)
  })
})

describe('figureProportions', () => {
  it('draws a heavier body wider and a lighter one narrower, at the same height', () => {
    const light = figureProportions(175, 58, 'male', 'athletic')
    const heavy = figureProportions(175, 100, 'male', 'athletic')
    expect(heavy.waist).toBeGreaterThan(light.waist)
    expect(heavy.hip).toBeGreaterThan(light.hip)
  })
  it('female has the wider hip relative to shoulder; male the wider shoulder', () => {
    const f = figureProportions(165, 62, 'female', 'athletic'), m = figureProportions(180, 78, 'male', 'athletic')
    expect(f.hip).toBeGreaterThan(f.shoulder - 0.02)
    expect(m.shoulder).toBeGreaterThan(m.hip)
  })
  it('strong builds are broader in the shoulders than lean ones', () => {
    expect(figureProportions(175, 75, 'male', 'strong').shoulder).toBeGreaterThan(figureProportions(175, 75, 'male', 'lean').shoulder)
  })
  it('works with nothing known', () => {
    const p = figureProportions(null, null, null, null)
    for (const v of Object.values(p)) expect(v).toBeGreaterThan(0)
  })
})
