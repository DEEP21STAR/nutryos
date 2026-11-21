#!/usr/bin/env node
// Weighed-meal accuracy test for NUTRYOS photo logging.
//   node scripts/eval/run_eval.mjs [--manifest FILE] [--prompt old|new|both] [--runs N]
//        [--model qwen2.5vl:3b] [--url http://localhost:11434] [--max-side 640] [--out DIR] [--no-truth]
// Sends each meal photo to the local Ollama vision model with the chosen prompt(s), scores the answer against
// what was actually weighed (manifest "items"), and writes a Markdown + JSON report to scripts/eval/out/.
// --no-truth: photos without weights are allowed; the report then compares what the prompts returned
// side by side and says plainly that it is NOT an accuracy result. See scripts/eval/README.md.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { nameSim, scoreMeal, summarize } from './metrics.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d }
const flag = (k) => args.includes(`--${k}`)

const MANIFEST = resolve(opt('manifest', join(HERE, 'meals', 'manifest.json')))
const WHICH = opt('prompt', 'both')
const RUNS = Math.max(1, Number(opt('runs', '1')))
const MODEL = opt('model', 'qwen2.5vl:3b')
const URL_BASE = opt('url', 'http://localhost:11434')
const MAX_SIDE = Number(opt('max-side', '640'))
const NO_TRUTH = flag('no-truth')
const OUT = resolve(opt('out', join(HERE, 'out')))
// the same generation settings the app uses (src/lib/ollamaVision.ts)
const OPTIONS = { temperature: 0.1, repeat_penalty: 1.3, repeat_last_n: 256, num_predict: 300 }

const PROMPTS = {}
for (const k of WHICH === 'both' ? ['old', 'new'] : [WHICH]) PROMPTS[k] = readFileSync(join(HERE, 'prompts', `${k}.txt`), 'utf8').trim()

// food table for kcal: the app's own curated NZ/AU table
const FOODS = JSON.parse(readFileSync(join(HERE, '..', '..', 'src', 'data', 'curatedFoods.json'), 'utf8')).foods
function kcalFn(name, grams, per100Override) {
  if (per100Override !== undefined) return (per100Override * grams) / 100
  let best = null, bestSim = 0
  for (const f of FOODS) for (const alias of [f.name, ...(f.aliases || [])]) {
    const s = nameSim(name, alias)
    if (s > bestSim) { bestSim = s; best = f }
  }
  return best && bestSim >= 0.6 ? (best.per100g.kcal * grams) / 100 : null
}

function resized(photoPath) {
  const dir = mkdtempSync(join(tmpdir(), 'nutryos-eval-'))
  const out = join(dir, 'p.jpg')
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', photoPath, '-vf', `scale='min(${MAX_SIDE},iw)':-2`, '-q:v', '3', out])
  return readFileSync(out).toString('base64')
}

