/**
 * Portion sanity checks for photo-estimated meals. A photo gives the app a name and a guessed
 * weight; weight is the least certain part, and a wrong weight scales every macro. These checks
 * catch clear outliers (a "single serve" of rice that is 900 g, an egg that is 5 g) and say what a
 * typical serving is, so the person can fix it in one tap. Ranges are deliberately WIDE (they flag
 * only clear outliers, not unusual-but-possible portions) and are general food-class ranges
 * written for this app, not measurements of any person's meal.
 */

export interface PortionVerdict {
  level: 'high' | 'low'
  typical: [number, number] // grams
  message: string
}

// First match wins, so specific words go before general ones.
const CLASSES: Array<{ re: RegExp; label: string; typical: [number, number] }> = [
  { re: /\b(oil|butter|dressing|mayo|mayonnaise|margarine|ghee)\b/i, label: 'fat or dressing', typical: [2, 45] },
  { re: /\b(sauce|gravy|ketchup|mustard|jam|honey|syrup)\b/i, label: 'sauce', typical: [5, 120] },
  { re: /\b(cheese)\b/i, label: 'cheese', typical: [8, 120] },
  { re: /\b(egg|eggs|omelette|omelet)\b/i, label: 'eggs', typical: [40, 260] },
  { re: /\b(pizza)\b/i, label: 'pizza', typical: [70, 600] },
  { re: /\b(burger|cheeseburger)\b/i, label: 'burger', typical: [100, 450] },
  { re: /\b(soup|broth|stew|curry)\b/i, label: 'soup or stew', typical: [120, 650] },
  { re: /\b(yoghurt|yogurt)\b/i, label: 'yoghurt', typical: [60, 400] },
  { re: /\b(milk|juice|smoothie|cola|soda|latte|coffee|tea|water|beer|wine)\b/i, label: 'drink', typical: [100, 700] },
  { re: /\b(chips|fries|potato|potatoes|mash|mashed|kumara|sweet potato)\b/i, label: 'potato', typical: [60, 500] },
  { re: /\b(rice|pasta|noodle|noodles|spaghetti|couscous|quinoa|oats|porridge)\b/i, label: 'rice, pasta or grains', typical: [60, 500] },
  { re: /\b(bread|toast|bun|roll|wrap|tortilla|sandwich|bagel)\b/i, label: 'bread', typical: [20, 260] },
  { re: /\b(chicken|beef|steak|pork|lamb|mince|sausage|bacon|ham|turkey|meat|fish|salmon|tuna|prawn|prawns|shrimp)\b/i, label: 'meat or fish', typical: [40, 450] },
  { re: /\b(salad|lettuce|spinach|broccoli|carrot|carrots|peas|beans|vegetable|vegetables|veg|cabbage|cucumber|tomato|tomatoes)\b/i, label: 'vegetables', typical: [20, 450] },
  { re: /\b(apple|banana|orange|fruit|berries|strawberries|grapes|mango|kiwifruit|pear)\b/i, label: 'fruit', typical: [40, 400] },
  { re: /\b(cake|biscuit|cookie|muffin|donut|doughnut|chocolate|ice cream)\b/i, label: 'a sweet treat', typical: [15, 300] },
]

/** Typical range for a food name, or null when the name is not in a known class. */
export function typicalRange(name: string): { label: string; typical: [number, number] } | null {
  const hit = CLASSES.find((c) => c.re.test(name))
  return hit ? { label: hit.label, typical: hit.typical } : null
}

/**
 * Flags a clearly implausible single portion. `servingGrams` (a known serving size for the exact
 * food, if the caller has one) is used first: a portion over 3.5x or under 0.2x of it is flagged.
 * Otherwise the food-class range is used. Returns null when the portion is plausible, the weight is
 * not a usable number, or the food is unknown (no opinion is better than a wrong one).
 */
export function checkPortion(name: string, grams: number, servingGrams?: number): PortionVerdict | null {
  if (!Number.isFinite(grams) || grams <= 0) return null
  let lo: number, hi: number, what: string
  if (servingGrams && servingGrams > 0) {
    lo = servingGrams * 0.2
    hi = servingGrams * 3.5
    what = 'this food'
  } else {
    const r = typicalRange(name)
    if (!r) return null
    ;[lo, hi] = r.typical
    what = r.label
  }
  const typical: [number, number] = [Math.round(lo), Math.round(hi)]
  if (grams > hi) return { level: 'high', typical, message: `This portion looks large for ${what} (typically ${typical[0]} to ${typical[1]} g).` }
  if (grams < lo) return { level: 'low', typical, message: `This portion looks small for ${what} (typically ${typical[0]} to ${typical[1]} g).` }
  return null
}

/** The nearest typical weight to suggest for a flagged portion: the edge of the range it fell outside. */
export function suggestedGrams(v: PortionVerdict): number {
  return v.level === 'high' ? v.typical[1] : v.typical[0]
}

/**
 * A plain "likely range" for a photo-estimated meal. Weights guessed from a photo are commonly
 * off by a fifth or more either way, so this is calories x 0.8 to x 1.25, rounded to 10. It is
 * an assumption about photo estimates, not a measured accuracy figure, and the screen says so.
 */
export function kcalRange(totalKcal: number): { low: number; high: number } | null {
  if (!Number.isFinite(totalKcal) || totalKcal <= 0) return null
  const r10 = (n: number) => Math.round(n / 10) * 10
  return { low: r10(totalKcal * 0.8), high: r10(totalKcal * 1.25) }
}

/** A heads-up for a meal that is very large in total, whatever the individual items look like. */
export function bigMealNote(totalKcal: number): string | null {
  return Number.isFinite(totalKcal) && totalKcal > 2000 ? `This meal adds up to ${Math.round(totalKcal)} kcal, which is a lot for one sitting. Check the portions.` : null
}

/** A typical single-portion weight for a food class: the geometric middle of its range, or null for an unknown food. */
export function typicalGramsFor(name: string): number | null {
  const r = typicalRange(name)
  return r ? Math.round(Math.sqrt(r.typical[0] * r.typical[1])) : null
}
