import type { Build } from '@/lib/profileLook'
import type { FigureSex } from '@/lib/profileSex'

/** Height and starting weight from setup, kept on this device only (they were used for the calorie goal but never stored). */
export interface BodyBasics { heightCm: number | null; startWeightKg: number | null }
const KEY = 'nutryos.body.v1'
export const BODY_CHANGE_EVENT = 'nutryos-body-change'
const ok = (n: unknown, lo: number, hi: number): n is number => typeof n === 'number' && Number.isFinite(n) && n > lo && n < hi

export function loadBody(): BodyBasics {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return { heightCm: ok(raw?.heightCm, 50, 260) ? raw.heightCm : null, startWeightKg: ok(raw?.startWeightKg, 20, 400) ? raw.startWeightKg : null }
  } catch { return { heightCm: null, startWeightKg: null } }
}
export function saveBody(b: Partial<BodyBasics>): void {
  const cur = loadBody()
  const next = { heightCm: b.heightCm !== undefined ? b.heightCm : cur.heightCm, startWeightKg: b.startWeightKg !== undefined ? b.startWeightKg : cur.startWeightKg }
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* blocked: the figure just keeps using defaults */ }
  try { window.dispatchEvent(new Event(BODY_CHANGE_EVENT)) } catch { /* no window (tests) */ }
}

/**
 * Proportions for the stylised figure, as fractions of its height. This is a drawing scaled by height, weight, build and
 * the male/female choice. It is not a scan and not a health measure: the numbers only decide how wide the shapes are drawn.
 */
export interface FigureProportions { shoulder: number; waist: number; hip: number; limb: number; legLen: number }
export function figureProportions(heightCm: number | null, weightKg: number | null, sex: FigureSex | null, build: Build | null): FigureProportions {
  const h = (heightCm ?? 170) / 100
  const w = weightKg ?? 70
  const bmi = w / (h * h)
  const mass = Math.max(-0.6, Math.min(1.3, (bmi - 22) / 9)) // -0.6 slim .. +1.3 heavy
  const buildShoulder = { lean: -0.012, athletic: 0.012, strong: 0.03, fuller: 0.008 }[build ?? 'athletic'] ?? 0
  const buildHip = { lean: -0.006, athletic: 0, strong: 0.006, fuller: 0.022 }[build ?? 'athletic'] ?? 0
  const female = sex === 'female'
  const shoulder = (female ? 0.205 : 0.235) + buildShoulder + mass * 0.03
  const hip = (female ? 0.215 : 0.195) + buildHip + mass * 0.032
  const waist = (female ? 0.15 : 0.17) + mass * 0.04 + (build === 'fuller' ? 0.02 : 0) - (build === 'athletic' ? 0.01 : 0)
  const limb = 0.034 + mass * 0.008 + (build === 'strong' ? 0.007 : build === 'lean' ? -0.004 : 0)
  return { shoulder, waist, hip, limb, legLen: 0.47 }
}
