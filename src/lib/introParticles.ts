import { MACRO_COLORS } from '@/components/TodayRing'

/**
 * The film's particles. Each one has three homes: loose dust, a plate of food, and the Today ring.
 * Ring radii are the real TodayRing geometry (260px box: 16/10/9/8px strokes), as a fraction of 130px,
 * so the light lands exactly on the ring underneath.
 */
export const RINGS = [
  { r: 122 / 130, w: 16 / 130 },
  { r: 95 / 130, w: 10 / 130 },
  { r: 69.5 / 130, w: 9 / 130 },
  { r: 46 / 130, w: 8 / 130 },
] as const
export const FLOATS = 16 // dust3 plate3 ring2 colorA3 colorB3 seed1 size1

type V3 = [number, number, number]
export function hexToRgb(hex: string): V3 {
  const n = parseInt(hex.slice(1), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}
const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

/** Small seeded generator: the same film every time, and testable. */
function rng(seed: number) {
  let s = seed >>> 0
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

export function buildParticles(count: number): Float32Array {
  const R = rng(20261222)
  const out = new Float32Array(count * FLOATS)
  const TAU = Math.PI * 2
  const green = hexToRgb('#00e5a0'), cyan = hexToRgb('#10d8ff'), violet = hexToRgb('#8b5cf6')
  const macro = [hexToRgb(MACRO_COLORS.protein), hexToRgb(MACRO_COLORS.fat), hexToRgb(MACRO_COLORS.carbs)]

  // food on the plate: y is up, plate radius 1
  const rim = (): [V3, V3] => {
    // some of the light is a faint glaze across the plate itself
    if (R() < 0.3) { const a = R() * TAU, r = Math.sqrt(R()) * 0.98; return [[Math.cos(a) * r, 0.01 + 0.05 * r * r, Math.sin(a) * r], [0.1, 0.24, 0.25]] }
    const outer = R() < 0.62, a = R() * TAU, r = outer ? 1 + (R() - 0.5) * 0.035 : 0.76 + (R() - 0.5) * 0.02
    return [[Math.cos(a) * r, outer ? 0.07 : 0.0, Math.sin(a) * r], outer ? [0.75, 1, 0.92] : [0.3, 0.62, 0.6]]
  }
  const greens = (): [V3, V3] => {
    // three broccoli florets: a bumpy crown on a short stem
    const [cx, cz, s] = ([[0.02, -0.46, 0.2], [0.34, -0.4, 0.17], [0.18, -0.24, 0.15]] as V3[])[Math.floor(R() * 3)]
    if (R() < 0.14) { const a = R() * TAU; return [[cx + Math.cos(a) * s * 0.32, R() * s * 0.7, cz + Math.sin(a) * s * 0.32], [0.6, 0.85, 0.42]] }
    const a = R() * TAU, u = R(), h = Math.sqrt(1 - u * u), bump = 1 + 0.17 * Math.sin(a * 6) * Math.cos(u * 9)
    return [[cx + Math.cos(a) * h * s * bump, s * 0.65 + u * s * 0.85 * bump, cz + Math.sin(a) * h * s * bump], mix([0.06, 0.45, 0.16], [0.38, 0.95, 0.4], u * 0.7 + R() * 0.3)]
  }
  const salmon = (): [V3, V3] => {
    // a fillet with a curved top and pale lines across it
    const u = R() * 2 - 1, v = R() * 2 - 1, taper = 1 - 0.28 * (u + 1) * 0.5
    const x0 = u * 0.36, z0 = v * 0.19 * taper, y = 0.04 + 0.17 * Math.sqrt(Math.max(0, 1 - v * v)) * (1 - 0.25 * u * u)
    const c = Math.cos(0.5), sn = Math.sin(0.5)
    const line = Math.abs(Math.sin(u * 13 + v * v * 2.6)) < 0.2
    return [[0.36 + x0 * c - z0 * sn, y, 0.16 + x0 * sn + z0 * c], line ? [1, 0.86, 0.78] : mix([1, 0.38, 0.27], [1, 0.55, 0.4], R())]
  }
  const avocado = (): [V3, V3] => {
    // a cut half: dark skin, green to yellow flesh, a round stone
    const cx = -0.14, cz = 0.4
    if (R() < 0.27) { const a = R() * TAU, u = R(), h = Math.sqrt(1 - u * u); return [[cx + 0.05 + Math.cos(a) * h * 0.1, 0.12 + u * 0.1, cz + Math.sin(a) * h * 0.1], mix([0.42, 0.2, 0.08], [0.85, 0.5, 0.25], u)] }
    const a = R() * TAU, q = Math.sqrt(R()), pear = 1 + 0.3 * Math.cos(a)
    const col: V3 = q > 0.9 ? [0.1, 0.36, 0.12] : mix([0.98, 0.93, 0.5], [0.55, 0.85, 0.28], q * q)
    return [[cx - Math.cos(a) * q * 0.27 * pear, 0.12 - (q > 0.9 ? 0.06 * R() : 0), cz + Math.sin(a) * q * 0.2], col]
  }
  const rice = (): [V3, V3] => {
    const a = R() * TAU, u = R(), h = Math.sqrt(1 - u * u), n = 0.93 + R() * 0.12
    return [[-0.42 + Math.cos(a) * h * 0.31 * n, u * 0.27 * n, -0.12 + Math.sin(a) * h * 0.31 * n], mix([0.8, 0.84, 0.92], [1, 0.98, 0.92], R())]
  }

  for (let i = 0; i < count; i++) {
    const k = R()
    // share of light per ring; which food feeds which ring
    const ring = k < 0.46 ? 0 : k < 0.68 ? 1 : k < 0.85 ? 2 : 3
    const [p, ca] = ring === 0 ? (R() < 0.55 ? rim() : greens()) : ring === 1 ? salmon() : ring === 2 ? avocado() : rice()
    if (ring > 0 || p[1] > 0.075) { p[0] *= 1.16; p[1] *= 1.3; p[2] *= 1.16 }
    const a = R() * TAU
    const rr = RINGS[ring].r + (R() - 0.5) * RINGS[ring].w * 0.92
    const cb = ring === 0 ? (a < Math.PI ? mix(green, cyan, a / Math.PI) : mix(cyan, green, (a - Math.PI) / Math.PI)) : macro[ring - 1]
    // dust: a wide shell around the viewer, denser near the middle
    const th = R() * TAU, ph = Math.acos(2 * R() - 1), d = 0.9 + Math.pow(R(), 0.6) * 3.4
    const o = i * FLOATS
    out.set([d * Math.sin(ph) * Math.cos(th), d * Math.cos(ph) * 0.8, d * Math.sin(ph) * Math.sin(th)], o)
    out.set(p, o + 3)
    out.set([Math.sin(a) * rr, -Math.cos(a) * rr], o + 6)
    out.set(ca, o + 8)
    out.set(R() < 0.05 ? mix(cb, violet, 0.6) : cb, o + 11)
    out[o + 14] = R()
    out[o + 15] = 0.7 + Math.pow(R(), 3) * 1.6
  }
  return out
}
