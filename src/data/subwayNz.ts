/**
 * Subway New Zealand nutrition data, transcribed BY SCRIPT (no hand edits) from Subway's own
 * "NEW ZEALAND NUTRITION INFORMATION, October 2025" PDF:
 *   https://www.subway.com/en-nz/media/new_zealand/documents/nutritionals/nz-nutritional-summary.pdf
 * Fetched and extracted 2026-12-19 (pdftotext -layout, then a column-validated parser: every row
 * has exactly 10 numeric columns). Values are "AVG QTY Per Serve" for a 6-inch sub as Subway
 * prints them; the PDF itself says "Double values for approximate Subway Footlong sub nutrition
 * values", which chainFoods.ts applies. Nothing here is estimated or rounded by us.
 * Re-check against the current PDF if Subway reissues it (the file is dated October 2025).
 */

export interface SubwayRow {
  grams: number
  kJ: number
  kcal: number
  proteinG: number
  fatG: number
  satFatG: number
  carbsG: number
  sugarsG: number
  fibreG: number
  sodiumMg: number
}

export const SUBWAY_NZ_SOURCE = {
  db: 'Subway NZ nutrition guide',
  id: 'October 2025',
  name: 'NEW ZEALAND NUTRITION INFORMATION, October 2025',
  url: 'https://www.subway.com/en-nz/media/new_zealand/documents/nutritionals/nz-nutritional-summary.pdf',
} as const

export interface SubwaySub extends SubwayRow {
  name: string
  /** Bread the printed numbers include (from the PDF's own ingredient line). */
  bread: string
  /** Name of the filling row in SUBWAY_NZ_MEATS, when Subway lists one (used for "double meat"). */
  meat?: string
  ingredients: string
}

