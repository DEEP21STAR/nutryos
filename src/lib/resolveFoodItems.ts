import { lookupFoodMacros, scaleToPortion, type OffMacros } from '@/lib/openFoodFacts'
import { matchCuratedFood, type CuratedFood } from '@/lib/curatedFoods'
import { matchChainFood, type ChainMatch } from '@/lib/chainFoods'
import { matchMyFood, type MyFood } from '@/lib/myFoods'
import { estimateMacrosViaCloud, getCloudAiOptIn, type AiEstimate } from '@/lib/cloudAi'
import type { FuzzyMatch } from '@/lib/fuzzyMatch'
import { loadFoodIndex, searchFoods, type FoodIndexMatch } from '@/lib/foodIndex'
import type { Per100g } from '@/lib/offMedian'
import { uid } from '@/lib/utils'
import type { FoodConfidence, FoodItem, FoodSource } from '@/lib/types'
import type { IdentifiedItem } from '@/lib/ollamaVision'

/**
 * NUTRYOS Phase 1 resolution chain ("never a silent 0"), shared by the photo, voice/text and menu
 * capture paths. Each step runs only when the previous one gave nothing usable:
 *   1. My Foods (the user's own saved foods, fuzzy match)
 *   2. Curated NZ/AU table (src/data/curatedFoods.json, sourced from AFCD/USDA/OFF at build time)
 *   2b. The COMPLETE AFCD (about 1,600 foods) and USDA SR Legacy (about 7,800), searched when the curated table has no match or only a partial one
 *   3. Open Food Facts search (normalised query, category rules, median of plausible products)
 *   4. AI estimate via the edge function: ONLY when the user opted in to cloud AI
 *   5. otherwise the item comes back as source 'unresolved' with 0s, which the confirm screen shows
 *      as "Needs numbers" and which blocks logging until the user deals with it (mealGuards.ts).
 * Every resolved item carries `source` + `confidence` (+ `sourceRef`) for the badge.
 */

export interface ResolveDeps {
  myFoods: (query: string) => FuzzyMatch<MyFood> | null
  curated: (query: string) => Promise<FuzzyMatch<CuratedFood> | null>
  /** The complete AFCD + USDA databases. Only a full-coverage match (every word explained) is used. */
  index?: (query: string) => Promise<FoodIndexMatch | null>
  /** Branded chain foods computed from the chain's own published nutrition data (Subway NZ). */
  chain?: (query: string) => ChainMatch | null
  off: (query: string) => Promise<OffMacros | null>
  aiEstimate: (items: Array<{ name: string; grams: number }>) => Promise<Array<AiEstimate | null>>
  cloudAiOptIn: () => boolean
}

export const defaultResolveDeps: ResolveDeps = {
  myFoods: (q) => matchMyFood(q),
  curated: matchCuratedFood,
  index: async (q) => { const m = searchFoods(await loadFoodIndex(), q, 1)[0]; return m && m.coverage === 1 ? m : null },
  chain: matchChainFood,
  off: (q) => lookupFoodMacros(q),
  aiEstimate: estimateMacrosViaCloud,
  cloudAiOptIn: getCloudAiOptIn,
}

function per100gToOff(p: Per100g, name: string, code = ''): OffMacros {
  return {
    code,
    productName: name,
    caloriesPer100g: p.kcal,
    proteinPer100gG: p.proteinG,
    fatPer100gG: p.fatG,
    carbsPer100gG: p.carbsG,
    fiberPer100gG: p.fiberG,
    sugarPer100gG: p.sugarG,
  }
}

function buildItem(
  name: string,
  grams: number,
  macros: OffMacros,
  meta: { source: FoodSource; confidence: FoodConfidence; sourceRef: string; offCode?: string },
): FoodItem {
  const scaled = scaleToPortion(macros, grams)
  // A source that genuinely says ~0 kcal (water, diet cola) is a confirmed 0, not a missing value.
  const zeroConfirmed = macros.caloriesPer100g <= 0.5 ? true : undefined
  return {
    id: uid(),
    name,
    estimatedGrams: grams,
    ...scaled,
    // Rounding a real non-zero value down to 0 kcal would look like a miss; keep at least 1.
    calories: macros.caloriesPer100g > 0.5 && scaled.calories < 1 ? 1 : scaled.calories,
    ...(meta.offCode ? { offCode: meta.offCode } : {}),
    source: meta.source,
    confidence: meta.confidence,
    sourceRef: meta.sourceRef,
    ...(zeroConfirmed ? { zeroConfirmed } : {}),
  }
}

function unresolvedItem(name: string, grams: number): FoodItem {
  return { id: uid(), name, estimatedGrams: grams, calories: 0, proteinG: 0, fatG: 0, carbsG: 0, source: 'unresolved' }
}

const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
/** A food found in the complete databases. Named as the person said it, with the database entry shown so a wrong match is easy to spot. */
function fromIndex(m: FoodIndexMatch, said: string, grams: number): FoodItem {
  return buildItem(titleCase(said), grams, per100gToOff(m.per100g, m.name), {
    source: 'curated',
    confidence: 'medium',
    sourceRef: `${m.db} ${m.id} · matched "${m.name}" to what you said: check it is right`,
  })
}

const validGrams = (g: number) => Number.isFinite(g) && g > 0

