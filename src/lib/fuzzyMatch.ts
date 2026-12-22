/**
 * Tolerant food-name matching for typed and transcribed text (NUTRYOS Phase 1, addendum rule 3).
 * Used by My Foods, the curated NZ/AU table and the Open Food Facts query rules, so a noisy
 * transcript ("whey protien powder", "weetbix", "flat white coffee") still lands on the right entry.
 *
 * Method: normalise (case, accents, punctuation, filler words, plurals), then align every alias
 * token to its closest query token by Damerau-Levenshtein distance. An alias only matches when ALL
 * of its tokens are found; the score rewards similarity, how much of the query the alias covers,
 * and alias specificity (so "peanut butter" beats "butter" for "peanut butter").
 */

const FILLER = new Set([
  'a', 'an', 'the', 'of', 'some', 'my', 'few', 'couple', 'bit', 'and', 'on', 'with', 'in',
  'cup', 'cups', 'glass', 'glasses', 'bowl', 'bowls', 'piece', 'pieces', 'slice', 'slices',
  'serving', 'servings', 'scoop', 'scoops', 'plate', 'plates', 'handful', 'x',
])

function singular(t: string): string {
  if (t.length <= 3) return t
  if (/(ss|us|is)$/.test(t)) return t
  if (t.endsWith('ies') && t.length > 4) return `${t.slice(0, -3)}y`
  if (t.endsWith('oes')) return t.slice(0, -2)
  if (/(ches|shes|xes|ses)$/.test(t)) return t.slice(0, -2)
  if (t.endsWith('s')) return t.slice(0, -1)
  return t
}

/** Lowercase, strip accents/punctuation/numbers/filler words, singularise. */
export function normalizeTokens(text: string): string[] {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((t) => t && !/^\d+$/.test(t) && !FILLER.has(t))
    .map(singular)
}

export function normalizeName(text: string): string {
  return normalizeTokens(text).join(' ')
}

/** Optimal-string-alignment Damerau-Levenshtein distance (adjacent transpositions cost 1). */
export function editDistance(a: string, b: string): number {
  const m = a.length
  const n = b.length
  if (m === 0) return n
  if (n === 0) return m
  const d: number[][] = Array.from({ length: m + 1 }, (_, i) => {
    const row = new Array<number>(n + 1).fill(0)
    row[0] = i
    return row
  })
  for (let j = 0; j <= n; j++) d[0][j] = j
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
      }
    }
  }
  return d[m][n]
}

/**
 * Rough sound-alike key for speech-recogniser slips: "wheat bakes" ~ "weet bix". Lower-case, common
 * digraphs folded, vowels and h dropped after the first letter, doubled letters collapsed.
 * Used only when the caller says the text came from speech (see `phonetic` below).
 */
export function phoneticKey(token: string): string {
  let t = token.toLowerCase().replace(/[^a-z]/g, '')
  t = t.replace(/^wh/, 'w').replace(/^kn/, 'n').replace(/^wr/, 'r').replace(/ph/g, 'f').replace(/ck/g, 'k')
  t = t.replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/q/g, 'k').replace(/x/g, 'ks').replace(/z/g, 's')
  const first = t[0] ?? ''
  const rest = t.slice(1).replace(/[aeiouyh]/g, '')
  // a final plural "s" is ignored ("bakes" ~ "bix" once x -> ks)
  return (first + rest).replace(/(.)\1+/g, '$1').replace(/(.{2,})s$/, '$1')
}

/**
 * Real foods whose names sit one or two letters from a different food (salad / Salada crackers, beet / beer,
 * mustard / custard, goat / oat). Typed or said, they are never treated as a misspelling of that other food:
 * they match themselves or fall through to the full food databases. Singular forms, as normalizeTokens gives them.
 */
const REAL_WORDS = new Set((
  'salad salami beet goat toffee mint ginger mustard ravioli paste batter hash cone bran curry chia chowder ' +
  'cocoa coco crumble fennel flan flax jelly lard lime ling longan macaroon marrow masa millet miso mullet ' +
  'pastry pate perch pike pinto port quince sake salsa savoy scallop sherry soba soda soup spam sponge sprat ' +
  'sprite tahini wing wafer whopper yeast brandy brownie bulgur canola carob cockle deer venison bream ' +
  'broccolini hake mead oolong snapper stew stock syrup filo wonton trout tripe tart torte trifle truffle ' +
  'pesto risotto gyoza ramen udon crepe slaw coleslaw cider sorbet gelato fudge pretzel melon lemon cherry ' +
  'turnip radish celery garlic leek kale brie taco sushi veal duck quail oyster mussel squid prune fig'
).split(' '))

