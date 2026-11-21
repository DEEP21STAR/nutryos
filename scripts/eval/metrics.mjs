// Scoring for the weighed-meal accuracy test. Pure functions, no network: unit-tested in metrics.test.ts.
// Truth = what was actually weighed. Predicted = what the photo path returned. Nothing here invents truth.

const FILLER = new Set(['a', 'an', 'the', 'of', 'some', 'with', 'and', 'in', 'cooked', 'fresh', 'plain', 'sliced', 'whole'])

function singular(t) {
  if (t.length <= 3) return t
  if (/(ss|us|is)$/.test(t)) return t
  if (/ies$/.test(t)) return t.slice(0, -3) + 'y'
  if (/(ches|shes|xes|oes)$/.test(t)) return t.slice(0, -2)
  if (/s$/.test(t)) return t.slice(0, -1)
  return t
}

export function tokens(name) {
  return String(name || '')
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t && !FILLER.has(t))
    .map(singular)
}

/** Name similarity 0..1: shared tokens over the SHORTER name (so "rice" vs "white rice" is a match, "rice" vs "chicken" is not). */
export function nameSim(a, b) {
  const A = new Set(tokens(a)), B = new Set(tokens(b))
  if (A.size === 0 || B.size === 0) return 0
  let shared = 0
  for (const t of A) if (B.has(t)) shared++
  return shared / Math.min(A.size, B.size)
}

/** Greedy one-to-one matching of predicted items to truth items, best similarity first. */
export function matchItems(truth, predicted, minSim = 0.5) {
  const cands = []
  truth.forEach((t, ti) => predicted.forEach((p, pi) => {
    const sim = nameSim(t.name, p.name)
    if (sim >= minSim) cands.push({ ti, pi, sim })
  }))
  cands.sort((a, b) => b.sim - a.sim)
  const usedT = new Set(), usedP = new Set(), pairs = []
  for (const c of cands) {
    if (usedT.has(c.ti) || usedP.has(c.pi)) continue
    usedT.add(c.ti); usedP.add(c.pi)
    pairs.push({ truth: truth[c.ti], predicted: predicted[c.pi], sim: c.sim })
  }
  return {
    pairs,
    missed: truth.filter((_, i) => !usedT.has(i)),
    extra: predicted.filter((_, i) => !usedP.has(i)),
  }
}

const pct = (pred, truth) => (truth > 0 ? ((pred - truth) / truth) * 100 : null)
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)
const median = (xs) => {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b), m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const r1 = (n) => (n === null || n === undefined ? null : Math.round(n * 10) / 10)

/**
 * One meal. kcalFn(name, grams, kcalPer100gOverride?) -> kcal or null (null = not in the food table).
 * The SAME kcalFn scores both sides, so the kcal error comes from what was identified and how much,
 * not from the food table.
 */
export function scoreMeal(truth, predicted, kcalFn) {
  const { pairs, missed, extra } = matchItems(truth, predicted)
  const gramErrs = pairs.map((p) => pct(p.predicted.grams, p.truth.grams)).filter((x) => x !== null)
  let truthKcal = 0, predKcal = 0, complete = true
  for (const t of truth) {
    const k = kcalFn(t.name, t.grams, t.kcalPer100g)
    if (k === null) complete = false; else truthKcal += k
  }
  for (const p of predicted) {
    const k = kcalFn(p.name, p.grams)
    if (k === null) complete = false; else predKcal += k
  }
  return {
    itemRecall: truth.length ? pairs.length / truth.length : null,
    itemPrecision: predicted.length ? pairs.length / predicted.length : null,
    gramErrPct: gramErrs.map(r1),
    pairs: pairs.map((p) => ({ truth: p.truth.name, predicted: p.predicted.name, trueG: p.truth.grams, predG: p.predicted.grams })),
    missed: missed.map((m) => m.name),
    extra: extra.map((e) => e.name),
    truthKcal: r1(truthKcal),
    predKcal: r1(predKcal),
    kcalErrPct: complete && truthKcal > 0 ? r1(pct(predKcal, truthKcal)) : null,
    kcalComplete: complete,
  }
}

/** Summary over many meal results. Absolute errors measure how far off; the signed mean shows a lean (over or under). */
export function summarize(results) {
  const gram = results.flatMap((r) => r.gramErrPct)
  const kcal = results.map((r) => r.kcalErrPct).filter((x) => x !== null)
  return {
    meals: results.length,
    itemRecall: r1(mean(results.map((r) => r.itemRecall).filter((x) => x !== null)) * 100),
    itemPrecision: r1(mean(results.map((r) => r.itemPrecision).filter((x) => x !== null)) * 100),
    gramMAPE: r1(mean(gram.map(Math.abs))),
    gramBias: r1(mean(gram)),
    gramWithin20: gram.length ? r1((gram.filter((g) => Math.abs(g) <= 20).length / gram.length) * 100) : null,
    kcalMeals: kcal.length,
    kcalMAPE: r1(mean(kcal.map(Math.abs))),
    kcalBias: r1(mean(kcal)),
    kcalMedianAbs: r1(median(kcal.map(Math.abs))),
    kcalWithin20: kcal.length ? r1((kcal.filter((k) => Math.abs(k) <= 20).length / kcal.length) * 100) : null,
  }
}
