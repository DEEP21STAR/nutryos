import { beforeEach, describe, expect, it } from 'vitest'
import {
  addMeasurement, loadMeasurements, removeMeasurement, saveMeasurements, seriesFor, siteSummary, sparkPoints,
  validCm, validDate, weightSummary, type Measurement,
} from './bodyTrends'

const NOW = new Date('2026-11-21T10:00:00Z')
const d = (daysAgo: number) => new Date(NOW.getTime() - daysAgo * 86_400_000).toISOString()

describe('weightSummary', () => {
  it('is null with no usable logs', () => {
    expect(weightSummary([], NOW)).toBeNull()
    expect(weightSummary([{ weightKg: 0, loggedAt: d(1) }, { weightKg: NaN, loggedAt: d(2) }], NOW)).toBeNull()
  })
  it('weekly averages and the change between two weeks', () => {
    const logs = [
      { weightKg: 82, loggedAt: d(12) }, { weightKg: 81, loggedAt: d(9) },   // previous week: avg 81.5
      { weightKg: 80, loggedAt: d(5) }, { weightKg: 79, loggedAt: d(1) },    // this week: avg 79.5
    ]
    const s = weightSummary(logs, NOW)!
    expect(s.latestKg).toBe(79)
    expect(s.weekAvgKg).toBe(79.5)
    expect(s.prevWeekAvgKg).toBe(81.5)
    expect(s.weekChangeKg).toBe(-2)
  })
  it('no weekly change when one of the weeks is empty', () => {
    const s = weightSummary([{ weightKg: 80, loggedAt: d(2) }], NOW)!
    expect(s.weekAvgKg).toBe(80)
    expect(s.prevWeekAvgKg).toBeNull()
    expect(s.weekChangeKg).toBeNull()
  })
  it('month change: latest minus the log nearest 30 days before the latest (25 to 35 days back)', () => {
    // latest is 1 day ago (80); 31 days ago is 30 days before it (85): change -5. The 20-days-ago log is too close to count.
    const logs = [{ weightKg: 85, loggedAt: d(31) }, { weightKg: 83, loggedAt: d(20) }, { weightKg: 80, loggedAt: d(1) }]
    expect(weightSummary(logs, NOW)!.monthChangeKg).toBe(-5)
  })
  it('no month change when nothing is old enough', () => {
    expect(weightSummary([{ weightKg: 83, loggedAt: d(20) }, { weightKg: 80, loggedAt: d(1) }], NOW)!.monthChangeKg).toBeNull()
  })
})

describe('measurements', () => {
  beforeEach(() => localStorage.clear())
  it('validates cm and dates', () => {
    expect(validCm(90)).toBe(true)
    expect(validCm(5)).toBe(false)
    expect(validCm(400)).toBe(false)
    expect(validCm(NaN)).toBe(false)
    expect(validDate('2026-11-21', NOW)).toBe(true)
    expect(validDate('2027-01-01', NOW)).toBe(false) // the future
    expect(validDate('21/11/2026', NOW)).toBe(false)
    expect(validDate('2026-13-45', NOW)).toBe(false)
  })
  it('ignores bad input and replaces a second entry for the same site and day', () => {
    let list: Measurement[] = []
    list = addMeasurement(list, 'Waist', 5, '2026-11-20', NOW)
    list = addMeasurement(list, 'Waist', 90, '2027-01-01', NOW)
    expect(list).toHaveLength(0)
    list = addMeasurement(list, 'Waist', 90.04, '2026-11-20', NOW)
    list = addMeasurement(list, 'Waist', 89, '2026-11-20', NOW)
    expect(list).toHaveLength(1)
    expect(list[0].cm).toBe(89)
  })
  it('summary: latest and change versus the previous entry; sorted by date whatever the add order', () => {
    let list: Measurement[] = []
    list = addMeasurement(list, 'Waist', 88, '2026-11-20', NOW)
    list = addMeasurement(list, 'Waist', 91, '2026-10-01', NOW)
    list = addMeasurement(list, 'Waist', 89.5, '2026-11-01', NOW)
    expect(seriesFor(list, 'Waist').map((m) => m.cm)).toEqual([91, 89.5, 88])
    expect(siteSummary(list, 'Waist')).toEqual({ site: 'Waist', latestCm: 88, changeCm: -1.5, since: '2026-11-01' })
    expect(siteSummary(list, 'Chest')).toEqual({ site: 'Chest', latestCm: null, changeCm: null, since: null })
    list = addMeasurement(list, 'Chest', 100, '2026-11-20', NOW)
    expect(siteSummary(list, 'Chest').changeCm).toBeNull() // one entry: nothing to compare with
  })
  it('removes by id, stores per user and survives corrupt data', () => {
    let list: Measurement[] = addMeasurement([], 'Hips', 100, '2026-11-20', NOW)
    expect(saveMeasurements('u1', list)).toBe(true)
    expect(loadMeasurements('u1')).toHaveLength(1)
    expect(loadMeasurements('u2')).toEqual([])
    list = removeMeasurement(list, list[0].id)
    expect(list).toEqual([])
    localStorage.setItem('nutryos_body_v1_u3', '{oops')
    expect(loadMeasurements('u3')).toEqual([])
    localStorage.setItem('nutryos_body_v1_u4', JSON.stringify([{ id: 'x', site: 'Neck', cm: 40, date: '2026-11-01' }, { id: 'y', site: 'Waist', cm: 5, date: '2026-11-01' }]))
    expect(loadMeasurements('u4')).toEqual([]) // unknown site and out-of-range cm are dropped
  })
})

describe('sparkline', () => {
  it('needs two points; maps low to the bottom and high to the top', () => {
    expect(sparkPoints([5], 60, 20)).toBe('')
    const pts = sparkPoints([10, 20], 60, 20, 2).split(' ')
    expect(pts[0]).toBe('2.0,18.0')
    expect(pts[1]).toBe('58.0,2.0')
  })
  it('a flat series draws a flat line, not NaN', () => {
    expect(sparkPoints([7, 7, 7], 60, 20)).not.toContain('NaN')
  })
})
