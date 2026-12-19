import { describe, expect, it } from 'vitest'
import { matchChainFood } from '@/lib/chainFoods'
import { parsePrivateText } from '@/lib/privateTextParser'
import { resolveIdentifiedItems, defaultResolveDeps } from '@/lib/resolveFoodItems'
import { SUBWAY_NZ_SUBS } from '@/data/subwayNz'

// Expected values are worked out by hand from Subway NZ's October 2025 PDF rows (not from the code):
//   Chicken Classic 6-inch: 248 g, 481 kcal, 22.2 P, 22.1 F, 45.6 C (default bread: Italian herbs & cheese)
//   Chicken Classic filling: 60 g, 126 kcal, 9.5 P, 8.0 F, 3.3 C
const total = (m: NonNullable<ReturnType<typeof matchChainFood>>, k: 'kcal' | 'proteinG' | 'fatG' | 'carbsG') => (m.per100g[k] * m.grams) / 100

describe('Subway NZ chain foods', () => {
  it("Deep's exact order: footlong Chicken Classic, double meat, Italian herbs bread = 1214 kcal", () => {
    const m = matchChainFood('Subway Footlong Chicken Classic Double Meat on the Italian Herbs Bread')!
    expect(m).not.toBeNull()
    expect(m.grams).toBe(616) // 2*248 + 2*60
    expect(total(m, 'kcal')).toBeCloseTo(1214, 0) // 2*481 + 2*126
    expect(total(m, 'proteinG')).toBeCloseTo(63.4, 0) // 2*22.2 + 2*9.5
    expect(total(m, 'fatG')).toBeCloseTo(60.2, 0)
    expect(total(m, 'carbsG')).toBeCloseTo(97.8, 0)
    expect(m.name).toBe('Subway Footlong Chicken Classic, double meat') // bread is the sub's own: no swap
    expect(m.sourceRef).toContain('October 2025')
    expect(m.sourceRef).toContain('double meat = +1 filling portion (60 g) per 6 inches')
    expect(m.confidence).toBe('medium') // double meat is our reading of Subway's term, so not "high"
  })

  it('plain 6-inch Chicken Classic is exactly the printed row', () => {
    const m = matchChainFood('subway 6 inch chicken classic')!
    expect(m.grams).toBe(248)
    expect(total(m, 'kcal')).toBeCloseTo(481, 0)
    expect(m.confidence).toBe('high')
  })

  it('footlong doubles the printed values, as the PDF says', () => {
    const m = matchChainFood('a footlong chicken classic from subway')!
    expect(m.grams).toBe(496)
    expect(total(m, 'kcal')).toBeCloseTo(962, 0)
  })

  it('no size said: 6-inch assumed and flagged, not silently guessed', () => {
    const m = matchChainFood('subway chicken classic')!
    expect(m.grams).toBe(248)
    expect(m.sourceRef).toContain('size not said: 6-inch assumed')
    expect(m.confidence).toBe('medium')
  })

  it('swaps the bread using the bread table: Chicken Classic on white = -234 +195 kcal per 6 inches', () => {
    const m = matchChainFood('subway 6 inch chicken classic on white bread')!
    expect(total(m, 'kcal')).toBeCloseTo(481 - 234 + 195, 0)
    expect(m.sourceRef).toContain('bread swapped')
  })

  it('spoken short names work (BMT) and the "and" in Chicken and Bacon Ranch is part of the name', () => {
    expect(matchChainFood('subway footlong bmt')!.name).toContain('Italian B.M.T.')
    expect(matchChainFood('subway 6 inch chicken and bacon ranch')!.name).toContain('Chicken & Bacon Ranch')
  })

  it('does not hijack ordinary food: no Subway/size words, or no Subway sub name, returns null', () => {
    expect(matchChainFood('chicken classic')).toBeNull()
    expect(matchChainFood('a chicken sandwich')).toBeNull()
    expect(matchChainFood('subway something not on the menu')).toBeNull()
    expect(matchChainFood('two scrambled eggs')).toBeNull()
  })

  it('double meat on a sub with no single filling row is flagged, never invented', () => {
    const m = matchChainFood('subway 6 inch chicken and bacon ranch double meat')!
    expect(m.sourceRef).toContain('double meat NOT added')
    expect(total(m, 'kcal')).toBeCloseTo(422, 0)
  })

  it('every extracted sub has a full, plausible row (guards the PDF transcription)', () => {
    expect(SUBWAY_NZ_SUBS).toHaveLength(17)
    for (const s of SUBWAY_NZ_SUBS) {
      expect(s.grams).toBeGreaterThan(150)
      expect(s.kcal).toBeGreaterThan(250)
      expect(s.kcal).toBeLessThan(700)
      // energy columns agree: kcal ~ kJ / 4.184 (printed values are rounded, so allow slack)
      expect(Math.abs(s.kcal - s.kJ / 4.184)).toBeLessThan(6)
      expect(s.bread).toMatch(/bread$/i)
    }
  })
})

