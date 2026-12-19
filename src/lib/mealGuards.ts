import type { FoodItem, FoodSource } from '@/lib/types'
import { SUBWAY_NZ_SOURCE } from '@/data/subwayNz'
import { DOMINOS_NZ_SOURCE } from '@/data/dominosNz'

/**
 * "Never a silent 0" rules for the confirm screen (NUTRYOS Phase 1).
 *
 * An item NEEDS NUMBERS when it has a name, no calories, and nobody has confirmed that 0 is the
 * real value. A meal containing such an item can't be logged until the user either types numbers
 * in, lets an AI estimate run (opt-in only), or explicitly taps "Log with 0 for this item".
 */
export function itemNeedsNumbers(item: FoodItem): boolean {
  return item.name.trim().length > 0 && !(item.calories > 0) && !item.zeroConfirmed
}

export function itemsNeedingNumbers(items: readonly FoodItem[]): FoodItem[] {
  return items.filter(itemNeedsNumbers)
}

/** The "Log this meal" button is enabled only when there is at least one named item and none of
 * the named items still needs numbers. */
export function canLogMeal(items: readonly FoodItem[]): boolean {
  const named = items.filter((it) => it.name.trim().length > 0)
  return named.length > 0 && named.every((it) => !itemNeedsNumbers(it))
}

/** Badge text per source. 'unresolved' items show "Needs numbers" instead (see ConfirmLog). */
export const SOURCE_LABELS: Record<FoodSource, string> = {
  'my-foods': 'My Foods',
  curated: 'NZ/AU food table',
  off: 'Open Food Facts',
  'ai-estimate': 'AI estimate',
  barcode: 'Barcode',
  user: 'You entered',
  unresolved: 'Needs numbers',
}

/** True for an item computed from a chain's own published nutrition table (chainFoods.ts). Its grams and
 * numbers are the chain's printed values, not a guess, so it gets its own badge and no photo-guess range. */
export function isChainPublished(item: FoodItem): boolean {
  return !!item.sourceRef && (item.sourceRef.startsWith(SUBWAY_NZ_SOURCE.db) || item.sourceRef.startsWith(DOMINOS_NZ_SOURCE.db))
}

/** The label shown on an item's badge. */
export function badgeLabel(item: FoodItem): string {
  if (itemNeedsNumbers(item)) return 'Needs numbers'
  if (isChainPublished(item)) return item.sourceRef?.startsWith(DOMINOS_NZ_SOURCE.db) ? "Domino's NZ official" : 'Subway NZ official'
  if (!item.source) return item.offCode ? 'Open Food Facts' : 'Saved meal'
  return SOURCE_LABELS[item.source]
}
