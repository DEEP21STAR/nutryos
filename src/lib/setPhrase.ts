/**
 * Turns what someone says during a workout into a set: "bench press sixty kilos eight reps",
 * "three sets of ten at fifty", "squat 100 for 5". Pure text in, plain numbers out; the caller checks
 * the numbers are sensible before saving, and always shows what it understood so a mishearing can be undone.
 */
export interface SpokenSet { exercise?: string; weightKg?: number; reps?: number; sets: number }

const ONES: Record<string, number> = {
  zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
}
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }

/** Replaces spoken numbers with digits: "one hundred and twenty two and a half" -> "122.5", "sixty" -> "60". */
export function numberWordsToDigits(input: string): string {
  const tokens = input.toLowerCase().replace(/-/g, ' ').replace(/[,]/g, ' ').split(/\s+/).filter(Boolean)
  const out: string[] = []
  let i = 0
  while (i < tokens.length) {
    const t = tokens[i]
    if (!(t in ONES) && !(t in TENS) && t !== 'hundred') { out.push(t); i++; continue }
    let total = 0, current = 0, used = 0, j = i
    for (; j < tokens.length; j++) {
      const w = tokens[j]
      if (w in ONES) { current += ONES[w]; used++ }
      else if (w in TENS) { current += TENS[w]; used++ }
      else if (w === 'hundred') { current = Math.max(current, 1) * 100; used++ }
      else if (w === 'and' && j + 1 < tokens.length && (tokens[j + 1] in ONES || tokens[j + 1] in TENS) && current >= 100) continue
      else break
    }
    total += current
    let value = String(total)
    // "... and a half" / "point five"
    if (tokens[j] === 'and' && tokens[j + 1] === 'a' && tokens[j + 2] === 'half') { value = String(total + 0.5); j += 3 }
    else if (tokens[j] === 'point' && tokens[j + 1] && tokens[j + 1] in ONES && ONES[tokens[j + 1]] < 10) { value = `${total}.${ONES[tokens[j + 1]]}`; j += 2 }
    out.push(value)
    i = used > 0 ? Math.max(j, i + 1) : i + 1
  }
  return out.join(' ')
}

const WEIGHT_UNIT = '(?:kg|kgs|kilo|kilos|kilogram|kilograms|k)'
const num = '(\\d+(?:\\.\\d+)?)'

/** `known` = exercise names to recognise (the person's own plus the built-in list); the longest name found wins. */
export function parseSetPhrase(text: string, known: string[] = []): SpokenSet | null {
  const raw = ` ${numberWordsToDigits(text)} `.replace(/\s+/g, ' ')
  if (!/\d/.test(raw)) return null
  const lower = raw.toLowerCase()

  let exercise: string | undefined
  for (const name of [...known].sort((a, b) => b.length - a.length)) {
    const n = name.toLowerCase().trim()
    if (n.length >= 3 && lower.includes(` ${n} `) ) { exercise = name; break }
  }

  let sets = 1, reps: number | undefined, weightKg: number | undefined
  let rest = lower

  const setsOf = new RegExp(`${num} sets? (?:of|x|times) ${num}`).exec(rest)
  if (setsOf) { sets = Math.round(Number(setsOf[1])); reps = Math.round(Number(setsOf[2])); rest = rest.replace(setsOf[0], ' ') }

  const w = new RegExp(`${num} ?${WEIGHT_UNIT} `).exec(rest) ?? new RegExp(`(?:at|with|using) ${num} `).exec(rest)
  if (w) { weightKg = Number(w[1]); rest = rest.replace(w[0], ' ') }

  const r = new RegExp(`${num} (?:reps?|repetitions?|times) `).exec(rest) ?? new RegExp(`(?:for|of|x) ${num} `).exec(rest)
  if (r && reps === undefined) { reps = Math.round(Number(r[1])); rest = rest.replace(r[0], ' ') }

  // Two bare numbers left: "60 by 8", "100 for 5" -> weight then reps.
  const bare = [...rest.matchAll(new RegExp(num, 'g'))].map((m) => Number(m[1]))
  if (weightKg === undefined && reps === undefined && bare.length >= 2) { weightKg = bare[0]; reps = Math.round(bare[1]) }
  else if (weightKg === undefined && reps !== undefined && bare.length >= 1) weightKg = bare[0]
  else if (reps === undefined && weightKg !== undefined && bare.length >= 1) reps = Math.round(bare[0])

  if (weightKg === undefined && reps === undefined) return null
  return { exercise, weightKg, reps, sets: Math.min(10, Math.max(1, sets)) }
}
