import { describe, expect, it, vi } from 'vitest'
import { defaultResolveDeps, resolveIdentifiedItems, type ResolveDeps } from '@/lib/resolveFoodItems'
import { matchCuratedFood } from '@/lib/curatedFoods'
import type { OffMacros } from '@/lib/openFoodFacts'
import type { AiEstimate } from '@/lib/cloudAi'
import { itemNeedsNumbers } from '@/lib/mealGuards'

const OFF_HIT: OffMacros = {
  code: '123',
  productName: 'Zorble Snack Bar',
  caloriesPer100g: 400,
  proteinPer100gG: 10,
  fatPer100gG: 20,
  carbsPer100gG: 45,
  validCount: 6,
}

function deps(over: Partial<ResolveDeps> = {}): ResolveDeps {
  return {
    myFoods: vi.fn(() => null),
    curated: vi.fn(matchCuratedFood),
    off: vi.fn(async () => null),
    aiEstimate: vi.fn(async (items) => items.map(() => null)),
    cloudAiOptIn: () => false,
    ...over,
  }
}

describe('resolution chain', () => {
  it('step 1: My Foods wins and stops the chain', async () => {
    const d = deps({
      myFoods: vi.fn(() => ({
        item: { id: 'm1', name: 'My whey', per100g: { kcal: 380, proteinG: 80, fatG: 5, carbsG: 6 }, updatedAt: '', aliases: [] },
        alias: 'My whey',
        score: 1,
        queryCoverage: 1,
      })),
    })
    const [item] = await resolveIdentifiedItems([{ name: 'my whey', estimatedGrams: 30 }], d)
    expect(item).toMatchObject({ source: 'my-foods', name: 'My whey', calories: 114, confidence: 'high' })
    expect(d.curated).not.toHaveBeenCalled()
    expect(d.off).not.toHaveBeenCalled()
  })

  it('step 2: curated table resolves whey to 100-140 kcal per 30 g with a source ref', async () => {
    const d = deps()
    const [item] = await resolveIdentifiedItems([{ name: 'whey protien powder', estimatedGrams: 30 }], d)
    expect(item.source).toBe('curated')
    expect(item.calories).toBeGreaterThanOrEqual(100)
    expect(item.calories).toBeLessThanOrEqual(140)
    expect(item.sourceRef).toMatch(/^AFCD F\d+/)
    expect(d.off).not.toHaveBeenCalled()
  })

  it('step 2: a partial match says what was said and what was found (never a silent stand-in)', async () => {
    const d = deps({
      curated: vi.fn(async () => ({
        item: { id: 'f1', name: 'Pineapple', aliases: ['pineapple'], serving: { grams: 50, label: '1 slice' }, per100g: { kcal: 41, proteinG: 0.5, fatG: 0.1, carbsG: 10 }, confidence: 'high', source: { db: 'AFCD', id: 'F1' } },
        alias: 'pineapple',
        score: 0.8,
        queryCoverage: 0.5,
      })) as never,
    })
    const [item] = await resolveIdentifiedItems([{ name: 'pineapple lump', estimatedGrams: 0 }], d)
    expect(item.confidence).toBe('medium')
    expect(item.sourceRef).toContain('you said "pineapple lump"')
    expect(item.sourceRef).toContain('"Pineapple"')
  })

  it('step 2: water is a confirmed 0, not a "needs numbers" item', async () => {
    const [item] = await resolveIdentifiedItems([{ name: 'glass of water', estimatedGrams: 250 }], deps())
    expect(item.calories).toBe(0)
    expect(item.zeroConfirmed).toBe(true)
    expect(itemNeedsNumbers(item)).toBe(false)
  })

  it('step 3: Open Food Facts is used only when the table misses', async () => {
    const d = deps({ off: vi.fn(async () => OFF_HIT) })
    const [item] = await resolveIdentifiedItems([{ name: 'zorble snack bar', estimatedGrams: 50 }], d)
    expect(d.off).toHaveBeenCalledWith('zorble snack bar')
    expect(item).toMatchObject({ source: 'off', calories: 200, offCode: '123', confidence: 'medium' })
    expect(item.sourceRef).toContain('median of 6')
  })

  it('step 4: AI estimate is NOT called without opt-in -> item needs numbers', async () => {
    const d = deps()
    const [item] = await resolveIdentifiedItems([{ name: 'zorbleflax', estimatedGrams: 100 }], d)
    expect(d.aiEstimate).not.toHaveBeenCalled()
    expect(item.source).toBe('unresolved')
    expect(itemNeedsNumbers(item)).toBe(true)
  })

  it('step 4: with opt-in, unresolved items get one batched AI estimate, badged as such', async () => {
    const est: AiEstimate = { name: 'zorbleflax', calories: 210, proteinG: 4, fatG: 9, carbsG: 28, confidence: 'low' }
    const d = deps({ cloudAiOptIn: () => true, aiEstimate: vi.fn(async () => [est]) })
    const items = await resolveIdentifiedItems(
      [
        { name: 'banana', estimatedGrams: 120 },
        { name: 'zorbleflax', estimatedGrams: 100 },
      ],
      d,
    )
    expect(d.aiEstimate).toHaveBeenCalledTimes(1)
    expect(d.aiEstimate).toHaveBeenCalledWith([{ name: 'zorbleflax', grams: 100 }])
    expect(items[0].source).toBe('curated')
    expect(items[1]).toMatchObject({ source: 'ai-estimate', calories: 210, confidence: 'low' })
  })

  it('step 4: an AI answer of "no estimate" (null) leaves the item as needs-numbers', async () => {
    const d = deps({ cloudAiOptIn: () => true })
    const [item] = await resolveIdentifiedItems([{ name: 'zorbleflax', estimatedGrams: 100 }], d)
    expect(d.aiEstimate).toHaveBeenCalledTimes(1)
    expect(itemNeedsNumbers(item)).toBe(true)
  })

  it('a failing step falls through instead of producing zeros', async () => {
    const d = deps({
      curated: vi.fn(async () => {
        throw new Error('chunk failed to load')
      }),
      off: vi.fn(async () => OFF_HIT),
    })
    const [item] = await resolveIdentifiedItems([{ name: 'banana', estimatedGrams: 100 }], d)
    expect(item.source).toBe('off')
    expect(item.calories).toBeGreaterThan(0)
  })

  it('never returns a 0-kcal item without either a confirmed zero or the unresolved flag', async () => {
    const names = ['whey protein powder', 'milk', 'banana', 'zorbleflax', 'water', 'diet coke', '']
    const items = await resolveIdentifiedItems(names.map((name) => ({ name, estimatedGrams: 100 })), deps())
    for (const it of items) {
      if (it.calories === 0) expect(it.zeroConfirmed === true || it.source === 'unresolved').toBe(true)
    }
  })

  it('the default deps keep cloud AI off', () => {
    expect(defaultResolveDeps.cloudAiOptIn()).toBe(false)
  })
})