describe('Subway through the voice pipeline (parser + resolver)', () => {
  const run = async (text: string) => {
    const parsed = parsePrivateText(text, [], { fromSpeech: true })
    const deps = { ...defaultResolveDeps, myFoods: () => null, curated: async () => null, off: async () => null, cloudAiOptIn: () => false }
    return { parsed, items: await resolveIdentifiedItems(parsed.map((p) => ({ name: p.name, estimatedGrams: p.estimatedGrams })), deps) }
  }

  it("Deep's phrase becomes ONE resolved item with real numbers, not 'Needs numbers'", async () => {
    const { parsed, items } = await run('Subway Footlong Chicken Classic Double Meat on the Italian Herbs Bread')
    expect(parsed).toHaveLength(1)
    expect(items).toHaveLength(1)
    expect(items[0].source).toBe('curated')
    expect(items[0].calories).toBeCloseTo(1214, 0)
    expect(items[0].proteinG).toBeCloseTo(63.4, 0)
  })

  it('a counted order scales the numbers: "two" footlongs = 2x one footlong, plural accepted', async () => {
    const one = (await run('Subway footlong chicken classic')).items[0]
    const two = (await run('two Subway footlong chicken classics')).items[0]
    expect(two.calories).toBeGreaterThan(0)
    expect(two.calories).toBeCloseTo(one.calories * 2, -1)
    expect(two.estimatedGrams).toBeCloseTo(one.estimatedGrams * 2, 0)
  })

  it('"2 subway 6 inch meatball marinara" is not silently logged as one', async () => {
    const one = (await run('subway 6 inch meatball marinara')).items[0]
    const two = (await run('2 subway 6 inch meatball marinara')).items[0]
    expect(two.calories).toBeCloseTo(one.calories * 2, -1)
  })

  it('"with" inside the order does not split it', async () => {
    const { parsed } = await run('subway footlong chicken classic with double meat')
    expect(parsed).toHaveLength(1)
  })

  it('speech variants: "sub way", "foot long", and "herbs and cheese" stay one order', async () => {
    const { parsed, items } = await run('sub way foot long chicken classic double meat on italian herbs and cheese bread')
    expect(parsed).toHaveLength(1)
    expect(items[0].calories).toBeCloseTo(1214, 0)
  })

  it('a second item after "and" still gets its own row', async () => {
    const { parsed } = await run('subway footlong chicken classic double meat and a banana')
    expect(parsed).toHaveLength(2)
  })
})

describe("Domino's NZ (official page, per slice)", () => {
  const run = async (text: string) => {
    const parsed = parsePrivateText(text, [], { fromSpeech: true })
    const deps = { ...defaultResolveDeps, myFoods: () => null, curated: async () => null, off: async () => null, cloudAiOptIn: () => false }
    return { parsed, items: await resolveIdentifiedItems(parsed.map((p) => ({ name: p.name, estimatedGrams: p.estimatedGrams })), deps) }
  }

  it('one slice: numbers are exactly the page row (Simply Cheese, Classic Crust: 51 g, 119 kcal, 5.8 P)', async () => {
    const { items } = await run("a slice of Domino's simply cheese")
    expect(items).toHaveLength(1)
    expect(items[0].estimatedGrams).toBeCloseTo(51, 0)
    expect(items[0].calories).toBeCloseTo(119, 0)
    expect(items[0].proteinG).toBeCloseTo(5.8, 0)
    expect(items[0].sourceRef).toContain("Domino's NZ nutrition page")
  })

  it('"3 slices" triples it; the crust word picks that crust\'s row', async () => {
    const one = (await run("1 slice of Dominos simply cheese")).items[0]
    const three = (await run("3 slices of Dominos simply cheese")).items[0]
    expect(three.calories).toBeCloseTo(one.calories * 3, -1)
    const xl = (await run("a slice of Dominos extra large simply cheese")).items[0]
    expect(xl.estimatedGrams).toBeCloseTo(77, 0) // from the page's Extra Large row
    expect(xl.calories).toBeCloseTo(179, 0)
  })

  it('longest pizza name wins: "mega pepperoni" is not plain "pepperoni"', async () => {
    const mega = (await run("a slice of dominos mega pepperoni")).items[0]
    const plain = (await run("a slice of dominos pepperoni")).items[0]
    expect(mega.name).toContain('Mega Pepperoni')
    expect(plain.name).not.toContain('Mega')
  })

  it('whole pizza (Classic): "half a dominos simply cheese pizza" = 4 of its 8 slices', async () => {
    const half = (await run("half a dominos simply cheese pizza")).items[0]
    const slice = (await run("a slice of dominos simply cheese")).items[0]
    expect(half.calories).toBeCloseTo(slice.calories * 4, -1)
  })

  it('a pizza row Domino\'s own page contradicted is left out, never "fixed" (BBQ Sausage and Onion, Classic Crust)', async () => {
    const { items } = await run("a slice of dominos bbq sausage and onion")
    expect(items[0].source).not.toBe('curated')
    expect(items[0].calories).toBe(0)
  })

  it('needs "Domino\'s" in the words: a bare "pepperoni" is not a Domino\'s order', async () => {
    const { items } = await run('a slice of pepperoni')
    expect(items[0]?.sourceRef ?? '').not.toContain("Domino's")
  })
})

describe('everyday NZ foods resolve to the right curated record', () => {
  it('chocolate milk is the drink, not milk chocolate; fruit scone is not the plain scone', async () => {
    const { loadCuratedFoods } = await import('@/lib/curatedFoods')
    const { bestFuzzyMatch } = await import('@/lib/fuzzyMatch')
    const foods = await loadCuratedFoods()
    expect(bestFuzzyMatch('chocolate milk', foods)?.item.id).toBe('flavoured-milk-choc')
    expect(bestFuzzyMatch('milk chocolate', foods)?.item.id).toBe('chocolate-milk')
    expect(bestFuzzyMatch('fruit scone', foods)?.item.id).toBe('scone-fruit')
    expect(bestFuzzyMatch('scone', foods)?.item.id).toBe('scone')
  })
})
