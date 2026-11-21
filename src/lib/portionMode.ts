/**
 * "Photo portions" setting. 'grams' (default) trusts the weights the vision model guesses. 'size'
 * (experimental) asks the model only for what it can judge (what the food is, how many separate
 * pieces, and small / medium / large) and works the weight out here from the NZ/AU food table's
 * serving size, so a small model never has to invent a number in grams. In a test on seven stock
 * photos (scripts/eval) it removed the repeated-number problem; it is NOT yet shown to be more
 * accurate than 'grams' on weighed meals, which is why it is off by default and labelled experimental.
 */
import { typicalGramsFor, typicalRange } from '@/lib/portionGuard'

export type PhotoPortionMode = 'grams' | 'size'
const MODE_KEY = 'nutryos_photo_portion_mode'

export function getPhotoPortionMode(): PhotoPortionMode {
  try { return localStorage.getItem(MODE_KEY) === 'size' ? 'size' : 'grams' } catch { return 'grams' }
}

export function setPhotoPortionMode(mode: PhotoPortionMode): void {
  try { localStorage.setItem(MODE_KEY, mode) } catch { /* storage blocked: the choice just is not remembered */ }
}

export const SIZE_FACTOR: Record<'small' | 'medium' | 'large', number> = { small: 0.7, medium: 1, large: 1.4 }
export const MAX_PIECES = 6

// Foods that are one heap, portion or liquid: a "count" for these is meaningless (a small model once answered 30 pieces of rice).
const HEAP = /\b(rice|pasta|noodle|noodles|spaghetti|macaroni|couscous|quinoa|salad|lettuce|greens|rocket|arugula|spinach|vegetable|vegetables|veg|broccoli|peas|beans|corn|mash|mashed|potato|potatoes|chips|fries|sauce|gravy|soup|stew|curry|porridge|oats|cereal|muesli|yoghurt|yogurt|mince|coleslaw|stir.?fry|dressing|oil|butter|juice|milk|coffee|tea|water|smoothie|ice cream|cheese sauce)\b/i
const COUNTABLE = /\b(egg|eggs|sausage|sausages|bacon|slice|slices|piece|pieces|wing|wings|nugget|nuggets|banana|apple|orange|burger|bun|roll|biscuit|cookie|muffin|patty|meatball|meatballs|tomato|tomatoes|toast|sandwich|wrap|pizza|drumstick|fillet|breast|kiwifruit|pear)\b/i

/** How many pieces to trust: heaps are 1; countable foods 1 to MAX_PIECES; anything else at most 3. */
export function trustedCount(name: string, count: unknown): number {
  const n = Number(count)
  const whole = Number.isFinite(n) && n >= 1 ? Math.round(n) : 1
  if (HEAP.test(name) && !COUNTABLE.test(name)) return 1
  if (COUNTABLE.test(name)) return Math.min(MAX_PIECES, whole)
  return Math.min(3, whole)
}

export function normSize(size: unknown): 'small' | 'medium' | 'large' {
  const s = String(size ?? '').trim().toLowerCase()
  return s === 'small' || s === 'large' ? s : 'medium'
}

/**
 * Grams for a "count x size" answer: pieces x (the food table's serving, else the food class's typical
 * portion) x size factor, kept inside the class's believable range. Null when the food is not
 * recognised at all: the caller then lets the normal lookup choose its own serving size.
 */
export function sizeToGrams(name: string, count: unknown, size: unknown, servingGrams: number | null): number | null {
  const base = servingGrams && servingGrams > 0 ? servingGrams : typicalGramsFor(name)
  if (!base) return null
  const pieces = trustedCount(name, count)
  let g = base * pieces * SIZE_FACTOR[normSize(size)]
  const r = typicalRange(name)
  if (r && !(servingGrams && servingGrams > 0)) g = Math.min(r.typical[1], Math.max(r.typical[0], g))
  return Math.max(1, Math.round(g))
}

/** The prompt for 'size' mode (the same text as scripts/eval/prompts/size.txt). */
export const SIZE_PROMPT =
  'Identify the distinct foods visible in this photo, each ONCE, at most 6. For each give: "name" (a short generic food name suitable for a nutrition database lookup, e.g. "grilled chicken breast"), ' +
  '"count" (how many separate pieces or servings you can see, a whole number; use 1 for a heap or a single portion), and "size" ("small", "medium" or "large" compared with a normal single serving of that food). ' +
  'Respond ONLY with valid JSON, no markdown, no commentary, in this exact shape: {"items":[{"name":"string","count":number,"size":"small"}]}. Do not give weights in grams.'