/** Similarity in [0,1] for two tokens, or 0 when the edit distance is too large for their length. */
export function tokenSimilarity(a: string, b: string, phonetic = false): number {
  if (a === b) return 1
  if (REAL_WORDS.has(a)) return 0 // `a` is what the person said
  if (phonetic && a.length >= 4 && b.length >= 3 && a[0] === b[0] && Math.abs(a.length - b.length) <= 2) {
    const ka = phoneticKey(a)
    if (ka.length >= 2 && ka === phoneticKey(b)) return Math.max(0.72, tokenSimilarityEdit(a, b))
  }
  return tokenSimilarityEdit(a, b)
}

function tokenSimilarityEdit(a: string, b: string): number {
  const len = Math.max(a.length, b.length)
  const dist = editDistance(a, b)
  const allowed = len <= 3 ? 0 : len <= 5 ? 1 : 2
  if (dist > allowed) return 0
  return 1 - dist / len
}

export interface AliasScore {
  score: number
  /** Share of the query's tokens explained by the alias (1 = the alias covers the whole query). */
  queryCoverage: number
}

/** Scores one alias against a query; null when any alias token is missing from the query. */
export function scoreAlias(queryTokens: string[], aliasTokens: string[], phonetic = false): AliasScore | null {
  if (queryTokens.length === 0 || aliasTokens.length === 0) return null

  // Path 1: token-by-token alignment.
  let best: AliasScore | null = null
  const used = new Set<number>()
  let simSum = 0
  let ok = true
  for (const at of aliasTokens) {
    let bestSim = 0
    let bestIdx = -1
    queryTokens.forEach((qt, i) => {
      if (used.has(i)) return
      const s = tokenSimilarity(qt, at, phonetic)
      if (s > bestSim) {
        bestSim = s
        bestIdx = i
      }
    })
    if (bestIdx < 0) {
      ok = false
      break
    }
    used.add(bestIdx)
    simSum += bestSim
  }
  if (ok) {
    const cov = used.size / queryTokens.length
    best = { score: (simSum / aliasTokens.length) * (0.6 + 0.4 * cov) + 0.02 * aliasTokens.length, queryCoverage: cov }
  }

  // Path 2: compact comparison, so "weetbix" == "weet bix" and "flatwhite" == "flat white".
  const compactAlias = aliasTokens.join('')
  for (let start = 0; start < queryTokens.length; start++) {
    for (let end = start + 1; end <= Math.min(queryTokens.length, start + aliasTokens.length + 1); end++) {
      const window = queryTokens.slice(start, end)
      if (window.length === aliasTokens.length && window.length === 1) continue // same as path 1
      const s = tokenSimilarity(window.join(''), compactAlias, false)
      if (s === 0) continue
      const cov = window.length / queryTokens.length
      const score = s * (0.6 + 0.4 * cov) + 0.02 * aliasTokens.length
      if (!best || score > best.score) best = { score, queryCoverage: cov }
    }
  }
  return best
}

export interface FuzzyCandidate {
  aliases: string[]
}

export interface FuzzyMatch<T> {
  item: T
  alias: string
  score: number
  queryCoverage: number
}

/** Minimum score for a match to be accepted. Tuned by the noisy-transcript tests. */
export const MIN_MATCH_SCORE = 0.62

/** Best fuzzy match of `query` over `candidates`' aliases, or null when nothing clears the bar. */
export function bestFuzzyMatch<T extends FuzzyCandidate>(
  query: string,
  candidates: readonly T[],
  minScore = MIN_MATCH_SCORE,
  /** True for text that came from a speech recogniser: also accepts sound-alike words. */
  phonetic = false,
): FuzzyMatch<T> | null {
  const q = normalizeTokens(query)
  if (q.length === 0) return null
  let best: FuzzyMatch<T> | null = null
  let bestRank = -1
  // Head noun: in "cheese scone" / "banana smoothie" the LAST word names the thing. When an alias explains only part
  // of the query, prefer the one that covers that last word. Used only to break ties; the reported score is unchanged.
  const head = q[q.length - 1]
  for (const item of candidates) {
    for (const alias of item.aliases) {
      const at = normalizeTokens(alias)
      const s = scoreAlias(q, at, phonetic)
      if (!s || s.queryCoverage < 0.5 || s.score < minScore) continue
      const headBonus = s.queryCoverage < 1 && q.length > 1 && at.some((t) => tokenSimilarity(head, t, phonetic) >= 0.85) ? 0.04 : 0
      // Same words in the same order beats the same words reordered ("chocolate milk" is not "milk chocolate").
      const orderBonus = at.join(' ') === q.join(' ') ? 0.02 : 0
      const rank = s.score + headBonus + orderBonus
      if (!best || rank > bestRank) {
        best = { item, alias, score: s.score, queryCoverage: s.queryCoverage }
        bestRank = rank
      }
    }
  }
  return best
}
