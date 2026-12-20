// Shared by build-foods.mjs (the curated table) and build-afcd-full.mjs (every food in the national database).
// Reads the AFCD Release 3 "Nutrient profiles" workbook with no dependencies: minimal ZIP + worksheet XML.
import { inflateRawSync } from 'node:zlib'

// ── minimal ZIP reader (central directory + raw inflate) ───────────────────────────────────────
export function unzip(buf) {
  let eocd = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('not a zip file')
  const count = buf.readUInt16LE(eocd + 10)
  let p = buf.readUInt32LE(eocd + 16)
  const files = new Map()
  for (let n = 0; n < count; n++) {
    const method = buf.readUInt16LE(p + 10)
    const compSize = buf.readUInt32LE(p + 20)
    const nameLen = buf.readUInt16LE(p + 28)
    const extraLen = buf.readUInt16LE(p + 30)
    const commentLen = buf.readUInt16LE(p + 32)
    const localOff = buf.readUInt32LE(p + 42)
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen)
    files.set(name, () => {
      const lNameLen = buf.readUInt16LE(localOff + 26)
      const lExtraLen = buf.readUInt16LE(localOff + 28)
      const start = localOff + 30 + lNameLen + lExtraLen
      const data = buf.subarray(start, start + compSize)
      if (method === 0) return data
      if (method === 8) return inflateRawSync(data)
      throw new Error(`zip method ${method} unsupported (${name})`)
    })
    p += 46 + nameLen + extraLen + commentLen
  }
  return files
}

// ── AFCD (xlsx) ───────────────────────────────────────────────────────────────────────────────
function decodeXml(s) {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
    .replace(/&amp;/g, '&')
}

function colIndex(ref) {
  const letters = ref.match(/^[A-Z]+/)[0]
  let n = 0
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}

export function readAfcd(buf) {
  const files = unzip(buf)
  const shared = [...files.get('xl/sharedStrings.xml')().toString('utf8').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    decodeXml([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')),
  )
  // The per-100 g profiles live on the largest worksheet.
  const sheetName = [...files.keys()].filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort(
    (a, b) => files.get(b)().length - files.get(a)().length,
  )[0]
  const xml = files.get(sheetName)().toString('utf8')
  const rows = []
  for (const r of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const row = []
    for (const c of r[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[2]
      const inner = c[3] ?? ''
      const v = inner.match(/<v>([\s\S]*?)<\/v>/)
      let val = null
      if (/t="s"/.test(attrs) && v) val = shared[Number(v[1])]
      else if (/t="inlineStr"/.test(attrs)) val = decodeXml((inner.match(/<t[^>]*>([\s\S]*?)<\/t>/) ?? [])[1] ?? '')
      else if (v) val = decodeXml(v[1])
      row[colIndex(c[1])] = val
    }
    rows.push(row)
  }
  const headerIdx = rows.findIndex((r) => r.includes('Public Food Key'))
  if (headerIdx < 0) throw new Error('AFCD header row not found')
  const header = rows[headerIdx].map((h) => (h ?? '').replace(/\s+/g, ' ').trim())
  const col = (re) => {
    const i = header.findIndex((h) => re.test(h))
    if (i < 0) throw new Error(`AFCD column not found: ${re}`)
    return i
  }
  const C = {
    key: col(/^Public Food Key$/),
    name: col(/^Food Name$/),
    kj: col(/^Energy with dietary fibre, equated \(kJ\)$/),
    protein: col(/^Protein \(g\)$/),
    fat: col(/^Fat, total \(g\)$/),
    fibre: col(/^Total dietary fibre \(g\)$/),
    sugars: col(/^Total sugars \(g\)$/),
    carbs: col(/^Available carbohydrate, with sugar alcohols \(g\)$/),
  }
  const map = new Map()
  for (const r of rows.slice(headerIdx + 1)) {
    const key = r[C.key]
    if (!key || !/^F\d+$/.test(key)) continue
    const n = (i) => (r[i] === null || r[i] === undefined || r[i] === '' ? undefined : Number(r[i]))
    map.set(key, {
      name: String(r[C.name]).trim(),
      per100g: {
        kcal: n(C.kj) / 4.184,
        proteinG: n(C.protein) ?? 0,
        fatG: n(C.fat) ?? 0,
        carbsG: n(C.carbs) ?? 0,
        fiberG: n(C.fibre),
        sugarG: n(C.sugars),
      },
    })
  }
  return map
}


// ── USDA FoodData Central SR Legacy (csv bundle), every food ─────────────────────────────────
function parseCsvLine(line) {
  const out = []
  let cur = ''
  let q = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (q) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++ } else if (ch === '"') q = false
      else cur += ch
    } else if (ch === '"') q = true
    else if (ch === ',') { out.push(cur); cur = '' }
    else cur += ch
  }
  out.push(cur)
  return out
}

/** Every SR Legacy food with its per-100 g energy and macros: Map(fdc_id -> {name, per100g}). Foods with no energy value are skipped. */
export function readUsdaAll(buf) {
  const files = unzip(buf)
  const find = (suffix) => {
    const k = [...files.keys()].find((f) => f.endsWith(suffix))
    if (!k) throw new Error(`USDA bundle missing ${suffix}`)
    return files.get(k)().toString('utf8')
  }
  const names = new Map()
  for (const line of find('/food.csv').split('\n').slice(1)) {
    if (!line) continue
    const [id, , desc] = parseCsvLine(line)
    names.set(id, desc)
  }
  const NUT = { 1008: 'kcal', 1003: 'proteinG', 1004: 'fatG', 1005: 'carbsG', 1079: 'fiberG', 2000: 'sugarG' }
  const per = new Map()
  for (const line of find('/food_nutrient.csv').split('\n').slice(1)) {
    if (!line) continue
    const f = parseCsvLine(line)
    const key = NUT[f[2]]
    if (!key || !names.has(f[1])) continue
    if (!per.has(f[1])) per.set(f[1], {})
    per.get(f[1])[key] = Number(f[3])
  }
  const out = new Map()
  for (const [id, p] of per) if (p.kcal !== undefined && Number.isFinite(p.kcal)) out.set(id, { name: names.get(id), per100g: p })
  return out
}
