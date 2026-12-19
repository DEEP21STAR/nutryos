import { CountUp } from '@/components/CountUp'
import { MACRO_COLORS } from '@/components/TodayRing'
import type { Goals, MacroTotals } from '@/lib/types'

/**
 * "Today at a glance": four tiles with the day's real numbers (calories left, protein to go, burned,
 * meals logged), each with a thin progress bar toward its own goal. Pure view over values App already
 * holds; nothing is invented, and a tile with no goal shows no bar.
 */
export function TodayGlance({
  totals,
  goals,
  caloriesBurned,
  mealCount,
}: {
  totals: MacroTotals
  goals: Goals
  caloriesBurned: number
  mealCount: number
}) {
  const budget = goals.calorieGoal + caloriesBurned
  const left = budget - totals.calories
  const over = left < 0
  const proteinLeft = Math.max(0, goals.proteinGoalG - totals.proteinG)
  const pct = (n: number, d: number) => (d > 0 ? Math.max(0, Math.min(100, (n / d) * 100)) : 0)
  const tiles = [
    {
      key: 'left',
      label: over ? 'Over by' : 'Calories left',
      value: Math.abs(Math.round(left)),
      unit: 'kcal',
      color: over ? '#ff5d73' : '#00e5a0',
      bar: pct(totals.calories, budget),
    },
    {
      key: 'protein',
      label: 'Protein to go',
      value: Math.round(proteinLeft),
      unit: 'g',
      color: MACRO_COLORS.protein,
      bar: pct(totals.proteinG, goals.proteinGoalG),
    },
    {
      key: 'burned',
      label: 'Burned',
      value: Math.round(caloriesBurned),
      unit: 'kcal',
      color: '#fb923c',
      bar: null as number | null,
    },
    {
      key: 'meals',
      label: 'Meals logged',
      value: mealCount,
      unit: mealCount === 1 ? 'meal' : 'meals',
      color: '#8b5cf6',
      bar: null as number | null,
    },
  ]
  return (
    <section aria-label="Today at a glance" data-testid="today-glance" className="mx-4 mt-2 grid grid-cols-2 gap-2">
      {tiles.map((t) => (
        <div key={t.key} data-testid={`glance-${t.key}`} className="glance-tile glass-card relative overflow-hidden p-3" style={{ ['--tile' as string]: t.color }}>
          <p className="text-caption uppercase tracking-[0.14em] text-text-tertiary">{t.label}</p>
          <p className="mt-1 flex items-baseline gap-1.5">
            <span className="glance-value text-title font-semibold" style={{ color: t.color }}>
              <CountUp value={t.value} decimals={0} />
            </span>
            <span className="text-caption text-text-tertiary">{t.unit}</span>
          </p>
          {t.bar !== null && (
            <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/10" aria-hidden>
              <div className="glance-bar h-full rounded-full" style={{ width: `${t.bar}%`, background: t.color, boxShadow: `0 0 8px ${t.color}` }} />
            </div>
          )}
        </div>
      ))}
    </section>
  )
}
