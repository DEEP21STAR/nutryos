// Plausible single-portion ranges per food class. A COPY of src/lib/portionGuard.ts's table, kept in step by the
// parity test in metrics.test.ts (it fails if the two ever disagree). Used only to judge whether a returned weight is believable.
const CLASSES = [
  [/\b(oil|butter|dressing|mayo|mayonnaise|margarine|ghee)\b/i, [2, 45]],
  [/\b(sauce|gravy|ketchup|mustard|jam|honey|syrup)\b/i, [5, 120]],
  [/\b(cheese)\b/i, [8, 120]],
  [/\b(egg|eggs|omelette|omelet)\b/i, [40, 260]],
  [/\b(pizza)\b/i, [70, 600]],
  [/\b(burger|cheeseburger)\b/i, [100, 450]],
  [/\b(soup|broth|stew|curry)\b/i, [120, 650]],
  [/\b(yoghurt|yogurt)\b/i, [60, 400]],
  [/\b(milk|juice|smoothie|cola|soda|latte|coffee|tea|water|beer|wine)\b/i, [100, 700]],
  [/\b(chips|fries|potato|potatoes|mash|mashed|kumara|sweet potato)\b/i, [60, 500]],
  [/\b(rice|pasta|noodle|noodles|spaghetti|couscous|quinoa|oats|porridge)\b/i, [60, 500]],
  [/\b(bread|toast|bun|roll|wrap|tortilla|sandwich|bagel)\b/i, [20, 260]],
  [/\b(chicken|beef|steak|pork|lamb|mince|sausage|bacon|ham|turkey|meat|fish|salmon|tuna|prawn|prawns|shrimp)\b/i, [40, 450]],
  [/\b(salad|lettuce|spinach|broccoli|carrot|carrots|peas|beans|vegetable|vegetables|veg|cabbage|cucumber|tomato|tomatoes)\b/i, [20, 450]],
  [/\b(apple|banana|orange|fruit|berries|strawberries|grapes|mango|kiwifruit|pear)\b/i, [40, 400]],
  [/\b(cake|biscuit|cookie|muffin|donut|doughnut|chocolate|ice cream)\b/i, [15, 300]],
]
export function typicalRange(name) {
  const hit = CLASSES.find(([re]) => re.test(name))
  return hit ? hit[1] : null
}
/** true / false, or null when the food class is unknown (no opinion). */
export function plausible(name, grams) {
  const r = typicalRange(name)
  return r ? grams >= r[0] && grams <= r[1] : null
}
/** Typical single-portion grams for a class: the geometric middle of its range (used to turn a count x size answer into grams). */
export function typicalGrams(name) {
  const r = typicalRange(name)
  return r ? Math.sqrt(r[0] * r[1]) : null
}
