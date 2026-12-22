/** A row of springs that behaves like the surface of water in a glass. Pure numbers, so it can be tested. */
export const COLS = 30
export interface Liquid { h: Float32Array; v: Float32Array; angle: number; spin: number; level: number; rise: number }

export const newLiquid = (level: number): Liquid => ({ h: new Float32Array(COLS), v: new Float32Array(COLS), angle: 0, spin: 0, level, rise: 0 })

/** Pushes the surface at x (0..1). */
export function splash(q: Liquid, x: number, force: number) {
  const c = x * (COLS - 1)
  for (let i = 0; i < COLS; i++) q.v[i] += force * Math.exp(-((i - c) ** 2) / 7)
}

/** One fixed step of 1/120 s. `tilt` is where gravity pulls (radians), `target` the true fill (0..1). */
export function step(q: Liquid, tilt: number, target: number) {
  const dt = 1 / 120
  q.spin += ((tilt - q.angle) * 90 - q.spin * 4.2) * dt // the whole body rocks, then settles
  q.angle += q.spin * dt
  q.rise += ((target - q.level) * 60 - q.rise * 13) * dt
  q.level += q.rise * dt
  const { h, v } = q
  for (let i = 0; i < COLS; i++) {
    const l = h[Math.max(0, i - 1)], r = h[Math.min(COLS - 1, i + 1)]
    v[i] += ((l + r - 2 * h[i]) * 900 - h[i] * 38 - v[i] * 2.6) * dt
  }
  let mean = 0
  for (let i = 0; i < COLS; i++) { h[i] += v[i] * dt; mean += h[i] }
  mean /= COLS
  for (let i = 0; i < COLS; i++) h[i] -= mean // water is neither made nor lost by a wave
}

export function isStill(q: Liquid, tilt: number, target: number): boolean {
  if (Math.abs(q.angle - tilt) > 0.002 || Math.abs(q.spin) > 0.01 || Math.abs(q.level - target) > 0.0015) return false
  for (let i = 0; i < COLS; i++) if (Math.abs(q.h[i]) > 0.06 || Math.abs(q.v[i]) > 0.4) return false
  return true
}
