#!/usr/bin/env node
// Builds src/data/afcdFull.json: EVERY food in the FSANZ Australian Food Composition Database (Release 3), per 100 g.
// No value is typed by hand: it is read straight from the cached official workbook in scripts/.cache/.
//   node scripts/build-afcd-full.mjs
// Compact rows: [key, name, kcal, protein_g, fat_g, carbs_g, fibre_g|null, sugars_g|null]
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readAfcd } from './afcdReader.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const SRC = join(ROOT, 'scripts', '.cache', 'afcd-r3-nutrient-profiles.xlsx')
if (!existsSync(SRC)) { console.error('missing cached workbook; run build-foods.mjs once online first'); process.exit(1) }
const map = readAfcd(readFileSync(SRC))
const r1 = (n) => (Number.isFinite(n) ? Math.round(n * 10) / 10 : null)
const rows = []
for (const [key, f] of map) {
  const kcal = r1(f.per100g.kcal)
  if (kcal === null || kcal < 0 || kcal > 950) continue // missing or implausible energy: skip rather than guess
  rows.push([key, f.name, kcal, r1(f.per100g.proteinG) ?? 0, r1(f.per100g.fatG) ?? 0, r1(f.per100g.carbsG) ?? 0, r1(f.per100g.fiberG), r1(f.per100g.sugarG)])
}
writeFileSync(join(ROOT, 'src', 'data', 'afcdFull.json'), JSON.stringify({
  generatedBy: 'scripts/build-afcd-full.mjs', source: 'FSANZ Australian Food Composition Database, Release 3, Nutrient profiles (per 100 g)',
  columns: ['key', 'name', 'kcal', 'proteinG', 'fatG', 'carbsG', 'fiberG', 'sugarG'], foods: rows,
}))
console.log(`wrote ${rows.length} of ${map.size} foods`)
