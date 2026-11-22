#!/usr/bin/env node
// Add one weighed meal to scripts/eval/meals/manifest.json without hand-editing JSON.
// Usage:
//   node scripts/eval/add_meal.mjs --photo ~/Pictures/dinner.jpg \
//     --item "chicken breast, grilled=150" --item "white rice, cooked=210" \
//     --item "protein bar=60@390" --note "overhead, daylight" [--id my-meal-id]
// "name=grams" or "name=grams@kcalPer100g" (use the label figure for packaged food).
// The photo is COPIED into meals/photos/ (your original is untouched). Both are git-ignored.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const mealsDir = path.join(here, 'meals')
const photosDir = path.join(mealsDir, 'photos')
const manifestPath = path.join(mealsDir, 'manifest.json')

export function parseItem(spec) {
  const m = /^(.+?)=(\d+(?:\.\d+)?)(?:@(\d+(?:\.\d+)?))?$/.exec(spec.trim())
  if (!m) throw new Error(`Bad --item "${spec}". Use "name=grams" or "name=grams@kcalPer100g".`)
  const item = { name: m[1].trim(), grams: Number(m[2]) }
  if (item.grams <= 0) throw new Error(`Grams must be above 0 in "${spec}".`)
  if (m[3] !== undefined) item.kcalPer100g = Number(m[3])
  return item
}

export function parseArgs(argv) {
  const out = { items: [] }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const v = argv[i + 1]
    if (a === '--photo') { out.photo = v; i++ }
    else if (a === '--id') { out.id = v; i++ }
    else if (a === '--note') { out.note = v; i++ }
    else if (a === '--item') { out.items.push(parseItem(v ?? '')); i++ }
    else throw new Error(`Unknown argument "${a}".`)
  }
  return out
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  if (!args.photo) throw new Error('--photo <file> is required.')
  if (args.items.length === 0) throw new Error('Add at least one --item "name=grams".')
  const src = path.resolve(args.photo.replace(/^~(?=\/)/, process.env.HOME ?? '~'))
  if (!fs.existsSync(src)) throw new Error(`Photo not found: ${src}`)

  const stamp = new Date().toISOString().slice(0, 10)
  const id = args.id ?? `${stamp}-${path.basename(src, path.extname(src)).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
  const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : { meals: [] }
  if (manifest.meals.some((m) => m.id === id)) throw new Error(`A meal with id "${id}" already exists. Pass --id to name this one differently.`)

  fs.mkdirSync(photosDir, { recursive: true })
  const dest = `${id}${path.extname(src).toLowerCase()}`
  fs.copyFileSync(src, path.join(photosDir, dest))
  const meal = { id, photo: `photos/${dest}`, items: args.items }
  if (args.note) meal.notes = args.note
  manifest.meals.push(meal)
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n')
  const n = manifest.meals.length
  console.log(`Added "${id}" (${args.items.length} items). ${n} meal${n === 1 ? '' : 's'} in the manifest; aim for 30.`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main() } catch (e) { console.error(e.message); process.exit(1) }
}
