import { bestByExercise, epley1RM, normName, notifyGymChange, sessionMinutes, sessionSetCount, sessionVolume, type StrengthSession } from '@/lib/strength'
import { liftPattern, type LiftPattern } from '@/lib/liftPattern'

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
  if (!weeks.has(cur)) cur = weekStart(new Date(cur - 864e5)).getTime() // not -7 days: a clock change makes that miss Monday 00:00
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

// ── Weekly plan: which routine on which weekday ────────────────────────────────────────────────
export const WEEK_PLAN_KEY = 'nutryos-gym-plan-v1'
/** Index 0 = Monday … 6 = Sunday. Each entry is a routine id, or null for a rest day. */
export type WeekPlan = (string | null)[]
export const EMPTY_PLAN: WeekPlan = [null, null, null, null, null, null, null]

export function loadWeekPlan(): WeekPlan {
  try {
    const raw = JSON.parse(localStorage.getItem(WEEK_PLAN_KEY) ?? 'null')
    if (Array.isArray(raw) && raw.length === 7) return raw.map((x) => (typeof x === 'string' && x ? x : null))
  } catch { /* unreadable: start empty */ }
  return [...EMPTY_PLAN]
}
export const WEEK_PLAN_AT_KEY = 'nutryos-gym-plan-at-v1'
/** When the plan was last edited on this device (ISO), so the cloud merge can keep the newest edit. */
export function loadWeekPlanAt(): string {
  try { return localStorage.getItem(WEEK_PLAN_AT_KEY) ?? '' } catch { return '' }
}
export function saveWeekPlan(p: WeekPlan, at: string = new Date().toISOString()): boolean {
  try { localStorage.setItem(WEEK_PLAN_KEY, JSON.stringify(p)); localStorage.setItem(WEEK_PLAN_AT_KEY, at); notifyGymChange(); return true } catch { return false }
}
/** Monday-first weekday index for a date (Mon = 0 … Sun = 6), in the device's local time. */
export function weekdayIndex(d: Date): number { return (d.getDay() + 6) % 7 }

/** Cycle a day through: rest -> routine 1 -> routine 2 … -> rest. A routine that was deleted counts as rest. */
export function cycleDay(plan: WeekPlan, day: number, routines: { id: string }[]): WeekPlan {
  const next = [...plan]
  const ids = routines.map((r) => r.id)
  const at = plan[day] ? ids.indexOf(plan[day] as string) : -1
  const i = at + 1
  next[day] = i >= 0 && i < ids.length ? ids[i] : null
  return next
}

/** Today's planned routine, or null on a rest day / unplanned day / deleted routine. */
export function todaysRoutine<R extends { id: string }>(plan: WeekPlan, routines: R[], now: Date): R | null {
  const id = plan[weekdayIndex(now)]
  return (id && routines.find((r) => r.id === id)) || null
}

/**
 * What to try next on a lift, from last time's sets. Double progression, a common rule of thumb and NOT a prescription:
 * when every set at the heaviest weight reached the top of the rep range, add a small step; otherwise keep the weight and
 * chase one more rep. Returns null when there is no history, or the last sets are not usable.
 */
export function progressionHint(lastSets: { weightKg: number; reps: number }[] | null, topReps = 10): { text: string; weightKg: number } | null {
  const sets = (lastSets ?? []).filter((s) => s.weightKg > 0 && s.reps > 0)
  if (!sets.length) return null
  const top = Math.max(...sets.map((s) => s.weightKg))
  const atTop = sets.filter((s) => s.weightKg === top)
  const minReps = Math.min(...atTop.map((s) => s.reps))
  const fmt = (n: number) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100))
  if (minReps >= topReps) {
    const step = top >= 60 ? 2.5 : top >= 20 ? 1.25 : 0.5
    const w = Math.round((top + step) * 100) / 100
    return { weightKg: w, text: `You hit ${minReps} reps at ${fmt(top)} kg. Try ${fmt(w)} kg.` }
  }
  return { weightKg: top, text: `Stay at ${fmt(top)} kg and aim for ${minReps + 1} reps on every set.` }
}

