import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Achievements } from '@/components/Achievements'
import type { Goals, Meal } from '@/lib/types'

vi.mock('@/lib/confetti', () => ({
  fireConfetti: vi.fn(),
  fireStreakConfetti: vi.fn(),
  fireBullseyeConfetti: vi.fn(),
}))
vi.mock('@/lib/haptics', () => ({ hapticCelebrate: vi.fn(), hapticTap: vi.fn() }))

const GOALS: Goals = { calorieGoal: 2200, proteinGoalG: 140, fatGoalG: 70, carbsGoalG: 250 }

function mealOn(daysAgo: number, id: string): Meal {
  const d = new Date(Date.now() - daysAgo * 86400000)
  d.setHours(12, 0, 0, 0)
  return {
    id,
    photoDataUrl: null,
    loggedAt: d.toISOString(),
    items: [{ id: `i-${id}`, name: `food ${id}`, estimatedGrams: 100, calories: 2200, proteinG: 140, fatG: 20, carbsG: 60 }],
  }
}

describe('Achievements medallions', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    localStorage.clear()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })
  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  it('with no meals every badge is locked: real count text, no orbiting spark, no earned styling', () => {
    act(() => root.render(<Achievements meals={[]} goals={GOALS} />))
    expect(container.querySelectorAll('.ach-earned')).toHaveLength(0)
    expect(container.querySelectorAll('.ach-orbit')).toHaveLength(0)
    expect(container.querySelectorAll('.ach-locked').length).toBeGreaterThan(0)
    expect(container.textContent).toMatch(/0\/7/)
  })

  it('earned badges get the lit card, a full ring and the orbiting spark; locked ones keep their real fraction', () => {
    const meals = Array.from({ length: 8 }, (_, d) => mealOn(d, `m${d}`))
    act(() => root.render(<Achievements meals={meals} goals={GOALS} />))
    const earned = container.querySelectorAll('.ach-earned')
    expect(earned.length).toBeGreaterThan(0)
    earned.forEach((card) => {
      expect(card.querySelector('.ach-orbit')).not.toBeNull()
      expect(card.textContent).toContain('Earned')
      // Full ring: dash offset is 0 for an earned badge.
      const ring = card.querySelector<SVGCircleElement>('.ach-ring')
      expect(ring?.style.getPropertyValue('--ach-off')).toBe('0')
    })
    // A 30-day streak badge cannot be earned with 8 days: it stays locked at its real count.
    const locked = [...container.querySelectorAll('.ach-locked')].find((c) => c.textContent?.includes('30-Day Streak'))
    expect(locked).toBeDefined()
    expect(locked?.textContent).toMatch(/8\/30/)
    expect(locked?.querySelector('.ach-orbit')).toBeNull()
  })

  it('the medal graphics are hidden from assistive tech (the title and count carry the meaning)', () => {
    act(() => root.render(<Achievements meals={[]} goals={GOALS} />))
    container.querySelectorAll('.ach-medal').forEach((m) => expect(m.getAttribute('aria-hidden')).toBe('true'))
  })
})
