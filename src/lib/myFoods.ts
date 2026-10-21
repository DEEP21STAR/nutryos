import { bestFuzzyMatch, type FuzzyMatch } from '@/lib/fuzzyMatch'
import { normalizeName, normalizeTokens, tokenSimilarity } from '@/lib/fuzzyMatch'
import type { Per100g } from '@/lib/offMedian'
import type { FoodItem } from '@/lib/types'
import { uid } from '@/lib/utils'

/**
 * My Foods: the user's own saved foods, checked FIRST in the resolution chain (step 1), so a food
 * the user has corrected once resolves to their numbers forever after.
 *
 * Phase 1 ships the interface plus a small localStorage store. Phase 5 (auto-save on log, ranking
 * by frequency/time of day, 1-tap re-log) builds on the same `MyFoodsStore` contract.
 */
export interface MyFood {
  id: string
  name: string
  /** Extra names it should answer to ("my whey", "protein"). The name itself always counts. */
  aliases?: string[]
  per100g: Per100g
  /** Barcode (normalised GTIN) this food came from, so a re-scan resolves instantly from My Foods. */
  barcode?: string
  /** The portion the user usually has, used when the parser gives no grams. */
  usualGrams?: number
  updatedAt: string
  /** Phase 5: how often it has been logged, when last, and at which hours of the day (24 buckets). */
  useCount?: number
  lastUsedAt?: string
  hourCounts?: number[]
  /** Phase 5 illustration: a small image URL and the credit line owed for it (empty for CC0). */
  imageUrl?: string
  imageCredit?: string
  /** Phase 5: set once an image lookup finished (hit or miss), so a miss is not retried every render. */
  imageChecked?: boolean
}

export interface MyFoodsStore {
  all(): MyFood[]
  save(food: MyFood): void
}

const STORAGE_KEY = 'nutryos.myFoods.v1'

export const localMyFoodsStore: MyFoodsStore = {
  all() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      const parsed = raw ? (JSON.parse(raw) as MyFood[]) : []
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return [] // storage blocked/unavailable: My Foods is simply empty
    }
  },
  save(food) {
    try {
      const rest = this.all().filter((f) => f.id !== food.id)
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...rest, food]))
    } catch {
      /* storage full or blocked: saving is best-effort */
    }
  },
}

export function matchMyFood(query: string, store: MyFoodsStore = localMyFoodsStore): FuzzyMatch<MyFood & { aliases: string[] }> | null {
  const foods = store.all().map((f) => ({ ...f, aliases: [f.name, ...(f.aliases ?? [])] }))
  const exact = bestFuzzyMatch(query, foods)
  if (exact) return exact
  // "my whey": a possessive shortcut. Every word the user said must appear in the saved name, and
  // the most-used saved food wins a tie.
  if (!/\bmy\b/i.test(query)) return null
  const q = normalizeTokens(query)
  if (q.length === 0) return null
  const hits = foods
    .filter((f) => {
      const nameTokens = normalizeTokens(f.name)
      return q.every((t) => nameTokens.some((nt) => tokenSimilarity(t, nt) >= 0.7))
    })
    .sort((a, b) => (b.useCount ?? 0) - (a.useCount ?? 0))
  return hits[0] ? { item: hits[0], alias: hits[0].name, score: 0.9, queryCoverage: 1 } : null
}

const MY_FOOD_ID_PREFIX = 'auto-'

/** Per-100 g numbers for a logged item, or null when it cannot honestly be saved (no weight, a 0 that was never confirmed). */
function per100gFromItem(it: FoodItem): Per100g | null {
  if (!(it.estimatedGrams > 0) || it.source === 'unresolved') return null
  if (!(it.calories > 0) && !it.zeroConfirmed) return null
  const f = 100 / it.estimatedGrams
  const r1 = (n: number) => Math.round(n * f * 10) / 10
  return {
    kcal: Math.round(it.calories * f),
    proteinG: r1(it.proteinG),
    fatG: r1(it.fatG),
    carbsG: r1(it.carbsG),
    ...(it.fiberG !== undefined ? { fiberG: r1(it.fiberG) } : {}),
    ...(it.sugarG !== undefined ? { sugarG: r1(it.sugarG) } : {}),
  }
}

