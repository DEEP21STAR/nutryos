import { describe, expect, it } from 'vitest'
import { angleAt, countPatternFor, jointAngle, newRepState, stepReps, type CountPattern, type Landmark } from '@/lib/repCounter'

/** A frame of 33 landmarks with the squat joints (left side) placed so the knee angle is `deg`. */
function squatFrame(deg: number): Landmark[] {
  const lm: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0, y: 0, visibility: 0 }))
  const knee = { x: 0.5, y: 0.6, visibility: 1 }
  const ankle = { x: 0.5, y: 0.9, visibility: 1 } // straight down from the knee
  const rad = (deg * Math.PI) / 180
  const hip = { x: knee.x + 0.3 * Math.sin(rad), y: knee.y - 0.3 * Math.cos(rad) * -1 * -1, visibility: 1 }
  // place hip so the angle between (hip-knee) and (ankle-knee) is deg: ankle direction is +y, so hip direction is rotated by deg from +y
  hip.x = knee.x + 0.3 * Math.sin(rad); hip.y = knee.y + 0.3 * Math.cos(rad)
  lm[23] = hip; lm[25] = knee; lm[27] = ankle
  return lm
}
const run = (pattern: CountPattern, angles: number[], dtMs = 100) => {
  let s = newRepState(); let t = 0
  for (const a of angles) { s = stepReps(s, pattern, a, t); t += dtMs }
  return s
}
const ramp = (from: number, to: number, n: number) => Array.from({ length: n }, (_, i) => from + ((to - from) * (i + 1)) / n)

describe('geometry', () => {
  it('measures angles', () => {
    expect(angleAt({ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 })).toBeCloseTo(90, 5)
    expect(angleAt({ x: 1, y: 0 }, { x: 0, y: 0 }, { x: -1, y: 0 })).toBeCloseTo(180, 5)
  })
  it('reads the squat knee angle from a frame, and gives up when the legs are hidden', () => {
    expect(jointAngle('squat', squatFrame(90))).toBeCloseTo(90, 1)
    expect(jointAngle('squat', squatFrame(170))).toBeCloseTo(170, 1)
    const hidden = squatFrame(90).map((p) => ({ ...p, visibility: 0.1 }))
    expect(jointAngle('squat', hidden)).toBeNull()
  })
})

describe('rep counting', () => {
  const lockout = [170, 170] // a lifter holds a beat at the top
  const rep = [...ramp(170, 80, 8), ...ramp(80, 170, 8), ...lockout] // down then back up over 1.6 s
  it('counts one full rep, and five in a row', () => {
    expect(run('squat', [170, ...rep]).reps).toBe(1)
    expect(run('squat', [170, ...rep, ...rep, ...rep, ...rep, ...rep]).reps).toBe(5)
  })
  it('does not count a half rep that never gets low enough, or one that never comes back up', () => {
    expect(run('squat', [170, ...ramp(170, 125, 8), ...ramp(125, 170, 8), 170, 170]).reps).toBe(0)
    expect(run('squat', [170, ...ramp(170, 80, 8), ...ramp(80, 110, 8)]).reps).toBe(0)
  })
  it('ignores a flicker faster than a real rep', () => {
    expect(run('squat', [170, 170, 70, 70, 170, 170], 40).reps).toBe(0)
  })
  it('ignores missing frames', () => {
    expect(run('squat', [170, null as unknown as number, ...rep]).reps).toBe(1)
  })
  it('works for curls (bent is the top)', () => {
    const curl = [...ramp(160, 40, 8), ...ramp(40, 160, 8), 160, 160]
    expect(run('curl', [160, ...curl, ...curl]).reps).toBe(2)
  })
})

describe('which exercises the camera can count', () => {
  it('maps names to patterns and refuses the rest', () => {
    expect(countPatternFor('Back squat')).toBe('squat')
    expect(countPatternFor('Push-up')).toBe('pushup')
    expect(countPatternFor('Dumbbell curl')).toBe('curl')
    expect(countPatternFor('Overhead press')).toBe('press')
    expect(countPatternFor('Bench press')).toBeNull() // lying down, camera angle varies: type or say it instead
    expect(countPatternFor('Leg curl')).toBeNull()
    expect(countPatternFor('Deadlift')).toBeNull()
  })
})
