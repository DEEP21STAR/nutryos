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
  const tokens = input.toLowerCase().replace(/-/g, ' ')
    .replace(/,/g, ' ').replace(/[.!?](?=\s|$)/g, ' ').replace(/(\d)\s*[x×]\s*(?=\d)/g, '$1 x ').split(/\s+/).filter(Boolean)
  const out: string[] = []
  let i = 0
  while (i < tokens.length) {
    const t = tokens[i]
    if (!(t in ONES) && !(t in TENS) && t !== 'hundred') { out.push(t); i++; continue }
    let total = 0, current = 0, used = 0, j = i
    // What the last number word was, so "sixty twelve" stays 60 and 12 instead of becoming 72.
    let last: '' | 'unit' | 'ten' | 'hundred' = ''
    for (; j < tokens.length; j++) {
      const w = tokens[j]
      if (w in ONES) {
        if (last === 'unit' || (last === 'ten' && (ONES[w] === 0 || ONES[w] > 9))) break
        current += ONES[w]; used++; last = 'unit'
      } else if (w in TENS) {
        // gym shorthand: "one twenty" = 120, "two forty" = 240
        if (last === 'unit' && used === 1 && current >= 1 && current <= 3) current *= 100
        else if (last === 'unit' || last === 'ten') break
        current += TENS[w]; used++; last = 'ten'
      } else if (w === 'hundred') {
        if (last === 'hundred' || last === 'ten') break
        current = Math.max(current, 1) * 100; used++; last = 'hundred'
      }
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
const POUND_UNIT = '(?:lb|lbs|pound|pounds)'
const num = '(\\d+(?:\\.\\d+)?)'

/** Everyday names people say for lifts, tried after the known names. Without these, "squat 100 for 5" would be filed under whatever exercise was open. */
const SPOKEN_LIFTS: Record<string, string> = {
  squat: 'Squat', bench: 'Bench press', deadlift: 'Deadlift', 'overhead press': 'Overhead press', 'shoulder press': 'Dumbbell shoulder press',
  'push up': 'Push-up', pushup: 'Push-up', 'press up': 'Push-up', 'pull up': 'Pull-up', pullup: 'Pull-up', 'chin up': 'Chin-up', chinup: 'Chin-up',
}

/** `known` = exercise names to recognise (the person's own plus the built-in list); the longest name found wins. */
export function parseSetPhrase(text: string, known: string[] = []): SpokenSet | null {
  const raw = ` ${numberWordsToDigits(text)} `.replace(/\s+/g, ' ')
  if (!/\d/.test(raw)) return null
  const lower = raw.toLowerCase()

  let exercise: string | undefined
  for (const name of [...known].sort((a, b) => b.length - a.length)) {
    const n = name.toLowerCase().replace(/-/g, ' ').replace(/\s+/g, ' ').trim()
    if (n.length >= 3 && (lower.includes(` ${n} `) || lower.includes(` ${n}s `))) { exercise = name; break }
  }
  if (!exercise) {
    const hit = Object.keys(SPOKEN_LIFTS).sort((a, b) => b.length - a.length).find((n) => lower.includes(` ${n} `) || lower.includes(` ${n}s `))
    if (hit) exercise = SPOKEN_LIFTS[hit]
  }

  let sets = 1, reps: number | undefined, weightKg: number | undefined
  let rest = lower

  const setsOf = new RegExp(`${num} sets? (?:of|x|times) ${num}`).exec(rest)
  if (setsOf) { sets = Math.round(Number(setsOf[1])); reps = Math.round(Number(setsOf[2])); rest = rest.replace(setsOf[0], ' ') }
  // "8 reps for 3 sets", "3 sets 10 reps"
  const setsOnly = setsOf ? null : new RegExp(`(?: for)? ${num} sets? `).exec(rest)
  if (setsOnly) { sets = Math.round(Number(setsOnly[1])); rest = rest.replace(setsOnly[0], ' ') }

  const lb = new RegExp(`${num} ?${POUND_UNIT} `).exec(rest)
  if (lb) { weightKg = Math.round((Number(lb[1]) / 2.20462) * 10) / 10; rest = rest.replace(lb[0], ' ') }
  const w = lb ? null : new RegExp(`${num} ?${WEIGHT_UNIT} `).exec(rest) ?? new RegExp(`(?:at|with|using) ${num} `).exec(rest)
  if (w) { weightKg = Number(w[1]); rest = rest.replace(w[0], ' ') }

  else if (!lb && / body ?weight /.test(rest)) weightKg = 0

  // With the weight said separately, "3 x 10" is sets x reps (on its own, "60 x 8" is weight x reps).
  const cross = weightKg !== undefined && reps === undefined ? new RegExp(` ${num} (?:x|by) ${num} `).exec(rest) : null
  if (cross && Number(cross[1]) <= 10) { sets = Math.round(Number(cross[1])); reps = Math.round(Number(cross[2])); rest = rest.replace(cross[0], ' ') }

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
