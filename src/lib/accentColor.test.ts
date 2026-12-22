import { describe, expect, it } from 'vitest'
import { ACCENT_PRESETS } from '@/lib/accentColor'

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }

describe('accent colours', () => {
  it.each(Object.entries(ACCENT_PRESETS))('%s is readable as text on the light theme', (_, p) => {
    expect(contrast(p.onLight, '#f7f7fa')).toBeGreaterThanOrEqual(4.5)
  })
})