describe('partial-match note carries the spoken phrase from the parser', () => {
  it('"said" (set by the parser) is quoted even though the resolver saw only the matched name', async () => {
    const d = deps()
    const [item] = await resolveIdentifiedItems([{ name: 'banana', estimatedGrams: 120, said: 'banana smoothie' }], d)
    expect(item.sourceRef).toContain('you said "banana smoothie"')
  })
  it('no "said" and a full match: no note', async () => {
    const [item] = await resolveIdentifiedItems([{ name: 'banana', estimatedGrams: 120 }], deps())
    expect(item.sourceRef ?? '').not.toContain('you said')
  })
})

describe('spoken words are remembered on a partial match', () => {
  it('sets `said` on a partial match and not on a full one', async () => {
    const [part] = await resolveIdentifiedItems([{ name: 'banana', estimatedGrams: 120, said: 'banana smoothie' }], deps())
    expect(part.said).toBe('banana smoothie')
    expect(part.confidence).toBe('medium') // a stand-in is never shown as "high"
    const [full] = await resolveIdentifiedItems([{ name: 'banana', estimatedGrams: 120 }], deps())
    expect(full.said).toBeUndefined()
  })
})

describe('the complete databases tier', () => {
  const none: ResolveDeps = { myFoods: () => null, curated: async () => null, off: async () => null, aiEstimate: async () => [], cloudAiOptIn: () => false }
  const mashed = { name: 'Potatoes, mashed, home-prepared, whole milk and butter added', per100g: { kcal: 113, proteinG: 2, fatG: 4.2, carbsG: 17, fiberG: 1.5, sugarG: 1.4 }, db: 'USDA SR Legacy' as const, id: '170437', url: 'u', coverage: 1, score: 1 }
  it('finds a food the quick table has nothing for, named as said, with the database entry shown', async () => {
    const items = await resolveIdentifiedItems([{ name: 'potato mash', estimatedGrams: 200 }], { ...none, index: async () => mashed })
    expect(items[0].source).toBe('curated')
    expect(items[0].name).toBe('Potato mash')
    expect(items[0].calories).toBe(226)
    expect(items[0].sourceRef).toContain('USDA SR Legacy 170437')
    expect(items[0].sourceRef).toContain('Potatoes, mashed')
  })
  it('beats a partial stand-in from the quick table', async () => {
    const partial = { item: { id: 'potato-boiled', name: 'Potato, boiled', per100g: { kcal: 70, proteinG: 2, fatG: 0.1, carbsG: 16 }, serving: { grams: 150, label: '1' }, confidence: 'high', source: { db: 'AFCD', id: 'F1' } }, score: 0.6, queryCoverage: 0.5 } as never
    const items = await resolveIdentifiedItems([{ name: 'potato', said: 'potato mash', estimatedGrams: 200 }], { ...none, curated: async () => partial, index: async () => mashed })
    expect(items[0].name).toBe('Potato mash')
    expect(items[0].calories).toBe(226)
  })
  it('keeps the stand-in when the databases are unavailable', async () => {
    const partial = { item: { id: 'potato-boiled', name: 'Potato, boiled', per100g: { kcal: 70, proteinG: 2, fatG: 0.1, carbsG: 16 }, serving: { grams: 150, label: '1' }, confidence: 'high', source: { db: 'AFCD', id: 'F1' } }, score: 0.6, queryCoverage: 0.5 } as never
    const items = await resolveIdentifiedItems([{ name: 'potato', said: 'potato mash', estimatedGrams: 200 }], { ...none, curated: async () => partial, index: async () => { throw new Error('offline') } })
    expect(items[0].name).toBe('Potato, boiled')
    expect(items[0].said).toBe('potato mash')
  })
})

describe('when the databases tier is NOT used', () => {
  const none: ResolveDeps = { myFoods: () => null, curated: async () => null, off: async () => null, aiEstimate: async () => [], cloudAiOptIn: () => false }
  it('keeps a decent hand-picked half-match (most words explained) and never asks the databases', async () => {
    const decent = { item: { id: 'chicken-breast-grilled', name: 'Chicken breast, grilled', per100g: { kcal: 165, proteinG: 31, fatG: 3.6, carbsG: 0 }, serving: { grams: 120, label: '1 breast' }, confidence: 'high', source: { db: 'AFCD', id: 'F9' } }, score: 0.8, queryCoverage: 0.67 } as never
    const index = vi.fn(async () => null)
    const items = await resolveIdentifiedItems([{ name: 'grilled chicken breast sliced', estimatedGrams: 150 }], { ...none, curated: async () => decent, index })
    expect(items[0].name).toBe('Chicken breast, grilled')
    expect(index).not.toHaveBeenCalled()
  })
})
