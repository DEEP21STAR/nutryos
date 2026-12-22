import type { Per100g } from '@/lib/offMedian'

/**
 * The complete food databases, searchable on the phone: FSANZ AFCD Release 3 (about 1,600 foods) and USDA FoodData Central
 * SR Legacy (about 7,800 foods, including dishes and fast food). They load only when a food is not found in the faster
 * tables, so they cost nothing at start-up. Every number comes straight from the official data; nothing is typed by hand.
 */
export interface IndexedFood { id: string; name: string; per100g: Per100g; db: 'AFCD' | 'USDA SR Legacy'; url: string; tokens: Set<string>; /** stems of the part before the first comma: the food itself, before its descriptions */ lead: string; ingredient: boolean }
export interface FoodIndexMatch { name: string; per100g: Per100g; db: IndexedFood['db']; id: string; url: string; coverage: number; score: number }

const STOP = new Set(['with', 'and', 'of', 'the', 'a', 'an', 'in', 'on', 'no', 'added', 'style', 'type', 'or', 'for'])
/** NZ/AU words and the words the databases use for the same food. A query word is covered if it or any of these is present. */
const SYNONYMS: Record<string, string[]> = {
  chip: ['fry', 'crisp'], mince: ['ground'], capsicum: ['pepper'], courgette: ['zucchini'], aubergine: ['eggplant'], coriander: ['cilantro'],
  prawn: ['shrimp'], biscuit: ['cookie', 'cracker'], lolly: ['candy'], takeaway: ['fast'], cuppa: ['tea'], yoghurt: ['yogurt'], yogurt: ['yoghurt'],
  beetroot: ['beet'], rockmelon: ['cantaloupe'], swede: ['rutabaga'], mash: ['whip'], sausage: ['frankfurter'], ham: ['pork'], bacon: ['pork'],
}

/** A crude stem applied to BOTH sides, so "mash", "mashed" and "mashing" meet; it need not be a real word. */
export function stem(w: string): string {
  let s = w.toLowerCase()
  if (s.length > 4 && s.endsWith('ies')) return s.slice(0, -3) + 'y'
  for (const suf of ['ing', 'ed', 'es', 's']) if (s.length > suf.length + 2 && s.endsWith(suf)) { s = s.slice(0, -suf.length); break }
  return s
}
export const tokenize = (text: string): string[] => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter((t) => t && !STOP.has(t)).map(stem)

/**
 * Entries for something you add to or make food FROM, not the food itself: "Salad dressing", "Curry powder", dry soup mix.
 * They are offered only when the person said that word: better "Needs numbers" than a bowl of dressing at 427 kcal per 100 g. "without dressing" does not count as dressing.
 */
const INGREDIENT = /\b(dressing|powder|paste|dry mix|crystals|condensed|dehydrated|unprepared|not prepared|spices?|seed oil|separable fat|extract|concentrate|babyfood|infant)\b/i
const leadOf = (name: string) => tokenize(name.split(',')[0]).join(' ')
const isIngredient = (name: string) => INGREDIENT.test(name.replace(/\b(?:without|no)\s+\w+/gi, '').replace(/prepared from (?:instant )?dry mix/gi, ''))

/** The tables have no plain green salad, only fruit salad and dressings, so leaves are the nearest honest entry (the row says to check it). */
const PLAIN_SALAD = /^(?:(?:plain|green|garden|side|leafy|mixed leaf) )?salads?$/i

const PREPARED = new Set(['cook', 'boil', 'grill', 'bake', 'roast', 'fri', 'steam', 'prepar'])
let loading: Promise<IndexedFood[]> | null = null

type Rows = Array<[string, string, number, number, number, number, number | null, number | null]>
function rowsToFoods(rows: Rows, db: IndexedFood['db']): IndexedFood[] {
  return rows.map(([id, name, kcal, p, f, c, fib, sug]) => ({
    id, name, db, tokens: new Set(tokenize(name)), lead: leadOf(name), ingredient: isIngredient(name),
    per100g: { kcal, proteinG: p, fatG: f, carbsG: c, fiberG: fib ?? undefined, sugarG: sug ?? undefined },
    url: db === 'AFCD' ? 'https://www.foodstandards.gov.au/science-data/food-nutrient-databases/afcd' : `https://fdc.nal.usda.gov/food-details/${id}/nutrients`,
  }))
}

/** Loads both databases once (two separate downloads, cached by the browser). */
export function loadFoodIndex(): Promise<IndexedFood[]> {
  loading ??= (async () => {
    const [a, u] = await Promise.all([import('@/data/afcdFull.json'), import('@/data/usdaFull.json')])
    return [...rowsToFoods((a.default as unknown as { foods: Rows }).foods, 'AFCD'), ...rowsToFoods((u.default as unknown as { foods: Rows }).foods, 'USDA SR Legacy')]
  })()
  loading.catch(() => { loading = null })
  return loading
}

/** Best matches for a spoken or typed food, strongest first. A word counts as covered if the food (or a synonym) has it. */
export function searchFoods(foods: IndexedFood[], said: string, limit = 5): FoodIndexMatch[] {
  const query = PLAIN_SALAD.test(said.trim()) ? 'lettuce raw' : said
  const q = tokenize(query)
  if (q.length === 0) return []
  const wantsRaw = q.includes('raw')
  const wantsIngredient = INGREDIENT.test(query) || /\bbaby\b/i.test(query)
  const asked = q.join(' ')
  const scored: FoodIndexMatch[] = []
  for (const f of foods) {
    if (f.ingredient && !wantsIngredient) continue
    let hit = 0
    for (const t of q) if (f.tokens.has(t) || (SYNONYMS[t] ?? []).some((s) => f.tokens.has(stem(s)))) hit++
    if (hit === 0) continue
    const coverage = hit / q.length
    if (coverage < 1 && q.length > 1 && hit < 2) continue // one shared word out of several is not a match
    const nameTokens = f.tokens.size
    let score = coverage
    if (f.tokens.has(q[0])) score += 0.12 // the main word leads the name ("Potato, boiled", not "Sweet ... potato")
    score -= 0.01 * nameTokens // plainer entries beat long, very specific ones
    if (!wantsRaw && f.tokens.has('raw')) score -= 0.08
    if (!wantsRaw && [...PREPARED].some((p) => f.tokens.has(p))) score += 0.04 // people mostly log what they ate, which was cooked
    if (q.length === 1 && f.lead === asked) score += 0.15 // "Goat, leg" is goat; "Cheese, goat" is cheese
    if (f.db === 'AFCD') score += 0.05 // the NZ/AU table first
    scored.push({ name: f.name, per100g: f.per100g, db: f.db, id: f.id, url: f.url, coverage, score })
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit)
}
