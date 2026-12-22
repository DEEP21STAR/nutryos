import { describe, expect, it, vi } from 'vitest'

const ranges: [number, number][] = []
const all = Array.from({ length: 2300 }, (_, i) => ({ id: `m${i}`, user_id: 'u', photo_url: null, logged_at: new Date(1.7e12 + i * 36e5).toISOString(), items: [] }))
vi.mock('@/lib/supabase', () => {
  const q: Record<string, unknown> = {}
  let page: unknown[] = []
  for (const k of ['from', 'select', 'eq', 'gte', 'order']) q[k] = () => q
  q.range = (a: number, b: number) => { ranges.push([a, b]); page = all.slice(a, b + 1); return q }
  q.returns = async () => ({ data: page, error: null })
  return { supabase: q }
})
import { listMealsSince } from '@/lib/mealsRepo'
import { mergeMeals } from '@/lib/stats'
import { computeBadges } from '@/lib/achievements'
import { DEFAULT_GOALS, type Meal } from '@/lib/types'

describe('meal history', () => {
  it('reads past the 1,000-row server limit, newest meal included', async () => {
    const got = await listMealsSince('u', '1970-01-01T00:00:00.000Z')
    expect(got).toHaveLength(2300)
    expect(got[2299].id).toBe('m2299')
    expect(ranges).toEqual([[0, 999], [1000, 1999], [2000, 2999]])
  })
  it('merges new meals without duplicates', () => {
    const m = (id: string) => ({ id, items: [], loggedAt: '2026-12-22T00:00:00Z' }) as unknown as Meal
    expect(mergeMeals([m('a'), m('b')], [m('b'), m('c')]).map((x) => x.id)).toEqual(['a', 'b', 'c'])
  })
  it('dates a badge by the local day', () => {
    const at = new Date(2026, 11, 22, 0, 30)
    const b = computeBadges([{ id: 'a', items: [], loggedAt: at.toISOString() } as unknown as Meal], DEFAULT_GOALS)
    expect(b.find((x) => x.id === 'first-bite')!.earnedOn).toBe('2026-12-22')
  })
})