/** 6-inch subs, as printed (bread included). */
export const SUBWAY_NZ_SUBS: SubwaySub[] = [
  { name: "BBQ Southern Style Chicken", bread: "Italian herbs & cheese bread", meat: "Southern Style Chicken Bites", ingredients: "(old English-style processed cheese, spinach, tomato, onion, pickle, smoky bbq sauce, toasted on Italian herbs & cheese bread)", ...{ grams: 229, kJ: 1910, kcal: 456, proteinG: 20.8, fatG: 15.3, satFatG: 6.4, carbsG: 56.4, sugarsG: 12.3, fibreG: 4.3, sodiumMg: 1320 } },
  { name: "Chicken & Bacon Ranch", bread: "white bread", ingredients: "(chicken strips, bacon, processed cheddar cheese, lettuce, tomato, carrot, onion, ranch dressing, toasted on white bread)", ...{ grams: 242, kJ: 1770, kcal: 422, proteinG: 26.2, fatG: 17.7, satFatG: 5.3, carbsG: 39.7, sugarsG: 5.9, fibreG: 3.7, sodiumMg: 878 } },
  { name: "Chicken Classic", bread: "Italian herbs & cheese bread", meat: "Chicken Classic", ingredients: "(old English-style processed cheese, lettuce tomato, cucumber, onion, garlic aioli, toasted on Italian herbs & cheese bread)", ...{ grams: 248, kJ: 2010, kcal: 481, proteinG: 22.2, fatG: 22.1, satFatG: 6.2, carbsG: 45.6, sugarsG: 6.7, fibreG: 3.8, sodiumMg: 1240 } },
  { name: "Chicken Strips", bread: "wheat bread", meat: "Chicken Strips", ingredients: "(processed cheddar cheese, lettuce, tomato, cucumber, carrot, mayonnaise on wheat bread)", ...{ grams: 236, kJ: 1410, kcal: 336, proteinG: 25, fatG: 8.1, satFatG: 3.1, carbsG: 40.6, sugarsG: 6.8, fibreG: 4.5, sodiumMg: 764 } },
  { name: "Chipotle Steak Melt", bread: "Italian herbs & cheese bread", meat: "Steak, Diced", ingredients: "(old English-style processed cheese, spinach, capsicum, onion, pickle, chipotle sauce, toasted on Italian herbs & cheese bread)", ...{ grams: 205, kJ: 2020, kcal: 483, proteinG: 26.9, fatG: 22.6, satFatG: 6.9, carbsG: 41.1, sugarsG: 5.3, fibreG: 2.9, sodiumMg: 1270 } },
  { name: "Honey Mustard Leg Ham", bread: "malted rye bread", meat: "Leg Ham", ingredients: "(processed cheddar cheese, lettuce, tomato, cucumber, carrot, honey mustard on malted rye bread)", ...{ grams: 228, kJ: 1530, kcal: 366, proteinG: 20.8, fatG: 9.2, satFatG: 3.1, carbsG: 47.6, sugarsG: 9.7, fibreG: 5.6, sodiumMg: 1040 } },
  { name: "Italian B.M.T.®", bread: "Italian herbs & cheese bread", meat: "Italian B.M.T. ® Meats (salami, pepperoni, leg ham)", ingredients: "(salami, pepperoni, leg ham, mozzarella cheese, lettuce, tomato, onion, capsicum, olive, mayonnaise on Italian herbs & cheese bread)", ...{ grams: 236, kJ: 1980, kcal: 474, proteinG: 25.7, fatG: 21.2, satFatG: 9, carbsG: 43.3, sugarsG: 7, fibreG: 3.2, sodiumMg: 1380 } },
  { name: "Italian Meatball", bread: "Italian herbs & cheese bread", meat: "Meatball (beef) with Marinara Sauce", ingredients: "(beef meatball in marinara sauce, mozzarella cheese, spinach, tomato, onion, olive, garlic aioli, toasted on Italian herbs & cheese bread)", ...{ grams: 291, kJ: 2140, kcal: 513, proteinG: 24.5, fatG: 21.3, satFatG: 7.4, carbsG: 51.2, sugarsG: 10.6, fibreG: 5.1, sodiumMg: 1220 } },
  { name: "Pizza Melt", bread: "Italian herbs & cheese bread", meat: "Pizza Melt Meats (salami, pepperoni)", ingredients: "(salami, pepperoni, mozzarella cheese, olive, tomato, capsicum, onion, marinara sauce, toasted on Italian herbs & cheese bread)", ...{ grams: 201, kJ: 1860, kcal: 445, proteinG: 22.2, fatG: 20, satFatG: 8.7, carbsG: 42.1, sugarsG: 6.2, fibreG: 3.4, sodiumMg: 1150 } },
  { name: "Pork Riblet", bread: "white bread", meat: "Pork Riblet", ingredients: "(processed cheddar cheese, lettuce, tomato, onion, carrot, smoky bbq sauce on white bread)", ...{ grams: 246, kJ: 2000, kcal: 478, proteinG: 21.4, fatG: 22.2, satFatG: 8.8, carbsG: 45.8, sugarsG: 10.8, fibreG: 4.8, sodiumMg: 1010 } },
  { name: "Roast Beef", bread: "roasted garlic bread", meat: "Roast Beef", ingredients: "(processed cheddar cheese, lettuce, spinach, tomato, onion, mayonnaise on roasted garlic bread)", ...{ grams: 222, kJ: 1490, kcal: 356, proteinG: 19.3, fatG: 8.2, satFatG: 3.2, carbsG: 48.3, sugarsG: 9.4, fibreG: 3, sodiumMg: 1350 } },
  { name: "Smashed Falafel", bread: "wheat bread", meat: "Smashed Falafel", ingredients: "(processed cheddar cheese, lettuce, spinach, tomato, onion, carrot, garlic aioli on wheat bread)", ...{ grams: 253, kJ: 2010, kcal: 481, proteinG: 17.6, fatG: 17.6, satFatG: 3.8, carbsG: 57.9, sugarsG: 9.9, fibreG: 7.7, sodiumMg: 1280 } },
  { name: "Sweet Onion Chicken Teriyaki", bread: "white bread", meat: "Chicken Teriyaki", ingredients: "(chicken strips in teriyaki glaze, mozzarella cheese, spinach, tomato, cucumber, onion, capsicum, sweet onion sauce, toasted on white bread)", ...{ grams: 257, kJ: 1600, kcal: 382, proteinG: 26.6, fatG: 7.1, satFatG: 3, carbsG: 53, sugarsG: 15.8, fibreG: 3.6, sodiumMg: 847 } },
  { name: "Three Pepper Chicken", bread: "Italian herbs & cheese bread", meat: "Three Pepper Chicken", ingredients: "(old English-style processed cheese, lettuce, tomato, onion, carrot, garlic aioli, toasted on Italian herbs & cheese bread)", ...{ grams: 269, kJ: 2250, kcal: 537, proteinG: 25.5, fatG: 23.2, satFatG: 5.7, carbsG: 54.5, sugarsG: 7.1, fibreG: 3.9, sodiumMg: 1470 } },
  { name: "Tuna Mayo", bread: "wheat bread", meat: "Tuna & Mayo (with Mayonnaise)", ingredients: "(tuna in mayonnaise, processed cheddar cheese, lettuce, tomato, onion, pickle on wheat bread)", ...{ grams: 217, kJ: 1350, kcal: 322, proteinG: 20.6, fatG: 7.5, satFatG: 2.8, carbsG: 41.2, sugarsG: 6.9, fibreG: 3.6, sodiumMg: 796 } },
  { name: "Veggie Delite® with Avo", bread: "malted rye bread", ingredients: "(processed cheddar cheese, lettuce, spinach, tomato, cucumber, onion, carrot on malted rye bread)", ...{ grams: 216, kJ: 1500, kcal: 359, proteinG: 15, fatG: 13, satFatG: 3.3, carbsG: 44.8, sugarsG: 5, fibreG: 8.1, sodiumMg: 514 } },
  { name: "Veggie Patty", bread: "wheat bread", meat: "Veggie Patty", ingredients: "(mozzarella cheese, lettuce, spinach, tomato, cucumber, onion, carrot, garlic aioli, sweet chilli, toasted on wheat bread)", ...{ grams: 306, kJ: 2370, kcal: 567, proteinG: 20, fatG: 22.6, satFatG: 5.5, carbsG: 66.6, sugarsG: 16.7, fibreG: 9.6, sodiumMg: 1030 } },
]

