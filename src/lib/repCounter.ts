/**
 * Counts reps from body-pose landmarks (MediaPipe's 33-point layout), one exercise pattern at a time.
 * Pure maths: angles at the joints are smoothed, then a two-threshold state machine (down / up) counts a rep each time
 * the joint goes through a full range and comes back. Thresholds are deliberately wide, and a rep must take at least
 * 0.4 s, so shaking or a half rep does not count. It reads the camera frame only: it cannot tell the weight lifted.
 */
export interface Landmark { x: number; y: number; visibility?: number }
export type CountPattern = 'squat' | 'pushup' | 'curl' | 'press'

/** MediaPipe pose indices for the joints we use (left, right). */
const IDX = { shoulder: [11, 12], elbow: [13, 14], wrist: [15, 16], hip: [23, 24], knee: [25, 26], ankle: [27, 28] } as const

/** Angle at b (degrees, 0 to 180) formed by a-b-c. */
export function angleAt(a: Landmark, b: Landmark, c: Landmark): number {
  const v1x = a.x - b.x, v1y = a.y - b.y, v2x = c.x - b.x, v2y = c.y - b.y
  const dot = v1x * v2x + v1y * v2y
  const m = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y)
  if (m === 0) return 180
  return (Math.acos(Math.max(-1, Math.min(1, dot / m))) * 180) / Math.PI
}

const vis = (p: Landmark | undefined) => (p?.visibility ?? 1) >= 0.5

/**
 * The joint angle that defines this exercise, from whichever side the camera sees best; null if neither side is visible.
 * `aspect` is picture width / height: landmarks are 0..1 on each axis, so without it angles are squashed in a tall or wide picture.
 */
export function jointAngle(pattern: CountPattern, lm: Landmark[], aspect = 1): number | null {
  const sets = [0, 1].map((s) => {
    const g = (k: keyof typeof IDX) => lm[IDX[k][s]]
    return pattern === 'squat' ? [g('hip'), g('knee'), g('ankle')] : [g('shoulder'), g('elbow'), g('wrist')]
  })
  const wide = (p: Landmark): Landmark => ({ ...p, x: p.x * aspect })
  let best: { angle: number; v: number } | null = null
  for (const [a, b, c] of sets) {
    if (!a || !b || !c || !vis(a) || !vis(b) || !vis(c)) continue
    const v = Math.min(a.visibility ?? 1, b.visibility ?? 1, c.visibility ?? 1)
    if (!best || v > best.v) best = { angle: angleAt(wide(a), wide(b), wide(c)), v }
  }
  return best ? best.angle : null
}

/** Angles that count as "down/bent" and "up/extended" for each exercise. For a curl the bent position is the top of the rep. */
export const THRESHOLDS: Record<CountPattern, { bent: number; extended: number }> = {
  squat: { bent: 105, extended: 160 },
  pushup: { bent: 95, extended: 155 },
  curl: { bent: 55, extended: 140 },
  press: { bent: 95, extended: 160 },
}

export interface RepState { reps: number; phase: 'extended' | 'bent'; smooth: number | null; lastRepAt: number; bentAt: number }
export const newRepState = (): RepState => ({ reps: 0, phase: 'extended', smooth: null, lastRepAt: -Infinity, bentAt: 0 })
const MIN_REP_MS = 400

/** Feeds one measurement (angle in degrees, time in ms) and returns the updated state. A rep is counted when the joint returns to extended after being bent. */
export function stepReps(state: RepState, pattern: CountPattern, angle: number | null, nowMs: number): RepState {
  if (angle === null) return state
  const t = THRESHOLDS[pattern]
  const smooth = state.smooth === null ? angle : state.smooth * 0.4 + angle * 0.6
  let { phase, reps, lastRepAt, bentAt } = state
  if (phase === 'extended' && smooth < t.bent) { phase = 'bent'; bentAt = nowMs }
  else if (phase === 'bent' && smooth > t.extended) {
    phase = 'extended'
    if (nowMs - bentAt >= MIN_REP_MS && nowMs - lastRepAt >= MIN_REP_MS) { reps++; lastRepAt = nowMs }
  }
  return { reps, phase, smooth, lastRepAt, bentAt }
}

/** Which counting pattern an exercise name belongs to, or null if the camera cannot count it. */
export function countPatternFor(name: string): CountPattern | null {
  const n = name.toLowerCase()
  if (/push ?-?up|press ?-?up/.test(n)) return 'pushup'
  if (/curl/.test(n) && !/leg curl|hamstring/.test(n)) return 'curl'
  if (/overhead|shoulder press|military|ohp|arnold/.test(n)) return 'press'
  if (/squat|lunge|split squat|goblet/.test(n)) return 'squat'
  return null
}