/** Steps 1-3 for one item; null when none of them produced usable numbers. */
export async function resolveLocally(item: IdentifiedItem, deps: ResolveDeps): Promise<FoodItem | null> {
  const query = item.name.trim()
  if (!query) return null

  // 1. My Foods
  try {
    const mine = deps.myFoods(query)
    if (mine && mine.item.per100g.kcal >= 0) {
      const grams = validGrams(item.estimatedGrams) ? item.estimatedGrams : (mine.item.usualGrams ?? 100)
      return buildItem(mine.item.name, grams, per100gToOff(mine.item.per100g, mine.item.name), {
        source: 'my-foods',
        confidence: mine.queryCoverage === 1 ? 'high' : 'medium',
        sourceRef: 'Saved in My Foods',
      })
    }
  } catch {
    /* My Foods unavailable: carry on down the chain */
  }

  // 1b. Branded chain food (Subway NZ), computed from the chain's own published table. The user's own
  // stated grams win; otherwise the full computed serving is used.
  try {
    const chain = deps.chain?.(query)
    if (chain) {
      const grams = validGrams(item.estimatedGrams) ? item.estimatedGrams : chain.grams
      return buildItem(chain.name, grams, per100gToOff(chain.per100g, chain.name), {
        source: 'curated',
        confidence: chain.confidence,
        sourceRef: chain.sourceRef,
      })
    }
  } catch {
    /* chain table failed: carry on */
  }

  // 2. Curated NZ/AU table
  try {
    const cur = await deps.curated(query)
    if (cur) {
      const food = cur.item
      const grams = validGrams(item.estimatedGrams) ? item.estimatedGrams : food.serving.grams
      // A partial match (some of the words said were not explained by the food found) is kept, since it is
      // often a fair stand-in, but the row says so in plain words instead of silently showing just the food name.
      const partial = cur.queryCoverage < 1 || !!item.said
      const exact = cur.queryCoverage === 1 && cur.score >= 0.9 && !partial
      const said = (item.said ?? query).trim()
      const built = buildItem(food.name, grams, per100gToOff(food.per100g, food.name), {
        source: 'curated',
        confidence: exact ? food.confidence : 'medium',
        sourceRef:
          `${food.source.db} ${food.source.id}` +
          (partial ? ` · you said "${said}", closest food found is "${food.name}": check it is right` : ''),
      })
      if (!partial) return built
      // The quick table only half-matched. A decent half-match (most words explained) is kept: those foods are hand-picked, with real
      // serving sizes. Only when the match is weak (under 60% of the words), or the parser noticed that more was said than it matched,
      // look in the complete databases for a food that explains every word.
      const weak = !!item.said || cur.queryCoverage < 0.6
      if (!weak) return { ...built, said }
      try {
        const full = await deps.index?.((item.said ?? query).trim())
        if (full) return fromIndex(full, (item.said ?? query).trim(), validGrams(item.estimatedGrams) ? item.estimatedGrams : food.serving.grams)
      } catch { /* databases unavailable: keep the stand-in below */ }
      return { ...built, said }
    }
  } catch {
    /* table failed to load: carry on */
  }

  // 2b. Nothing in the quick tables: the complete databases (AFCD, USDA SR Legacy).
  try {
    const full = await deps.index?.(query)
    if (full) return fromIndex(full, query, validGrams(item.estimatedGrams) ? item.estimatedGrams : 100)
  } catch { /* databases unavailable: carry on */ }

  // 3. Open Food Facts
  try {
    const off = await deps.off(query)
    if (off && off.caloriesPer100g > 0) {
      const grams = validGrams(item.estimatedGrams) ? item.estimatedGrams : 100
      const n = off.validCount ?? 1
      return buildItem(off.productName || query, grams, off, {
        source: 'off',
        confidence: n >= 5 ? 'medium' : 'low',
        sourceRef: `Open Food Facts, median of ${n} product${n === 1 ? '' : 's'}`,
        offCode: off.code || undefined,
      })
    }
  } catch {
    /* network failure: carry on */
  }
  return null
}

/** Turns an AI estimate into a FoodItem (badge "AI estimate"). */
export function itemFromAiEstimate(name: string, grams: number, est: AiEstimate): FoodItem {
  return {
    id: uid(),
    name,
    estimatedGrams: grams,
    calories: est.calories,
    proteinG: est.proteinG,
    fatG: est.fatG,
    carbsG: est.carbsG,
    source: 'ai-estimate',
    confidence: est.confidence,
    sourceRef: 'AI estimate (cloud, opt-in)',
  }
}

export async function resolveIdentifiedItems(items: IdentifiedItem[], deps: ResolveDeps = defaultResolveDeps): Promise<FoodItem[]> {
  const local = await Promise.all(items.map((it) => resolveLocally(it, deps)))
  const results: FoodItem[] = local.map((r, i) =>
    r ?? unresolvedItem(items[i].name, validGrams(items[i].estimatedGrams) ? items[i].estimatedGrams : 100),
  )

  // 4. AI estimate, opted-in users only, one batched request for everything still unresolved.
  const pending = results.map((r, i) => (r.source === 'unresolved' && r.name.trim() ? i : -1)).filter((i) => i >= 0)
  if (pending.length > 0 && deps.cloudAiOptIn()) {
    try {
      const estimates = await deps.aiEstimate(pending.map((i) => ({ name: results[i].name, grams: results[i].estimatedGrams })))
      pending.forEach((idx, k) => {
        const est = estimates[k]
        if (est) results[idx] = itemFromAiEstimate(results[idx].name, results[idx].estimatedGrams, est)
      })
    } catch {
      /* AI unreachable: items stay 'unresolved' -> "Needs numbers" */
    }
  }
  // 5. Whatever is still unresolved goes to the confirm screen as "Needs numbers".
  return results
}