/**
 * Auto-save on log: every logged item becomes (or updates) a My Foods entry. Existing entries keep
 * their numbers (the user's corrections win) and only gain usage stats and the latest portion.
 */
export function recordLoggedItems(items: FoodItem[], now: Date = new Date(), store: MyFoodsStore = localMyFoodsStore): void {
  for (const it of items) {
    if (it.role === 'added-fat') continue
    const key = normalizeName(it.name)
    if (!key) continue
    const existing = store.all().find((f) => normalizeName(f.name) === key || (it.offCode && f.barcode === it.offCode))
    const hours = existing?.hourCounts?.length === 24 ? [...existing.hourCounts] : new Array<number>(24).fill(0)
    hours[now.getHours()] += 1
    if (existing) {
      store.save({
        ...existing,
        usualGrams: it.estimatedGrams > 0 ? Math.round(it.estimatedGrams) : existing.usualGrams,
        useCount: (existing.useCount ?? 0) + 1,
        lastUsedAt: now.toISOString(),
        hourCounts: hours,
        updatedAt: now.toISOString(),
      })
      continue
    }
    const per100g = per100gFromItem(it)
    if (!per100g) continue
    store.save({
      id: `${MY_FOOD_ID_PREFIX}${key.replace(/\s+/g, '-')}`,
      name: it.name.trim(),
      per100g,
      ...(it.offCode ? { barcode: it.offCode } : {}),
      usualGrams: Math.round(it.estimatedGrams),
      useCount: 1,
      lastUsedAt: now.toISOString(),
      hourCounts: hours.map((_, h) => (h === now.getHours() ? 1 : 0)),
      updatedAt: now.toISOString(),
    })
  }
}

/** Frequency x recency x time-of-day score; used to order the 1-tap chips. */
export function myFoodScore(f: MyFood, now: Date): number {
  const uses = f.useCount ?? 0
  if (uses === 0) return 0
  const hours = f.hourCounts?.length === 24 ? f.hourCounts : null
  const h = now.getHours()
  const near = hours ? [-1, 0, 1].reduce((sum, d) => sum + hours[(h + d + 24) % 24], 0) / uses : 0
  const days = f.lastUsedAt ? Math.max(0, (now.getTime() - Date.parse(f.lastUsedAt)) / 86_400_000) : 30
  const recency = 1 / (1 + days / 7)
  return Math.log2(1 + uses) * (0.5 + recency) * (1 + 1.5 * near)
}

export function rankedMyFoods(now: Date = new Date(), store: MyFoodsStore = localMyFoodsStore, limit = 8): MyFood[] {
  return store
    .all()
    .filter((f) => (f.useCount ?? 0) > 0)
    .sort((a, b) => myFoodScore(b, now) - myFoodScore(a, now))
    .slice(0, limit)
}

/** A loggable item at the food's usual portion. */
export function myFoodToItem(f: MyFood): FoodItem {
  const grams = f.usualGrams && f.usualGrams > 0 ? f.usualGrams : 100
  const k = grams / 100
  const r1 = (n: number) => Math.round(n * k * 10) / 10
  return {
    id: uid(),
    name: f.name,
    estimatedGrams: grams,
    calories: Math.round(f.per100g.kcal * k),
    proteinG: r1(f.per100g.proteinG),
    fatG: r1(f.per100g.fatG),
    carbsG: r1(f.per100g.carbsG),
    ...(f.per100g.fiberG !== undefined ? { fiberG: r1(f.per100g.fiberG) } : {}),
    ...(f.per100g.sugarG !== undefined ? { sugarG: r1(f.per100g.sugarG) } : {}),
    source: 'my-foods',
    confidence: 'high',
    sourceRef: 'Saved in My Foods',
    ...(f.per100g.kcal <= 0.5 ? { zeroConfirmed: true } : {}),
  }
}

/** My Foods entry saved from a barcode scan (label photo or typed numbers), or null. */
export function findMyFoodByBarcode(code: string, store: MyFoodsStore = localMyFoodsStore): MyFood | null {
  return store.all().find((f) => f.barcode === code) ?? null
}

/** Saved illustration URL for a food name, if My Foods has one. */
export function myFoodImageFor(name: string, store: MyFoodsStore = localMyFoodsStore): string | undefined {
  const key = normalizeName(name)
  return key ? store.all().find((f) => normalizeName(f.name) === key)?.imageUrl : undefined
}
