import { describe, expect, it } from 'vitest'
import { buildMesh, clampAngle, MAX_YAW, normaliseDepth } from '@/lib/depth/depthMesh'

describe('normaliseDepth', () => {
  it('stretches the range to 0..1 and ignores a single extreme pixel', () => {
    const w = 20, h = 20, d = new Uint8ClampedArray(w * h)
    for (let i = 0; i < d.length; i++) d[i] = 100 + (i % 40) // 100..139
    d[5] = 255 // a hot pixel
    const out = normaliseDepth(d, w, h, 0)
    expect(Math.min(...out)).toBe(0)
    expect(out[5]).toBe(1)
    const mid = out[100]
    expect(mid).toBeGreaterThan(0); expect(mid).toBeLessThan(1)
  })
  it('smoothing keeps values in range', () => {
    const d = new Uint8ClampedArray(100).map((_, i) => (i % 2) * 255)
    const out = normaliseDepth(d, 10, 10, 2)
    expect(Math.min(...out)).toBeGreaterThanOrEqual(0); expect(Math.max(...out)).toBeLessThanOrEqual(1)
  })
})

describe('buildMesh', () => {
  it('a flat photo makes a full grid', () => {
    const m = buildMesh(new Float32Array(16).fill(0.5), 4, 4, 8)
    expect(m.uv.length / 2).toBe(9 * 9)
    expect(m.index.length / 6).toBe(8 * 8)
  })
  it('leaves a gap at a sharp depth edge instead of stretching across it', () => {
    const w = 10, h = 10, d = new Float32Array(w * h)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d[y * w + x] = x < 5 ? 0.9 : 0.1 // near on the left, far on the right
    const flat = buildMesh(new Float32Array(w * h).fill(0.5), w, h, 10).index.length
    const edge = buildMesh(d, w, h, 10).index.length
    expect(edge).toBeLessThan(flat)
  })
})

describe('clampAngle', () => {
  it('never lets the photo turn past the limit', () => {
    expect(clampAngle(2, MAX_YAW)).toBe(MAX_YAW)
    expect(clampAngle(-2, MAX_YAW)).toBe(-MAX_YAW)
    expect(clampAngle(0.1, MAX_YAW)).toBe(0.1)
  })
})
