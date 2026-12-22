import { RadialProgress } from '@/components/RadialProgress'
import { MACRO_COLORS } from '@/components/TodayRing'
import type { Goals } from '@/lib/types'

/** The ring being built during setup: each answer lights a little more, from the inside out. Numbers appear only once they are real. */
export function SetupRing({ done, goals }: { done: number; goals: Goals | null }) {
  const fill = (from: number, to: number) => Math.max(0, Math.min(100, ((done - from) / (to - from)) * 100))
  const rings = [
    { size: 216, w: 13, pct: fill(0.66, 1), color: 'var(--color-accent-health)', grad: ['var(--ux-accent-a)', 'var(--ux-accent-b)'] as [string, string] },
    { size: 168, w: 9, pct: fill(0.44, 0.66), color: MACRO_COLORS.protein },
    { size: 126, w: 8, pct: fill(0.22, 0.44), color: MACRO_COLORS.fat },
    { size: 88, w: 7, pct: fill(0, 0.22), color: MACRO_COLORS.carbs },
  ]
  return (
    <div className="setup-ring mt-auto grid place-items-center pb-1 pt-4" aria-hidden="true" data-testid="setup-ring">
      <div className="relative h-[216px] w-[216px]">
        {rings.map((r) => (
          <div key={r.size} className="absolute" style={{ inset: (216 - r.size) / 2 }}>
            <RadialProgress percent={r.pct} color={r.color} gradient={r.grad} size={r.size} strokeWidth={r.w} glow={r.size === 216} cap />
          </div>
        ))}
        {goals && (
          <div className="absolute inset-0 grid place-content-center text-center">
            <span className="text-title leading-none">{goals.calorieGoal.toLocaleString('en-NZ')}</span>
            <span className="text-[11px] text-text-tertiary">kcal a day</span>
          </div>
        )}
      </div>
    </div>
  )
}
