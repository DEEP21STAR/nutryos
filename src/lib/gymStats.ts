import { bestByExercise, epley1RM, normName, sessionVolume, type StrengthSession } from '@/lib/strength'

/** Pure helpers for the "My gym" panel. Everything is derived from the local strength sessions: nothing is sent anywhere. */

/** Local Monday (00:00) of the week containing `d` (weeks run Monday to Sunday, like NZ calendars). */
export function weekStart(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7))
  return x
}

const finished = (s: StrengthSession[]) => s.filter((x) => x.endedAt)

/** Finished sessions that started in the week containing `now`. */
export function sessionsThisWeek(sessions: StrengthSession[], now = new Date()): number {
  const from = weekStart(now).getTime()
  return finished(sessions).filter((s) => Date.parse(s.startedAt) >= from && Date.parse(s.startedAt) < from + 7 * 864e5).length
}

/** Total volume (kg) for each of the last `weeks` weeks, oldest first, ending with the current week. */
export function weeklyVolume(sessions: StrengthSession[], weeks = 8, now = new Date()): number[] {
  const start = weekStart(now).getTime()
  const out = new Array<number>(weeks).fill(0)
  for (const s of finished(sessions)) {
    const t = Date.parse(s.startedAt)
    const idx = weeks - 1 - Math.round((start - weekStart(new Date(t)).getTime()) / (7 * 864e5))
    if (idx >= 0 && idx < weeks) out[idx] += sessionVolume(s)
  }
  return out.map((v) => Math.round(v))
}

/** Consecutive weeks (ending this week, or last week if this week has none yet) with at least one finished session. */
export function weekStreak(sessions: StrengthSession[], now = new Date()): number {
  const weeks = new Set(finished(sessions).map((s) => weekStart(new Date(s.startedAt)).getTime()))
  let cur = weekStart(now).getTime()
  if (!weeks.has(cur)) cur -= 7 * 864e5
  let n = 0
  while (weeks.has(cur)) { n++; cur = weekStart(new Date(cur - 864e5)).getTime() }
  return n
}

export interface BoardRow { name: string; best1RM: number; heaviestKg: number }

/** The strongest exercises by estimated one-rep max, best first. */
export function prBoard(sessions: StrengthSession[], limit = 5): BoardRow[] {
  return Object.entries(bestByExercise(finished(sessions)))
    .map(([name, b]) => ({ name, best1RM: Math.round(b.best1RM), heaviestKg: b.heaviestKg }))
    .filter((r) => r.best1RM > 0)
    .sort((a, b) => b.best1RM - a.best1RM)
    .slice(0, limit)
}

/** Starter splits Deep can add in one tap. Names match the exercise library so "How to" links resolve. */
export const STARTER_SPLITS: { name: string; exercises: string[] }[] = [
  { name: 'Push', exercises: ['Bench Press', 'Overhead Press', 'Incline Dumbbell Press', 'Lateral Raise', 'Triceps Pushdown'] },
  { name: 'Pull', exercises: ['Deadlift', 'Barbell Row', 'Lat Pulldown', 'Face Pull', 'Barbell Curl'] },
  { name: 'Legs', exercises: ['Squat', 'Romanian Deadlift', 'Leg Press', 'Leg Curl', 'Calf Raise'] },
  { name: 'Full body', exercises: ['Squat', 'Bench Press', 'Barbell Row', 'Overhead Press', 'Plank'] },
]

export const WEEK_GOAL_KEY = 'nutryos-gym-goal-v1'
export function loadWeekGoal(): number {
  try { const n = parseInt(localStorage.getItem(WEEK_GOAL_KEY) ?? '', 10); return n >= 1 && n <= 7 ? n : 3 } catch { return 3 }
}
export function saveWeekGoal(n: number): void { try { localStorage.setItem(WEEK_GOAL_KEY, String(Math.min(7, Math.max(1, Math.round(n))))) } catch { /* private window: it simply resets */ } }

/** Link to the Mimi exercise library search for a movement (the name is the only thing sent, and only if the user taps it). */
export function howToUrl(name: string): string {
  return 'https://mimi.whetudigital.co.nz/exercises?q=' + encodeURIComponent(name)
}

/** Which routine to train next: the one after the routine your last finished session most resembled (by shared exercises), wrapping round. Null with no routines. */
export function nextRoutine(sessions: StrengthSession[], routines: { id: string; name: string; exercises: string[] }[]): { id: string; name: string; exercises: string[] } | null {
  routines = routines.filter((r) => r.exercises.length > 0)
  if (!routines.length) return null
  const last = finished(sessions).sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))[0]
  if (!last) return routines[0]
  const done = new Set(last.exercises.filter((e) => e.sets.length).map((e) => e.name.trim().toLowerCase()))
  let bestIdx = -1, bestScore = 0
  routines.forEach((r, i) => {
    const names = r.exercises.map((x) => x.trim().toLowerCase())
    const hit = names.filter((n) => done.has(n)).length
    const score = hit / Math.max(1, new Set([...names, ...done]).size)
    if (score > bestScore) { bestScore = score; bestIdx = i }
  })
  return bestIdx < 0 || bestScore < 0.34 ? routines[0] : routines[(bestIdx + 1) % routines.length]
}

export interface LiftPoint { at: string; best1RM: number }
/** Best estimated 1RM per finished session for one lift (case-insensitive name), oldest first, last `limit` sessions. */
export function liftSeries(sessions: StrengthSession[], name: string, limit = 12): LiftPoint[] {
  const key = normName(name).toLowerCase()
  const out: LiftPoint[] = []
  for (const s of finished(sessions).sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt))) {
    let best = 0
    for (const e of s.exercises) if (normName(e.name).toLowerCase() === key) for (const set of e.sets) best = Math.max(best, epley1RM(set.weightKg, set.reps))
    if (best > 0) out.push({ at: s.startedAt, best1RM: Math.round(best) })
  }
  return out.slice(-limit)
}
