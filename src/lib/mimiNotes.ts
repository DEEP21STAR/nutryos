import { MIMI_EXERCISES, type MimiExercise } from '@/data/mimiExercises'

const norm = (s: string) => s.toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
// Words that may sit around a lift name without changing which lift it is ("barbell bench press", "flat bench").
const HARMLESS = new Set(['barbell', 'dumbbell', 'kettlebell', 'flat', 'standing', 'seated', 'the', 'a', 'my'])

/**
 * Finds Mimi's notes for a lift name typed in the gym log. Deliberately strict: a wrong match would give wrong coaching,
 * so "front squat" or "incline bench press" match nothing rather than the back squat or flat bench notes.
 */
export function findMimiExercise(name: string, library: MimiExercise[] = MIMI_EXERCISES): MimiExercise | null {
  const q = norm(name)
  if (!q) return null
  const qt = q.split(' ')
  let best: { ex: MimiExercise; len: number } | null = null
  for (const ex of library) {
    for (const alias of ex.aliases) {
      const at = alias.split(' ')
      if (alias === q) return ex // exact beats everything
      if (at.length < 2) continue // one-word aliases only count as exact matches
      if (!at.every((t) => qt.includes(t))) continue
      const extra = qt.filter((t) => !at.includes(t))
      if (extra.every((t) => HARMLESS.has(t)) && (!best || at.length > best.len)) best = { ex, len: at.length }
    }
  }
  return best ? best.ex : null
}

export const mimiById = (id: string | null, library: MimiExercise[] = MIMI_EXERCISES): MimiExercise | null =>
  (id ? library.find((e) => e.id === id) ?? null : null)

/** A readable name for a progression/regression id: the library's name if we have it, otherwise the id made readable ("front-squat" -> "Front squat"). */
export function mimiLabel(id: string | null, library: MimiExercise[] = MIMI_EXERCISES): string | null {
  if (!id) return null
  const hit = mimiById(id, library)
  if (hit) return hit.name
  const s = id.replace(/[-_]+/g, ' ').trim()
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : null
}
