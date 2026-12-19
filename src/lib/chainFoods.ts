import { SUBWAY_NZ_BREADS, SUBWAY_NZ_MEATS, SUBWAY_NZ_SOURCE, SUBWAY_NZ_SUBS, type SubwayRow } from '@/data/subwayNz'
import type { Per100g } from '@/lib/offMedian'

/**
 * Branded chain foods (step 1.5 of the resolution chain). Today: Subway New Zealand, computed from
 * Subway's own published October 2025 per-ingredient table (src/data/subwayNz.ts), so a spoken order
 * such as "Subway footlong Chicken Classic, double meat, on Italian herbs bread" resolves to real
 * numbers instead of "Needs numbers".
 *
 * How the numbers are built (every assumption is written into `sourceRef`, nothing is hidden):
 *   - 6-inch = the row Subway prints. Footlong = those values doubled; Subway's guide states this itself.
 *   - A different bread than the sub's own: swap (new bread - the sub's default bread), per 6 inches.
 *   - "Double meat": one extra standard filling portion per 6 inches, using Subway's own filling row
 *     for that sub. That is our reading of Subway's "double meat"; the note says so. Subs with no
 *     single filling row (e.g. Chicken & Bacon Ranch) are returned without the extra and flagged.
 *   - No size said: 6-inch is assumed and flagged.
 * Returns null unless the text names Subway or a Subway size AND one of Subway's own sub names.
 */

export interface ChainMatch {
  name: string
  grams: number
  per100g: Per100g
  sourceRef: string
  confidence: 'high' | 'medium'
}

const STOP = new Set(['the', 'a', 'an', 'my', 'some', 'of', 'on', 'with', 'and', 'sub', 'subs', 'sandwich', 'toasted'])

/** Lowercase, letters/digits only, "b m t" / "b.m.t." -> "bmt", "foot long" -> "footlong". */
function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[®™]/g, '')
    .replace(/&/g, ' and ')
    .replace(/\bb\.?\s?m\.?\s?t\b\.?/g, 'bmt')
    .replace(/\bfoot\s+long(s)?\b/g, 'footlong$1')
    // Plurals from speech ("two chicken classics", "footlongs") match the singular menu name.
    .replace(/\b(footlong|classic|melt|club|sub)s\b/g, '$1')
    .replace(/\bsub\s+way\b/g, 'subway')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const words = (s: string) => norm(s).split(' ').filter((w) => w && !STOP.has(w))

/** Spoken short names Subway customers use for a sub. */
const SUB_ALIASES: Record<string, string> = {
  bmt: 'Italian B.M.T.®',
  'steak melt': 'Chipotle Steak Melt',
  teriyaki: 'Sweet Onion Chicken Teriyaki',
  'chicken teriyaki': 'Sweet Onion Chicken Teriyaki',
  meatball: 'Italian Meatball',
  'meatball marinara': 'Italian Meatball',
  falafel: 'Smashed Falafel',
}

function findSub(text: string) {
  const t = ` ${norm(text)} `
  const tw = new Set(words(text))
  let best: { sub: (typeof SUBWAY_NZ_SUBS)[number]; score: number } | null = null
  for (const sub of SUBWAY_NZ_SUBS) {
    const sw = words(sub.name)
    if (sw.length === 0 || !sw.every((w) => tw.has(w))) continue
    if (!best || sw.length > best.score) best = { sub, score: sw.length }
  }
  if (best) return best.sub
  for (const [alias, name] of Object.entries(SUB_ALIASES)) {
    if (t.includes(` ${alias} `)) return SUBWAY_NZ_SUBS.find((s) => s.name === name) ?? null
  }
  return null
}

const BREAD_PATTERNS: Array<{ re: RegExp; bread: string }> = [
  { re: /\bitalian herbs?\b|\bherbs and cheese\b|\bherb and cheese\b/, bread: 'Italian Herbs & Cheese Bread' },
  { re: /\bmalted rye\b|\brye\b/, bread: 'Malted Rye Bread' },
  { re: /\broasted garlic\b|\bgarlic bread\b/, bread: 'Roasted Garlic Bread' },
  { re: /\bwheat\b|\bmultigrain\b|\bwholemeal\b/, bread: 'Wheat Bread' },
  { re: /\bwhite bread\b|\bon white\b/, bread: 'White Bread' },
]

