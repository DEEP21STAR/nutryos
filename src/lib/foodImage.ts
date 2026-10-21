import {
  Apple, Beef, Cake, Carrot, Cherry, Coffee, Cookie, Egg, Fish, GlassWater, Milk, Pizza, Salad, Sandwich, Soup, Utensils, Wheat,
  type LucideIcon,
} from 'lucide-react'
import { normalizeTokens } from '@/lib/fuzzyMatch'
import { localMyFoodsStore, type MyFood, type MyFoodsStore } from '@/lib/myFoods'

/**
 * Phase 5 illustration chain: Open Food Facts product image (CC BY-SA, credit shown) -> Wikimedia
 * Commons file whose licence is CC0 / public domain (no credit owed) -> a category icon that is
 * bundled and always works. No Google Images. Only the food name (or barcode) leaves the device.
 */

export interface FoodImage {
  url: string
  /** Credit line to display; empty when none is owed (CC0). */
  credit: string
}

const OFF_CREDIT = 'Photo: Open Food Facts contributors, CC BY-SA'

const ICON_RULES: Array<[RegExp, LucideIcon]> = [
  [/\b(egg|omelette|omelet)\b/, Egg],
  [/\b(milk|yoghurt|yogurt|cheese|cream|whey|protein)\b/, Milk],
  [/\b(coffee|latte|flat white|cappuccino|tea|espresso)\b/, Coffee],
  [/\b(water|juice|cola|soda|l&p|drink|smoothie|beer|wine)\b/, GlassWater],
  [/\b(fish|salmon|tuna|sushi|prawn|shrimp|snapper|hoki)\b/, Fish],
  [/\b(chicken|beef|lamb|pork|steak|mince|bacon|sausage|ham|turkey|meat)\b/, Beef],
  [/\b(apple|banana|feijoa|orange|pear|kiwifruit|kiwi|mandarin|peach|plum|fruit)\b/, Apple],
  [/\b(berry|berries|cherry|grape|strawberry|blueberry)\b/, Cherry],
  [/\b(carrot|kumara|potato|pumpkin|broccoli|veg|vegetable|spinach|corn|pea|peas)\b/, Carrot],
  [/\b(salad|lettuce|coleslaw)\b/, Salad],
  [/\b(soup|stew|curry|broth)\b/, Soup],
  [/\b(pizza)\b/, Pizza],
  [/\b(sandwich|burger|toast|wrap|sub|pie)\b/, Sandwich],
  [/\b(bread|rice|pasta|noodle|oat|oats|cereal|weet bix|weetbix|flour|wheat)\b/, Wheat],
  [/\b(cake|muffin|brownie|donut|doughnut|dessert|ice cream|chocolate)\b/, Cake],
  [/\b(biscuit|cookie|cracker|bar|chip|chips|crisps|snack)\b/, Cookie],
]

/** Always returns an icon (never null), so a food never shows a broken or empty picture. */
export function categoryIconFor(name: string): LucideIcon {
  const text = normalizeTokens(name).join(' ') + ' ' + name.toLowerCase()
  for (const [re, icon] of ICON_RULES) if (re.test(text)) return icon
  return Utensils
}

async function offImage(code: string, fetchImpl: typeof fetch): Promise<FoodImage | null> {
  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?app_name=NUTRYOS&fields=image_front_small_url`
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(6000) })
  if (!res.ok) return null
  const json = (await res.json()) as { product?: { image_front_small_url?: string } }
  const img = json.product?.image_front_small_url
  return img && img.startsWith('https://') ? { url: img, credit: OFF_CREDIT } : null
}

interface CommonsResponse {
  query?: { pages?: Record<string, { imageinfo?: Array<{ thumburl?: string; extmetadata?: { LicenseShortName?: { value?: string } } }> }> }
}

async function commonsCc0Image(name: string, fetchImpl: typeof fetch): Promise<FoodImage | null> {
  const params = new URLSearchParams({
    action: 'query', format: 'json', origin: '*', generator: 'search', gsrnamespace: '6', gsrlimit: '12',
    gsrsearch: `${name} filetype:bitmap`, prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '96',
  })
  const res = await fetchImpl(`https://commons.wikimedia.org/w/api.php?${params}`, { signal: AbortSignal.timeout(6000) })
  if (!res.ok) return null
  const json = (await res.json()) as CommonsResponse
  for (const page of Object.values(json.query?.pages ?? {})) {
    const info = page.imageinfo?.[0]
    const licence = info?.extmetadata?.LicenseShortName?.value ?? ''
    if (info?.thumburl && /^(CC0|public domain)/i.test(licence)) return { url: info.thumburl, credit: '' }
  }
  return null
}

/** OFF image (when we have a barcode) -> Commons CC0 -> null (the caller shows the category icon). */
export async function lookupFoodImage(name: string, offCode?: string, fetchImpl: typeof fetch = fetch): Promise<FoodImage | null> {
  if (offCode) {
    try {
      const hit = await offImage(offCode, fetchImpl)
      if (hit) return hit
    } catch { /* offline or blocked: fall through */ }
  }
  try {
    return await commonsCc0Image(name, fetchImpl)
  } catch {
    return null
  }
}

/** Fills in a My Foods entry's image once; a miss is remembered so it is not retried on every render. */
export async function ensureMyFoodImage(food: MyFood, store: MyFoodsStore = localMyFoodsStore, fetchImpl: typeof fetch = fetch): Promise<MyFood> {
  if (food.imageUrl || food.imageChecked) return food
  const img = await lookupFoodImage(food.name, food.barcode, fetchImpl)
  const next: MyFood = { ...food, imageChecked: true, ...(img ? { imageUrl: img.url, imageCredit: img.credit } : {}) }
  store.save(next)
  return next
}
