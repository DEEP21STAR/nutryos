import { beforeEach, describe, expect, it } from 'vitest'
import { addLocalWeight, loadLocalWeights, localWeightsSince, mergeWeights, validWeightKg } from './weightLocal'

beforeEach(() => localStorage.clear())
const at = (iso: string) => new Date(iso)

describe('local weights', () => {
  it('accepts plausible weights only (20 to 400 kg)', () => {
    expect(validWeightKg(75.5)).toBe(true)
    for (const bad of [0, -3, 19.9, 400.1, NaN, Infinity]) expect(validWeightKg(bad)).toBe(false)
    expect(addLocalWeight('u', 5)).toBeNull()
    expect(loadLocalWeights('u')).toEqual([])
  })
  it('stores to one decimal, per user, and survives corrupt data', () => {
    const w = addLocalWeight('u1', 80.46, at('2026-11-20T08:00:00Z'))
    expect(w?.weightKg).toBe(80.5)
    expect(loadLocalWeights('u1')).toHaveLength(1)
    expect(loadLocalWeights('u2')).toEqual([])
    localStorage.setItem('nutryos_weight_v1_u3', 'not json')
    expect(loadLocalWeights('u3')).toEqual([])
    localStorage.setItem('nutryos_weight_v1_u4', JSON.stringify([{ id: 'a', weightKg: 3, loggedAt: '2026-11-01T00:00:00Z' }]))
    expect(loadLocalWeights('u4')).toEqual([])
  })
  it('merges database and device entries oldest first, an id once', () => {
    const remote = [{ id: 'r1', weightKg: 81, loggedAt: '2026-11-01T08:00:00Z' }, { id: 'r2', weightKg: 80, loggedAt: '2026-11-10T08:00:00Z' }]
    const local = [{ id: 'l1', weightKg: 79.5, loggedAt: '2026-11-05T08:00:00Z' }, { id: 'r2', weightKg: 80, loggedAt: '2026-11-10T08:00:00Z' }]
    expect(mergeWeights(remote, local).map((w) => w.id)).toEqual(['r1', 'l1', 'r2'])
  })
  it('since filters by time', () => {
    addLocalWeight('u', 80, at('2026-10-01T08:00:00Z'))
    addLocalWeight('u', 79, at('2026-11-15T08:00:00Z'))
    expect(localWeightsSince('u', '2026-11-01T00:00:00Z').map((w) => w.weightKg)).toEqual([79])
  })
})
