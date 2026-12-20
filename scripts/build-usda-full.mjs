#!/usr/bin/env node
// Builds src/data/usdaFull.json: every food in USDA FoodData Central SR Legacy (public domain), per 100 g, from the cached bundle.
//   node scripts/build-usda-full.mjs
// Compact rows: [fdc_id, name, kcal, protein_g, fat_g, carbs_g, fibre_g|null, sugars_g|null]
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readUsdaAll } from './afcdReader.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const SRC = join(ROOT, 'scripts', '.cache', 'usda-sr-legacy-csv.zip')
if (!existsSync(SRC)) { console.error('missing cached USDA bundle; run build-foods.mjs once online first'); process.exit(1) }
const all = readUsdaAll(readFileSync(SRC))
const r1 = (n) => (Number.isFinite(n) ? Math.round(n * 10) / 10 : null)
const rows = []
for (const [id, f] of all) {
  const k = r1(f.per100g.kcal)
  if (k === null || k < 0 || k > 950) continue
  rows.push([id, f.name, k, r1(f.per100g.proteinG) ?? 0, r1(f.per100g.fatG) ?? 0, r1(f.per100g.carbsG) ?? 0, r1(f.per100g.fiberG), r1(f.per100g.sugarG)])
}
writeFileSync(join(ROOT, 'src', 'data', 'usdaFull.json'), JSON.stringify({
  generatedBy: 'scripts/build-usda-full.mjs', source: 'USDA FoodData Central, SR Legacy (public domain), per 100 g',
  columns: ['id', 'name', 'kcal', 'proteinG', 'fatG', 'carbsG', 'fiberG', 'sugarG'], foods: rows,
}))
console.log(`wrote ${rows.length} foods`)
