/** Pure helpers for the 3D photo: depth clean-up and the mesh. No browser APIs, so they are unit-tested. */

/** Stretches a depth map to 0..1 (near = 1) using the 2nd and 98th percentile so one bad pixel cannot flatten the scene, then softens it. */
export function normaliseDepth(depth: Uint8ClampedArray | Uint8Array, w: number, h: number, blurPasses = 2): Float32Array {
  const n = w * h
  const sorted = Uint8Array.from(depth.subarray(0, n)).sort()
  const lo = sorted[Math.floor(n * 0.02)], hi = sorted[Math.min(n - 1, Math.floor(n * 0.98))]
  const span = Math.max(1, hi - lo)
  let cur = new Float32Array(n)
  for (let i = 0; i < n; i++) cur[i] = Math.min(1, Math.max(0, (depth[i] - lo) / span))
  for (let p = 0; p < blurPasses; p++) {
    const next = new Float32Array(n)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0, c = 0
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
        s += cur[yy * w + xx]; c++
      }
      next[y * w + x] = s / c
    }
    cur = next
  }
  return cur
}

/**
 * A grid mesh over the photo. Triangles whose corners differ in depth by more than `maxStep` are left out, so rotating
 * the photo opens a gap at a sharp edge (a person against a wall) instead of stretching the picture into a sheet.
 */
export function buildMesh(depth: Float32Array, w: number, h: number, cols = 96, maxStep = 0.16): { uv: Float32Array; index: Uint32Array } {
  const rows = Math.max(2, Math.round((cols * h) / w))
  const uv = new Float32Array((cols + 1) * (rows + 1) * 2)
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
    const i = (r * (cols + 1) + c) * 2
    uv[i] = c / cols; uv[i + 1] = r / rows
  }
  const at = (r: number, c: number) => depth[Math.min(h - 1, Math.round((r / rows) * (h - 1))) * w + Math.min(w - 1, Math.round((c / cols) * (w - 1)))]
  const tris: number[] = []
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const a = r * (cols + 1) + c, b = a + 1, d = a + cols + 1, e = d + 1
    const za = at(r, c), zb = at(r, c + 1), zd = at(r + 1, c), ze = at(r + 1, c + 1)
    const range = Math.max(za, zb, zd, ze) - Math.min(za, zb, zd, ze)
    if (range > maxStep) continue
    tris.push(a, d, b, b, d, e)
  }
  return { uv, index: Uint32Array.from(tris) }
}

/** Limits how far the photo may be turned: enough to feel solid, not enough to show what the photo never saw. */
export const MAX_YAW = 0.5   // about 29 degrees
export const MAX_PITCH = 0.28 // about 16 degrees
export const clampAngle = (v: number, max: number) => Math.max(-max, Math.min(max, v))
