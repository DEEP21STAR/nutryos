import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { TodayRing } from '@/components/TodayRing'
import type { Goals, MacroTotals } from '@/lib/types'

const GOALS: Goals = { calorieGoal: 2000, proteinGoalG: 100, fatGoalG: 70, carbsGoalG: 250 }
const at = (calories: number): MacroTotals => ({ calories, proteinG: 0, fatG: 0, carbsG: 0 })

describe('TodayRing goal-reached pulse', () => {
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
  const pulses = () => container.querySelectorAll('[data-testid="ring-goal-pulse"]').length

  it('does not fire on first paint, even when already past the goal zone', () => {
    act(() => root.render(<TodayRing totals={at(1950)} goals={GOALS} />))
    expect(pulses()).toBe(0)
  })

  it('fires when progress crosses into the goal zone, and not for movement inside or below it', () => {
    act(() => root.render(<TodayRing totals={at(500)} goals={GOALS} />))
    act(() => root.render(<TodayRing totals={at(1000)} goals={GOALS} />))
    expect(pulses()).toBe(0)
    act(() => root.render(<TodayRing totals={at(1850)} goals={GOALS} />)) // 92.5%
    expect(pulses()).toBe(1)
    act(() => root.render(<TodayRing totals={at(1900)} goals={GOALS} />)) // still inside
    expect(pulses()).toBe(1)
  })

  it('fires again after dropping below and re-crossing', () => {
    act(() => root.render(<TodayRing totals={at(1000)} goals={GOALS} />))
    act(() => root.render(<TodayRing totals={at(1900)} goals={GOALS} />))
    act(() => root.render(<TodayRing totals={at(1000)} goals={GOALS} />))
    act(() => root.render(<TodayRing totals={at(1900)} goals={GOALS} />))
    expect(pulses()).toBe(1) // old element replaced by the new keyed one, never stacked
  })
})

describe('hero number odometer paint (regression, 2026-12-19)', () => {
  // jsdom cannot paint, so guard the two CSS rules a real-browser screenshot showed were needed:
  // gradient text (background-clip:text on the parent) painted the odometer's per-digit boxes as
  // nothing, and overflow:hidden dropped the comma below the digits.
  const css = readFileSync(resolve(__dirname, '../index.css'), 'utf8')
  it('gives odometer digits inside the gradient hero number their own solid fill', () => {
    expect(css).toMatch(/\.ux-hero-number \.odometer-digit-inner\s*\{[^}]*-webkit-text-fill-color:\s*var\(--ux-accent-a\)/)
  })
  it('clips odometer digits with overflow:clip so the baseline stays normal', () => {
    expect(css).toMatch(/\.odometer-digit\s*\{[^}]*overflow:\s*clip/)
  })
})

describe('ring comet heads', () => {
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
  const caps = () => container.querySelectorAll('[data-testid="ring-cap"]').length

  it('draws one head per ring that has progress (4 rings), none for an empty day', () => {
    act(() => root.render(<TodayRing totals={{ calories: 1000, proteinG: 50, fatG: 20, carbsG: 100 }} goals={GOALS} />))
    expect(caps()).toBe(4)
    act(() => root.render(<TodayRing totals={{ calories: 0, proteinG: 0, fatG: 0, carbsG: 0 }} goals={GOALS} />))
    expect(caps()).toBe(0)
  })

  it('a ring with no progress yet draws no head while the others do', () => {
    act(() => root.render(<TodayRing totals={{ calories: 1000, proteinG: 0, fatG: 20, carbsG: 100 }} goals={GOALS} />))
    expect(caps()).toBe(3)
  })
})

describe('ring aurora', () => {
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

  it('renders one decorative aurora layer, hidden from assistive tech, tinted by the ring colour', () => {
    act(() => root.render(<TodayRing totals={{ calories: 100, proteinG: 0, fatG: 0, carbsG: 0 }} goals={GOALS} />))
    const els = container.querySelectorAll('[data-testid="ring-aurora"]')
    expect(els).toHaveLength(1)
    expect(els[0].getAttribute('aria-hidden')).toBe('true')
    expect((els[0] as HTMLElement).style.getPropertyValue('--aur')).not.toBe('')
  })

  it('CSS: the ring-label halo and gold headings use theme variables, not a dark literal (light theme smudged otherwise)', async () => {
    const { readFileSync } = await import('node:fs')
    const css = readFileSync('src/index.css', 'utf8')
    const halo = css.slice(css.indexOf('.ring-centre-labels > .text-caption'), css.indexOf('.ring-centre-labels > .text-caption') + 220)
    expect(halo).toContain('var(--color-bg-primary)')
    expect(halo).not.toContain('#05050a')
    expect(css).toMatch(/\.section-head-gold\s*\{\s*color: var\(--color-accent-energy\)/)
  })

  it('CSS: the spin only transforms (compositor-friendly) and stops under reduced motion', async () => {
    const { readFileSync } = await import('node:fs')
    const css = readFileSync('src/index.css', 'utf8')
    const block = css.slice(css.indexOf('@keyframes ringAuroraSpin'), css.indexOf('@keyframes ringAuroraSpin') + 120)
    expect(block).toContain('transform: rotate(360deg)')
    expect(css).toMatch(/prefers-reduced-motion: reduce\)\s*\{\s*\.ring-aurora\s*\{\s*animation: none/)
  })
})
