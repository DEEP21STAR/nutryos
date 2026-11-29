import { describe, expect, it } from 'vitest'
import { caloriesTile, gymTile } from '@/lib/displayLink'

describe('display tiles', () => {
  it('calories: value is what is left, ring is eaten share, colour warns near and over the goal', () => {
    expect(caloriesTile(1000, 2200)).toMatchObject({ value: '1,200', rgb: '34d399' })
    expect(caloriesTile(2100, 2200)?.rgb).toBe('fbbf24')
    expect(caloriesTile(2500, 2200)).toMatchObject({ value: '0', fill: 1, rgb: 'f43f5e' })
  })
  it('refuses unusable numbers', () => {
    expect(caloriesTile(NaN, 2200)).toBeNull()
    expect(caloriesTile(100, 0)).toBeNull()
    expect(gymTile(1, 0)).toBeNull()
  })
  it('gym tile fills with the weekly goal', () => {
    expect(gymTile(2, 4)).toMatchObject({ value: '2/4', fill: 0.5 })
    expect(gymTile(4, 3)).toMatchObject({ fill: 1, rgb: '34d399' })
  })
})