// ── Training dashboard (Progress tab) ───────────────────────────────────────────────────────────
export interface TrainingTotals { sessions: number; sets: number; volumeKg: number; minutes: number }
/** Totals over the last `weeks` weeks (this week included) from finished sessions. */
export function trainingTotals(sessions: StrengthSession[], weeks = 4, now = new Date()): TrainingTotals {
  const from = weekStart(now).getTime() - (weeks - 1) * 7 * 864e5
  const t: TrainingTotals = { sessions: 0, sets: 0, volumeKg: 0, minutes: 0 }
  for (const s of finished(sessions)) {
    if (Date.parse(s.startedAt) < from) continue
    t.sessions++; t.sets += sessionSetCount(s); t.volumeKg += sessionVolume(s); t.minutes += sessionMinutes(s)
  }
  return { ...t, volumeKg: Math.round(t.volumeKg) }
}

/** Sessions per day for the last `weeks` weeks as [week][Mon..Sun], oldest week first. Days after today are null. */
export function activityGrid(sessions: StrengthSession[], weeks = 12, now = new Date()): (number | null)[][] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const first = weekStart(now).getTime() - (weeks - 1) * 7 * 864e5
  const grid: (number | null)[][] = Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => (first + (w * 7 + d) * 864e5 > today ? null : 0)))
  for (const s of finished(sessions)) {
    const d = new Date(s.startedAt)
    const day = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - first) / 864e5)
    if (day < 0 || day >= weeks * 7) continue
    const cell = grid[Math.floor(day / 7)][day % 7]
    if (cell !== null) grid[Math.floor(day / 7)][day % 7] = cell + 1
  }
  return grid
}

/** Sets per movement pattern over the last `days` days. The pattern comes from the exercise name, so it is a guess. */
export function patternSets(sessions: StrengthSession[], days = 28, now = new Date()): Record<LiftPattern, number> {
  const out: Record<LiftPattern, number> = { squat: 0, deadlift: 0, bench: 0, press: 0, row: 0, curl: 0 }
  const from = now.getTime() - days * 864e5
  for (const s of finished(sessions)) {
    if (Date.parse(s.startedAt) < from) continue
    for (const e of s.exercises) out[liftPattern(e.name)] += e.sets.length
  }
  return out
}

// ── Personal bests (Training tab) ───────────────────────────────────────────────────────────────
export interface PersonalBest { name: string; best1RM: number; best1RMAt: string; heaviestKg: number; heaviestAt: string; sessions: number }

/** Per exercise: the best estimated one-rep max and the heaviest set, each with the day it happened, strongest first. */
export function personalBests(sessions: StrengthSession[]): PersonalBest[] {
  const map = new Map<string, PersonalBest>()
  for (const s of finished(sessions).sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt))) {
    const seenHere = new Set<string>()
    for (const e of s.exercises) {
      if (e.sets.length === 0) continue
      const key = normName(e.name).toLowerCase()
      let pb = map.get(key)
      if (!pb) { pb = { name: normName(e.name), best1RM: 0, best1RMAt: '', heaviestKg: 0, heaviestAt: '', sessions: 0 }; map.set(key, pb) }
      if (!seenHere.has(key)) { pb.sessions++; seenHere.add(key) }
      for (const set of e.sets) {
        const est = epley1RM(set.weightKg, set.reps)
        const est1 = Math.round(est * 10) / 10 // compare like with like, or repeating a best would move its date
        if (est1 > pb.best1RM) { pb.best1RM = est1; pb.best1RMAt = s.startedAt }
        if (set.weightKg > pb.heaviestKg) { pb.heaviestKg = set.weightKg; pb.heaviestAt = s.startedAt }
      }
    }
  }
  return [...map.values()].filter((p) => p.best1RM > 0).sort((a, b) => b.best1RM - a.best1RM)
}
