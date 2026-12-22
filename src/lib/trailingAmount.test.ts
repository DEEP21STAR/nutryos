import { describe, expect, it } from 'vitest'
import { parseFoodTextPrivate } from '@/lib/privateTextParser'

const read = async (t: string) => (await parseFoodTextPrivate(t)).map((i) => [i.phrase, i.estimatedGrams])

describe('an amount written after the food', () => {
  it.each([
    ['chicken breast 200g', [['chicken breast', 200]]],
    ['chicken breast 200 grams, white rice 180 g', [['chicken breast', 200], ['white rice', 180]]],
    ['chicken breast (200g) and banana', [['chicken breast', 200], ['banana', 120]]],
    ['chicken breast - 200g', [['chicken breast', 200]]],
    ['chicken breast, 200g, white rice, 180g', [['chicken breast', 200], ['white rice', 180]]],
    ['chicken breast 0.2 kg', [['chicken breast', 200]]],
    ['200g chicken breast', [['chicken breast', 200]]],
  ])('%s', async (text, want) => { expect(await read(text)).toEqual(want) })

  it('reads a trailing count such as "banana x2"', async () => {
    const [two] = await parseFoodTextPrivate('banana x2')
    const [one] = await parseFoodTextPrivate('one banana')
    expect(two.phrase).toBe('banana')
    expect(two.estimatedGrams).toBe(one.estimatedGrams * 2)
  })
  it('leaves a leading count alone', async () => {
    expect((await parseFoodTextPrivate('2 bananas'))[0].qty).toBe(2)
  })
})
