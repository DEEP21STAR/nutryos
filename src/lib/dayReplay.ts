import type { Meal, MacroTotals } from '@/lib/types'
import { sumMacros } from '@/lib/types'

/** Meals in the order they were eaten. */
export const byTime = (meals: Meal[]): Meal[] => [...meals].sort((a, b) => new Date(a.loggedAt).getTime() - new Date(b.loggedAt).getTime())

/** Totals after the first `count` meals. */
export const totalsAfter = (ordered: Meal[], count: number): MacroTotals => sumMacros(ordered.slice(0, count).flatMap((m) => m.items))

/** Clockwise turn from the top, 0..1, of a point relative to the ring's centre. */
export function turnOf(dx: number, dy: number): number {
  const t = Math.atan2(dx, -dy) / (Math.PI * 2)
  return t < 0 ? t + 1 : t
}

/** Follows a finger round the ring: takes the short way between two readings and stops at the ends of the day. */
export function followTurn(at: number, from: number, to: number): number {
  let d = to - from
  if (d > 0.5) d -= 1
  if (d < -0.5) d += 1
  return Math.max(0, Math.min(1, at + d))
}