function breadRow(name: string) {
  return SUBWAY_NZ_BREADS.find((b) => b.name.toLowerCase() === name.toLowerCase())
}
/** The PDF prints the default bread lowercase, e.g. "Italian herbs & cheese bread". */
const sameBread = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

const FIELDS: Array<keyof SubwayRow> = ['grams', 'kJ', 'kcal', 'proteinG', 'fatG', 'satFatG', 'carbsG', 'sugarsG', 'fibreG', 'sodiumMg']
const add = (a: SubwayRow, b: SubwayRow, k = 1): SubwayRow => Object.fromEntries(FIELDS.map((f) => [f, a[f] + b[f] * k])) as unknown as SubwayRow
const scale = (a: SubwayRow, k: number): SubwayRow => Object.fromEntries(FIELDS.map((f) => [f, a[f] * k])) as unknown as SubwayRow
const r4 = (n: number) => Math.round(n * 10000) / 10000

export function matchChainFood(query: string): ChainMatch | null {
  const q = norm(query)
  const hasSize = /\bfootlongs?\b|\b(?:12|twelve)\s?inch\b|\b(?:6|six)\s?inch\b/.test(q)
  if (!/\bsubway\b/.test(q) && !hasSize) return null
  const sub = findSub(query)
  if (!sub) return null

  const footlong = /\bfootlongs?\b|\b(?:12|twelve)\s?inch\b/.test(q)
  const size = footlong ? 2 : 1
  const notes: string[] = []
  let confidence: ChainMatch['confidence'] = 'high'

  let row: SubwayRow = sub
  let label = `Subway ${footlong ? 'Footlong' : '6-inch'} ${sub.name.replace(/®/g, '')}`

  // Bread swap (per 6 inches).
  const asked = BREAD_PATTERNS.find((p) => p.re.test(q))
  if (asked && !sameBread(asked.bread, sub.bread)) {
    const next = breadRow(asked.bread)
    const prev = breadRow(sub.bread) // the PDF's own bread name matches the bread table, case aside
    if (next && prev) {
      row = add(add(row, next), prev, -1)
      label += ` on ${asked.bread}`
      notes.push(`bread swapped from ${prev.name} to ${next.name}`)
      confidence = 'medium'
    }
  }

  // Double meat: one extra standard filling portion per 6 inches.
  if (/\bdouble (?:the )?(?:meat|chicken|protein|filling)\b|\bextra meat\b|\bdoubled? up\b/.test(q)) {
    const meat = sub.meat ? SUBWAY_NZ_MEATS.find((m) => m.name === sub.meat) : undefined
    if (meat) {
      row = add(row, meat)
      label += ', double meat'
      notes.push(`double meat = +1 filling portion (${meat.grams} g) per 6 inches`)
      confidence = 'medium'
    } else {
      notes.push('double meat NOT added: Subway lists no single filling row for this sub')
      confidence = 'medium'
    }
  }

  if (!hasSize) {
    notes.push('size not said: 6-inch assumed')
    confidence = 'medium'
  }

  const total = scale(row, size)
  const per = (n: number) => r4((n / total.grams) * 100)
  const sizeNote = footlong ? 'footlong = 6-inch values doubled (as Subway\'s guide states)' : '6-inch as printed'
  return {
    name: label,
    grams: Math.round(total.grams * 10) / 10,
    per100g: { kcal: per(total.kcal), proteinG: per(total.proteinG), fatG: per(total.fatG), carbsG: per(total.carbsG), fiberG: per(total.fibreG), sugarG: per(total.sugarsG) },
    sourceRef: `${SUBWAY_NZ_SOURCE.db}, ${SUBWAY_NZ_SOURCE.id} · ${sizeNote}${notes.length ? ' · ' + notes.join('; ') : ''}`,
    confidence,
  }
}
