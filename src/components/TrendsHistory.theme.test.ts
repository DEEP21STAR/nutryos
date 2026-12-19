import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

describe('Trends charts follow the theme', () => {
  const src = readFileSync('src/components/TrendsHistory.tsx', 'utf8')
  it('uses no hardcoded white-on-dark colours (they vanish on the light theme)', () => {
    expect(src).not.toMatch(/rgba\(255,\s*255,\s*255,/)
  })
  it('axis ticks use the theme tertiary text colour', () => {
    expect(src).toContain("fill: 'var(--color-text-tertiary)'")
  })
})