async function ask(b64, prompt) {
  const t0 = Date.now()
  const res = await fetch(`${URL_BASE}/api/generate`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(300_000),
    body: JSON.stringify({ model: MODEL, prompt, images: [b64], stream: false, format: 'json', options: OPTIONS }),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const data = await res.json()
  const parsed = JSON.parse(data.response)
  const items = (parsed.items || []).map((i) => ({ name: String(i.name || ''), grams: Number(i.estimated_grams) })).filter((i) => i.name && Number.isFinite(i.grams) && i.grams > 0)
  return { items, seconds: Math.round((Date.now() - t0) / 1000) }
}

const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'))
const base = dirname(MANIFEST)
const meals = (manifest.meals || []).filter((m) => m.photo)
if (!meals.length) { console.error(`No meals with a photo in ${MANIFEST}. See scripts/eval/README.md.`); process.exit(2) }
const haveTruth = !NO_TRUTH && meals.every((m) => Array.isArray(m.items) && m.items.length > 0)
if (!NO_TRUTH && !haveTruth) { console.error('Some meals have no weighed "items". Add them, or run with --no-truth for a prompt comparison only.'); process.exit(2) }

mkdirSync(OUT, { recursive: true })
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
const raw = []   // every call
for (const m of meals) {
  const b64 = resized(resolve(base, m.photo))
  for (const [pk, prompt] of Object.entries(PROMPTS)) {
    for (let r = 1; r <= RUNS; r++) {
      process.stderr.write(`${m.id} · ${pk} · run ${r} ... `)
      try {
        const { items, seconds } = await ask(b64, prompt)
        process.stderr.write(`${items.length} items, ${seconds}s\n`)
        raw.push({ meal: m.id, prompt: pk, run: r, items, seconds })
      } catch (e) {
        process.stderr.write(`FAILED (${e.message})\n`)
        raw.push({ meal: m.id, prompt: pk, run: r, items: [], error: String(e.message) })
      }
    }
  }
}

const L = []
L.push(`# NUTRYOS photo accuracy test, ${stamp}`, '', `Model ${MODEL} via ${URL_BASE}; photos resized to ${MAX_SIDE}px; ${meals.length} meal(s); ${RUNS} run(s) each; prompts: ${Object.keys(PROMPTS).join(', ')}.`, '')
if (!haveTruth) {
  L.push('**This is NOT an accuracy result.** The photos have no weighed truth, so this only shows what each prompt returned. Add weighed items to the manifest to score accuracy.', '')
  for (const m of meals) {
    L.push(`## ${m.id}`, '')
    for (const pk of Object.keys(PROMPTS)) {
      const runs = raw.filter((x) => x.meal === m.id && x.prompt === pk)
      for (const x of runs) L.push(`- **${pk}** run ${x.run}: ${x.error ? `FAILED (${x.error})` : x.items.map((i) => `${i.name} ${Math.round(i.grams)} g`).join(', ') || '(no items)'}${x.seconds ? ` (${x.seconds}s)` : ''}`)
    }
    L.push('')
  }
} else {
  const perPrompt = {}
  for (const pk of Object.keys(PROMPTS)) {
    const scored = []
    for (const m of meals) for (const x of raw.filter((y) => y.meal === m.id && y.prompt === pk && !y.error)) scored.push({ meal: m.id, run: x.run, ...scoreMeal(m.items, x.items, kcalFn) })
    perPrompt[pk] = { scored, summary: summarize(scored) }
  }
  L.push('## Summary', '', '| Measure | ' + Object.keys(PROMPTS).join(' | ') + ' |', '|---|' + Object.keys(PROMPTS).map(() => '---|').join(''))
  const rows = [['Meals scored', 'meals'], ['Item recall % (truth items found)', 'itemRecall'], ['Item precision % (answers that were real)', 'itemPrecision'],
    ['Gram error, mean absolute %', 'gramMAPE'], ['Gram error, lean % (+ = over)', 'gramBias'], ['Items within 20% of true grams, %', 'gramWithin20'],
    ['Meals with a kcal figure', 'kcalMeals'], ['Meal kcal error, mean absolute %', 'kcalMAPE'], ['Meal kcal error, median absolute %', 'kcalMedianAbs'],
    ['Meal kcal error, lean % (+ = over)', 'kcalBias'], ['Meals within 20% on kcal, %', 'kcalWithin20']]
  for (const [label, k] of rows) L.push(`| ${label} | ` + Object.keys(PROMPTS).map((pk) => perPrompt[pk].summary[k] ?? 'n/a').join(' | ') + ' |')
  L.push('', `With ${meals.length} meal(s) these are rough. Treat differences smaller than the run-to-run spread as noise (use --runs 3 or more).`, '', '## Per meal', '')
  for (const m of meals) {
    L.push(`### ${m.id}`, '')
    for (const pk of Object.keys(PROMPTS)) for (const s of perPrompt[pk].scored.filter((x) => x.meal === m.id)) {
      L.push(`- **${pk}** run ${s.run}: kcal ${s.predKcal} vs true ${s.truthKcal}${s.kcalErrPct === null ? ' (not scored: a food is not in the table)' : ` (${s.kcalErrPct > 0 ? '+' : ''}${s.kcalErrPct}%)`}; ` +
        s.pairs.map((p) => `${p.truth}: ${p.predG} g vs ${p.trueG} g`).join('; ') + (s.missed.length ? `; missed: ${s.missed.join(', ')}` : '') + (s.extra.length ? `; extra: ${s.extra.join(', ')}` : ''))
    }
    L.push('')
  }
  writeFileSync(join(OUT, `eval-${stamp}.json`), JSON.stringify({ stamp, model: MODEL, prompts: Object.keys(PROMPTS), perPrompt, raw }, null, 2))
}
writeFileSync(join(OUT, `eval-${stamp}.md`), L.join('\n') + '\n')
writeFileSync(join(OUT, `raw-${stamp}.json`), JSON.stringify(raw, null, 2))
console.log(`Report: ${join(OUT, `eval-${stamp}.md`)}`)
