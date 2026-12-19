import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { TodayGlance } from '@/components/TodayGlance'
import type { Goals, MacroTotals } from '@/lib/types'

const GOALS: Goals = { calorieGoal: 2000, proteinGoalG: 100, fatGoalG: 70, carbsGoalG: 250 }
const at = (calories: number, proteinG = 0): MacroTotals => ({ calories, proteinG, fatG: 0, carbsG: 0 })

describe('TodayGlance', () => {
  let container: HTMLDivElement
  let root: Root
  beforeEach(() => {
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })
  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })
  const tile = (k: string) => container.querySelector(`[data-testid="glance-${k}"]`)!

  it('shows four tiles with the right labels', () => {
    act(() => root.render(<TodayGlance totals={at(500, 30)} goals={GOALS} caloriesBurned={0} mealCount={2} />))
    expect(['left', 'protein', 'burned', 'meals'].every((k) => tile(k))).toBe(true)
    expect(tile('left').textContent).toContain('Calories left')
    expect(tile('protein').textContent).toContain('Protein to go')
    expect(tile('meals').textContent).toContain('meals')
  })

  it('flips to "Over by" in red once calories pass the goal, and exercise extends the budget', () => {
    act(() => root.render(<TodayGlance totals={at(2300)} goals={GOALS} caloriesBurned={0} mealCount={3} />))
    expect(tile('left').textContent).toContain('Over by')
    act(() => root.render(<TodayGlance totals={at(2300)} goals={GOALS} caloriesBurned={400} mealCount={3} />))
    expect(tile('left').textContent).toContain('Calories left') // 2000 + 400 burned > 2300
  })

  it('only tiles with a real goal draw a bar; singular "meal" for one', () => {
    act(() => root.render(<TodayGlance totals={at(0)} goals={GOALS} caloriesBurned={0} mealCount={1} />))
    expect(tile('left').querySelector('.glance-bar')).not.toBeNull()
    expect(tile('protein').querySelector('.glance-bar')).not.toBeNull()
    expect(tile('burned').querySelector('.glance-bar')).toBeNull()
    expect(tile('meals').querySelector('.glance-bar')).toBeNull()
    expect(tile('meals').textContent?.endsWith('meal')).toBe(true) // singular unit for exactly one
  })
})
