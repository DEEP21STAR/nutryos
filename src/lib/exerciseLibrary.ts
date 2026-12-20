/**
 * Exercise search over a large open library (free-exercise-db, public domain, ~900 exercises) plus Mimi's own list. The data loads
 * the first time someone types in the exercise box, so it costs nothing at start-up. Typing never has to match: any name can still be
 * logged as written. This only makes the right name easy to find.
 */
export interface LibraryExercise { name: string; category: string; equipment: string; level: string; muscles: string[] }

let loading: Promise<LibraryExercise[]> | null = null
export function loadExerciseLibrary(): Promise<LibraryExercise[]> {
  loading ??= (async () => {
    const [lib, mimi] = await Promise.all([import('@/data/exerciseLibrary.json'), import('@/data/mimiExercises')])
    const rows = (lib.default as unknown as { exercises: Array<[string, string, string, string, string[]]> }).exercises
    const out: LibraryExercise[] = mimi.MIMI_EXERCISES.map((m) => ({ name: m.name, category: m.category, equipment: m.equipment, level: String(m.difficulty), muscles: m.muscles.slice(0, 3) }))
    const seen = new Set(out.map((o) => o.name.toLowerCase()))
    for (const [name, category, equipment, level, muscles] of rows) if (!seen.has(name.toLowerCase())) out.push({ name, category, equipment, level, muscles })
    return out
  })()
  loading.catch(() => { loading = null })
  return loading
}

const ALIASES: Record<string, string[]> = { db: ['dumbbell'], bb: ['barbell'], kb: ['kettlebell'], ohp: ['overhead', 'press'], rdl: ['romanian', 'deadlift'], bw: ['body'] }
const tokens = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean)
const norm = (t: string) => (t.length > 3 && t.endsWith('s') ? t.slice(0, -1) : t)

/** Exercises whose name contains every typed word (db = dumbbell, bb = barbell, plural ignored), shortest and best-leading first. */
export function searchExerciseLibrary(lib: LibraryExercise[] | null, query: string, limit = 10): string[] {
  if (!lib) return []
  const q = tokens(query).flatMap((t) => ALIASES[t] ?? [t]).map(norm)
  if (q.length === 0) return []
  const scored: Array<{ name: string; score: number }> = []
  for (const e of lib) {
    const nt = new Set(tokens(e.name).map(norm))
    const hay = new Set([...nt, ...tokens(e.equipment).map(norm)])
    if (!q.every((t) => hay.has(t) || [...nt].some((n) => n.startsWith(t)))) continue
    const first = tokens(e.name).map(norm)
    let score = 1 - 0.02 * nt.size
    if (q[0] && first[0] === q[0]) score += 0.15
    if (q.every((t) => nt.has(t))) score += 0.1
    scored.push({ name: e.name, score })
  }
  return scored.sort((a, b) => b.score - a.score || a.name.length - b.name.length).slice(0, limit).map((s) => s.name)
}
