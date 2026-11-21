import { describe, expect, it } from 'vitest'
import { applyStyle, boxBlur, pixelate, posterize, sobelEdges, toon, type Rgba } from './avatarStyle'

function solid(w: number, h: number, rgb: [number, number, number]): Rgba {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let i = 0; i < w * h; i++) { data[i * 4] = rgb[0]; data[i * 4 + 1] = rgb[1]; data[i * 4 + 2] = rgb[2]; data[i * 4 + 3] = 255 }
  return { data, width: w, height: h }
}
/** Left half black, right half white. */
function halves(w: number, h: number): Rgba {
  const img = solid(w, h, [0, 0, 0])
  for (let y = 0; y < h; y++) for (let x = w / 2; x < w; x++) { const i = (y * w + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 255 }
  return img
}

describe('posterize', () => {
  it('snaps to the evenly spaced levels and keeps alpha and size', () => {
    const img = solid(2, 2, [10, 130, 250])
    const p = posterize(img, 3) // levels 0, 127.5 -> 128, 255
    expect([p.data[0], p.data[1], p.data[2], p.data[3]]).toEqual([0, 128, 255, 255])
    expect(p.width).toBe(2)
    expect(img.data[0]).toBe(10) // the input is not changed
  })
})

describe('boxBlur', () => {
  it('flattens a single bright pixel into its neighbours', () => {
    const img = solid(5, 5, [0, 0, 0])
    const c = (2 * 5 + 2) * 4
    img.data[c] = img.data[c + 1] = img.data[c + 2] = 255
    const b = boxBlur(img, 1)
    expect(b.data[c]).toBeLessThan(60)
    expect(b.data[c]).toBeGreaterThan(20)
  })
})

describe('sobelEdges', () => {
  it('is strong at a black/white boundary and zero in flat areas and borders', () => {
    const e = sobelEdges(halves(8, 8))
    expect(e[4 * 8 + 3]).toBeGreaterThan(100) // next to the boundary
    expect(e[4 * 8 + 1]).toBe(0) // flat black
    expect(e[0]).toBe(0) // border pixel
  })
})

describe('toon', () => {
  it('draws a dark outline on the boundary and keeps the image size', () => {
    const t = toon(halves(12, 12), { levels: 3, blurPasses: 0, edgeThreshold: 40 })
    expect(t.width).toBe(12)
    const i = (6 * 12 + 5) * 4
    expect([t.data[i], t.data[i + 1], t.data[i + 2]]).toEqual([20, 20, 30])
    expect(t.data.length).toBe(12 * 12 * 4)
  })
})

describe('pixelate', () => {
  it('makes each block one colour: the mean of its pixels', () => {
    const img = solid(4, 4, [0, 0, 0])
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { const i = (y * 4 + x) * 4; img.data[i] = 200; img.data[i + 1] = 200; img.data[i + 2] = 200 }
    const p = pixelate(img, 2, 256)
    expect(p.data[0]).toBe(200)
    expect(p.data[(0 * 4 + 2) * 4]).toBe(0)
    const sameInBlock = [0, 1, 4, 5].every((k) => p.data[k * 4] === p.data[0])
    expect(sameInBlock).toBe(true)
  })
  it('handles a size that is not a multiple of the block', () => {
    const p = pixelate(solid(5, 3, [100, 100, 100]), 4, 256)
    expect(p.data.length).toBe(5 * 3 * 4)
    expect(p.data[3]).toBe(255)
  })
})

describe('applyStyle', () => {
  it('returns an image of the same size for both styles', () => {
    for (const s of ['toon', 'pixel'] as const) {
      const r = applyStyle(halves(40, 60), s)
      expect([r.width, r.height, r.data.length]).toEqual([40, 60, 40 * 60 * 4])
    }
  })
})
