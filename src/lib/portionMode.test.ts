import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getPhotoPortionMode, normSize, setPhotoPortionMode, sizeToGrams, trustedCount } from './portionMode'
import { identifyFoodViaOllama } from './ollamaVision'
import { setOllamaUrl } from './ollamaVision'

beforeEach(() => localStorage.clear())

describe('the setting', () => {
  it('defaults to grams, remembers size, ignores junk', () => {
    expect(getPhotoPortionMode()).toBe('grams')
    setPhotoPortionMode('size')
    expect(getPhotoPortionMode()).toBe('size')
    localStorage.setItem('nutryos_photo_portion_mode', 'banana')
    expect(getPhotoPortionMode()).toBe('grams')
  })
})

describe('trustedCount', () => {
  it('heaps are always one, however many the model claims', () => {
    expect(trustedCount('rice', 30)).toBe(1)
    expect(trustedCount('pasta shells', 35)).toBe(1)
    expect(trustedCount('salad greens', 30)).toBe(1)
    expect(trustedCount('ground beef', 20)).toBe(3) // not a heap word and not countable: capped at 3
  })
  it('countable foods keep their count up to 6; unknown foods are capped at 3; junk is 1', () => {
    expect(trustedCount('fried egg', 2)).toBe(2)
    expect(trustedCount('sausage', 9)).toBe(6)
    expect(trustedCount('chicken wings', 4)).toBe(4)
    expect(trustedCount('mystery thing', 5)).toBe(3)
    expect(trustedCount('banana', 0)).toBe(1)
    expect(trustedCount('banana', 'lots')).toBe(1)
    expect(trustedCount('banana', 2.6)).toBe(3)
  })
  it('a name with both a heap and a countable word counts as countable (egg fried rice stays one heap only if no countable word)', () => {
    expect(trustedCount('egg fried rice', 3)).toBe(3)
  })
})

describe('normSize', () => {
  it('accepts small and large, anything else is medium', () => {
    expect(normSize('Small')).toBe('small')
    expect(normSize(' LARGE ')).toBe('large')
    expect(normSize('huge')).toBe('medium')
    expect(normSize(undefined)).toBe('medium')
  })
})

describe('sizeToGrams', () => {
  it('uses the food table serving: 1 medium banana at 118 g is 118 g; 2 large eggs scale by 1.4', () => {
    expect(sizeToGrams('banana', 1, 'medium', 118)).toBe(118)
    expect(sizeToGrams('fried egg', 2, 'large', 46)).toBe(129)
    expect(sizeToGrams('banana', 1, 'small', 118)).toBe(83)
  })
  it('falls back to the food class typical portion, kept inside the believable range', () => {
    // rice class [60,500] -> geometric middle 173; one large heap is 173 x 1.4 = 242
    expect(sizeToGrams('white rice cooked', 30, 'large', null)).toBe(242)
    // a 6-piece sausage x large from the class middle can never leave the class range
    const g = sizeToGrams('sausage', 6, 'large', null)!
    expect(g).toBeLessThanOrEqual(450)
    expect(g).toBeGreaterThan(40)
  })
  it('a serving from the table is not clamped to the class range (it is real data)', () => {
    expect(sizeToGrams('olive oil', 1, 'large', 200)).toBe(280)
  })
  it('returns null for a food it does not recognise at all', () => {
    expect(sizeToGrams('zorbleflax', 1, 'medium', null)).toBeNull()
  })
})

describe('Ollama path in size mode', () => {
  afterEach(() => vi.unstubAllGlobals())
  function stubOllama(answer: unknown, seen: { prompt?: string } = {}) {
    setOllamaUrl('http://ollama.test:11434')
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
      seen.prompt = JSON.parse(String(init?.body)).prompt
      return new Response(JSON.stringify({ response: JSON.stringify(answer) }), { status: 200 })
    }))
    return seen
  }
  it('sends the count x size prompt and turns the answer into grams from the food table', async () => {
    setPhotoPortionMode('size')
    const seen = stubOllama({ items: [{ name: 'banana', count: 1, size: 'medium' }, { name: 'white rice', count: 30, size: 'large' }, { name: 'zorbleflax', count: 2, size: 'small' }] })
    const { items } = await identifyFoodViaOllama(new Blob(['x'], { type: 'image/jpeg' }))
    expect(seen.prompt).toContain('Do not give weights in grams')
    const by = Object.fromEntries(items.map((i) => [i.name, i.estimatedGrams]))
    expect(by['banana']).toBeGreaterThan(60)
    expect(by['banana']).toBeLessThan(220) // a banana, not 470 g
    expect(by['white rice']).toBeLessThan(600) // 30 "pieces" of rice are ignored
    expect(by['zorbleflax']).toBe(0) // unknown: 0 means "let the normal lookup choose a serving"
  })
  it('in grams mode (default) it still sends the old prompt and passes the model weights through', async () => {
    const seen = stubOllama({ items: [{ name: 'banana', estimated_grams: 150 }] })
    const { items } = await identifyFoodViaOllama(new Blob(['x'], { type: 'image/jpeg' }))
    expect(seen.prompt).not.toContain('Do not give weights')
    expect(items).toEqual([{ name: 'banana', estimatedGrams: 150 }])
  })
  it('skips an answer item with no name instead of crashing', async () => {
    stubOllama({ items: [{ estimated_grams: 100 }, { name: '', estimated_grams: 50 }, { name: 'apple', estimated_grams: 150 }] })
    const { items } = await identifyFoodViaOllama(new Blob(['x'], { type: 'image/jpeg' }))
    expect(items.map((i) => i.name)).toEqual(['apple'])
  })
})