/** 6-inch breads (the sub rows above include their default bread). */
export const SUBWAY_NZ_BREADS: Array<{ name: string } & SubwayRow> = [
  { name: "Wheat Bread", ...{ grams: 69, kJ: 814, kcal: 195, proteinG: 7.5, fatG: 2.1, satFatG: 0.3, carbsG: 35, sugarsG: 2.6, fibreG: 2.7, sodiumMg: 271 } },
  { name: "White Bread", ...{ grams: 67, kJ: 817, kcal: 195, proteinG: 7.4, fatG: 2.1, satFatG: 0.3, carbsG: 35.2, sugarsG: 2.7, fibreG: 1.8, sodiumMg: 239 } },
  { name: "Malted Rye Bread", ...{ grams: 79, kJ: 1020, kcal: 244, proteinG: 10.6, fatG: 4.5, satFatG: 0.7, carbsG: 37.8, sugarsG: 2.6, fibreG: 4.7, sodiumMg: 364 } },
  { name: "Italian Herbs & Cheese Bread", ...{ grams: 78.4, kJ: 977, kcal: 234, proteinG: 9.4, fatG: 4.5, satFatG: 1.9, carbsG: 37.3, sugarsG: 3, fibreG: 2.2, sodiumMg: 444 } },
  { name: "Roasted Garlic Bread", ...{ grams: 77.6, kJ: 954, kcal: 228, proteinG: 7.9, fatG: 2.3, satFatG: 0.4, carbsG: 42.2, sugarsG: 5.1, fibreG: 2.1, sodiumMg: 867 } },
  { name: "Mini Wheat Bread", ...{ grams: 46, kJ: 542, kcal: 130, proteinG: 5, fatG: 1.4, satFatG: 0.2, carbsG: 23.3, sugarsG: 1.7, fibreG: 1.8, sodiumMg: 181 } },
  { name: "Mini White Bread", ...{ grams: 44.7, kJ: 545, kcal: 130, proteinG: 5, fatG: 1.4, satFatG: 0.2, carbsG: 23.5, sugarsG: 1.8, fibreG: 1.2, sodiumMg: 159 } },
  { name: "Wrap, Flour", ...{ grams: 70, kJ: 804, kcal: 192, proteinG: 6.9, fatG: 4.5, satFatG: 2.2, carbsG: 32.6, sugarsG: 3.7, fibreG: 3.7, sodiumMg: 273 } },
  { name: "Wrap, Gluten Free *", ...{ grams: 80, kJ: 537, kcal: 128, proteinG: 4.1, fatG: 5.1, satFatG: 3, carbsG: 23, sugarsG: 3.4, fibreG: 11.4, sodiumMg: 414 } },
]

