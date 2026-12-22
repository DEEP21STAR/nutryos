/** What the logging streak has grown. Pure, so the picture can never show more than was really logged. */
export interface Plant { height: number; leaves: number; bud: boolean; flowers: number; next: number | null }

/** Days at which another flower opens. */
export const BLOOMS = [7, 30, 100]
const MAX_LEAVES = 16

export function plantFor(streak: number): Plant {
  const s = Math.max(0, Math.floor(streak))
  const flowers = BLOOMS.filter((d) => s >= d).length
  return {
    height: s === 0 ? 0 : 34 + 92 * (1 - Math.exp(-s / 12)),
    leaves: Math.min(s, MAX_LEAVES),
    bud: s >= 4 && flowers === 0,
    flowers,
    next: BLOOMS.find((d) => d > s) ?? null,
  }
}

export function plantLine(streak: number, loggedToday: boolean): string {
  if (streak === 0) return 'Log a meal and the seed wakes up.'
  if (!loggedToday) return 'Log a meal today to grow its next leaf.'
  const { next, flowers } = plantFor(streak)
  if (next === null) return 'In full bloom.'
  const days = next - streak
  return `${days} more day${days === 1 ? '' : 's'} until ${flowers === 0 ? 'it flowers' : 'the next flower'}.`
}
