import { describe, expect, it } from 'vitest'
import { COLS, isStill, newLiquid, splash, step } from '@/lib/liquid'

const run = (q: ReturnType<typeof newLiquid>, s: number, tilt: number, target: number) => { for (let i = 0; i < s * 120; i++) step(q, tilt, target) }

describe('liquid surface', () => {
  it('sloshes after a splash, keeps its volume, then settles', () => {
    const q = newLiquid(0.5)
    splash(q, 0.5, 60); run(q, 0.05, 0, 0.5)
    expect(isStill(q, 0, 0.5)).toBe(false)
    expect(Math.abs(q.h.reduce((a, b) => a + b, 0) / COLS)).toBeLessThan(1e-3)
    run(q, 6, 0, 0.5)
    expect(isStill(q, 0, 0.5)).toBe(true)
  })
  it('ends exactly at the true amount and at the tilt', () => {
    const q = newLiquid(0.1)
    run(q, 6, 0.3, 0.8)
    expect(q.level).toBeCloseTo(0.8, 2)
    expect(q.angle).toBeCloseTo(0.3, 2)
  })
  it('stays finite under hard shaking', () => {
    const q = newLiquid(0.9)
    for (let i = 0; i < 400; i++) { splash(q, Math.random(), 200); step(q, i % 2 ? 0.5 : -0.5, 0.9) }
    expect([...q.h, ...q.v, q.angle, q.level].every(Number.isFinite)).toBe(true)
  })
})