/** One filling portion as Subway serves it on a 6-inch sub. */
export const SUBWAY_NZ_MEATS: Array<{ name: string } & SubwayRow> = [
  { name: "Bacon, Streaky (2 strips)", ...{ grams: 8.8, kJ: 150, kcal: 35.8, proteinG: 1, fatG: 3.5, satFatG: 1.3, carbsG: 0.1, sugarsG: 0.1, fibreG: 0, sodiumMg: 73 } },
  { name: "Chicken Classic", ...{ grams: 60, kJ: 529, kcal: 126, proteinG: 9.5, fatG: 8, satFatG: 1.7, carbsG: 3.3, sugarsG: 0.4, fibreG: 0, sodiumMg: 390 } },
  { name: "Chicken Pepperoni Meats (chicken strips, pepperoni)", ...{ grams: 82, kJ: 582, kcal: 139, proteinG: 18.5, fatG: 7.5, satFatG: 2.9, carbsG: 1.2, sugarsG: 0.7, fibreG: 0.9, sodiumMg: 539 } },
  { name: "Chicken Strips", ...{ grams: 64, kJ: 285, kcal: 68.2, proteinG: 14.4, fatG: 1.7, satFatG: 0.6, carbsG: 0.6, sugarsG: 0.5, fibreG: 0.9, sodiumMg: 269 } },
  { name: "Chicken Teriyaki", ...{ grams: 85, kJ: 421, kcal: 101, proteinG: 14.5, fatG: 1.8, satFatG: 0.6, carbsG: 8, sugarsG: 4.8, fibreG: 0.9, sodiumMg: 463 } },
  { name: "Deli Supreme Meats (salami, pepperoni, leg ham, roast beef)", ...{ grams: 72, kJ: 750, kcal: 180, proteinG: 14.5, fatG: 12.8, satFatG: 5.1, carbsG: 1.9, sugarsG: 1, fibreG: 0, sodiumMg: 850 } },
  { name: "Egg Omelette", ...{ grams: 59, kJ: 326, kcal: 77.8, proteinG: 7.5, fatG: 5.3, satFatG: 1.8, carbsG: 0.2, sugarsG: 0.2, fibreG: 0, sodiumMg: 139 } },
  { name: "Italian B.M.T. ® Meats (salami, pepperoni, leg ham)", ...{ grams: 56, kJ: 680, kcal: 161.9, proteinG: 11.7, fatG: 12.3, satFatG: 4.9, carbsG: 1.5, sugarsG: 0.7, fibreG: 0, sodiumMg: 760 } },
  { name: "Leg Ham", ...{ grams: 40, kJ: 167, kcal: 39.9, proteinG: 7, fatG: 1.2, satFatG: 0.4, carbsG: 0.6, sugarsG: 0.6, fibreG: 0, sodiumMg: 440 } },
  { name: "Meatball (beef) with Marinara Sauce", ...{ grams: 125, kJ: 654, kcal: 156, proteinG: 10.4, fatG: 7.2, satFatG: 3, carbsG: 9.8, sugarsG: 5.1, fibreG: 1.5, sodiumMg: 476 } },
  { name: "Pepperoni", ...{ grams: 18, kJ: 297, kcal: 71, proteinG: 4.1, fatG: 5.9, satFatG: 2.3, carbsG: 0.6, sugarsG: 0.2, fibreG: 0, sodiumMg: 270 } },
  { name: "Pizza Melt Meats (salami, pepperoni)", ...{ grams: 36, kJ: 590, kcal: 142, proteinG: 8.2, fatG: 11.7, satFatG: 4.7, carbsG: 1.2, sugarsG: 0.4, fibreG: 0, sodiumMg: 540 } },
  { name: "Pork Riblet", ...{ grams: 77, kJ: 832, kcal: 199, proteinG: 10.9, fatG: 16.9, satFatG: 6.5, carbsG: 0.5, sugarsG: 0.2, fibreG: 1.9, sodiumMg: 465 } },
  { name: "Roast Beef", ...{ grams: 48, kJ: 229, kcal: 54.8, proteinG: 8.3, fatG: 1.5, satFatG: 0.7, carbsG: 1.2, sugarsG: 1, fibreG: 0, sodiumMg: 261 } },
  { name: "Salami", ...{ grams: 18, kJ: 297, kcal: 71, proteinG: 4.1, fatG: 5.9, satFatG: 2.3, carbsG: 0.6, sugarsG: 0.2, fibreG: 0, sodiumMg: 270 } },
  { name: "Smashed Falafel", ...{ grams: 75, kJ: 682, kcal: 163, proteinG: 6.6, fatG: 5.9, satFatG: 1, carbsG: 17.6, sugarsG: 3.8, fibreG: 3.2, sodiumMg: 662 } },
  { name: "Southern Style Chicken Bites", ...{ grams: 60, kJ: 568, kcal: 136, proteinG: 8.2, fatG: 7.6, satFatG: 2.4, carbsG: 8.4, sugarsG: 0.7, fibreG: 1, sodiumMg: 337 } },
  { name: "Steak, Diced", ...{ grams: 64, kJ: 435, kcal: 104, proteinG: 14.5, fatG: 4.5, satFatG: 2, carbsG: 0.6, sugarsG: 0.5, fibreG: 0, sodiumMg: 358 } },
  { name: "Three Pepper Chicken", ...{ grams: 88, kJ: 760, kcal: 182, proteinG: 12.8, fatG: 9.1, satFatG: 1.2, carbsG: 12.1, sugarsG: 0.7, fibreG: 0, sodiumMg: 616 } },
  { name: "Tuna & Mayo (with Mayonnaise)", ...{ grams: 64, kJ: 315, kcal: 75.3, proteinG: 10.2, fatG: 2.2, satFatG: 0.4, carbsG: 3.6, sugarsG: 2.4, fibreG: 0, sodiumMg: 271 } },
  { name: "Veggie Patty", ...{ grams: 90, kJ: 860, kcal: 205.6, proteinG: 7.4, fatG: 11.1, satFatG: 2.6, carbsG: 16.8, sugarsG: 1.9, fibreG: 5, sodiumMg: 302 } },
]
