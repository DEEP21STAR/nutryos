/**
 * Strength log (sets x reps x weight) -- the "real exercise-set tracker" that workouts.ts left
 * out on purpose. Local-first: sessions live in this browser's localStorage under a per-user key,
 * so it needs no database change and nothing about a workout leaves the device. Original code and
 * original exercise names (written for NUTRYOS; no code, text or images taken from other trackers).
 *
 * Estimated one-rep max uses the Epley formula: 1RM = weight x (1 + reps / 30), and equals the
 * weight itself for a single rep. It is an estimate, labelled as one wherever it is shown.
 */

export interface StrengthSet {
  weightKg: number
  reps: number
  at: string // ISO time the set was logged
}

export interface StrengthExerciseLog {
  name: string
  sets: StrengthSet[]
}

export interface StrengthSession {
  id: string
  startedAt: string
  endedAt?: string // set when the session is finished
  editedAt?: string // last change on any device, so the cloud merge keeps the newest version (missing on older sessions)
  exercises: StrengthExerciseLog[]
  plan?: string[] // exercises planned from a routine, shown as "up next" until each has a set
}

/** A saved routine: a name and an ordered list of exercise names (no weights: those come from "last time"). */
export interface Routine {
  id: string
  name: string
  exercises: string[]
  createdAt: string
}

export const MAX_WEIGHT_KG = 1000
export const MAX_REPS = 100

/** Common exercises, plain names (a starting list for suggestions; anyone can type their own). */
export const EXERCISES: string[] = [
  'Back squat', 'Front squat', 'Goblet squat', 'Leg press', 'Lunge', 'Bulgarian split squat', 'Romanian deadlift',
  'Deadlift', 'Sumo deadlift', 'Hip thrust', 'Leg curl', 'Leg extension', 'Calf raise',
  'Bench press', 'Incline bench press', 'Dumbbell bench press', 'Overhead press', 'Dumbbell shoulder press',
  'Push-up', 'Chest fly', 'Cable fly', 'Dip', 'Triceps pushdown', 'Skull crusher', 'Lateral raise',
  'Pull-up', 'Chin-up', 'Lat pulldown', 'Barbell row', 'Dumbbell row', 'Seated cable row', 'T-bar row',
  'Face pull', 'Rear delt fly', 'Barbell curl', 'Dumbbell curl', 'Hammer curl', 'Preacher curl',
  'Plank', 'Hanging leg raise', 'Cable crunch', 'Ab wheel', 'Russian twist',
  'Farmer carry', 'Kettlebell swing', 'Clean', 'Snatch', 'Push press', 'Thruster', 'Box jump',
  'Shrug', 'Good morning', 'Step-up', 'Glute bridge', 'Back extension', 'Machine chest press', 'Smith machine squat',
]

export function normName(name: string): string {
  return name.trim().replace(/\s+/g, ' ')
}

function sameName(a: string, b: string): boolean {
  return normName(a).toLowerCase() === normName(b).toLowerCase()
}

/** A set is valid when weight is 0..MAX (0 = bodyweight) and reps is a whole number 1..MAX. */
export function validSet(weightKg: number, reps: number): boolean {
  return (
    Number.isFinite(weightKg) && weightKg >= 0 && weightKg <= MAX_WEIGHT_KG &&
    Number.isInteger(reps) && reps >= 1 && reps <= MAX_REPS
  )
}

/** Epley estimated one-rep max. */
export function epley1RM(weightKg: number, reps: number): number {
  if (reps <= 1) return weightKg
  return weightKg * (1 + reps / 30)
}

export function setVolume(s: StrengthSet): number {
  return s.weightKg * s.reps
}

export function sessionVolume(session: StrengthSession): number {
  return session.exercises.reduce((n, e) => n + e.sets.reduce((m, s) => m + setVolume(s), 0), 0)
}

export function sessionSetCount(session: StrengthSession): number {
  return session.exercises.reduce((n, e) => n + e.sets.length, 0)
}

export function sessionMinutes(session: StrengthSession): number {
  const end = session.endedAt ? Date.parse(session.endedAt) : Date.now()
  return Math.max(0, Math.round((end - Date.parse(session.startedAt)) / 60000))
}

export interface ExerciseBest {
  best1RM: number
  heaviestKg: number
}

/** Best numbers per exercise (lower-case name) over the given sessions. */
export function bestByExercise(sessions: StrengthSession[], excludeId?: string): Record<string, ExerciseBest> {
  const out: Record<string, ExerciseBest> = {}
  for (const s of sessions) {
    if (s.id === excludeId) continue
    for (const e of s.exercises) {
      const k = normName(e.name).toLowerCase()
      for (const set of e.sets) {
        const cur = out[k] ?? { best1RM: 0, heaviestKg: 0 }
        cur.best1RM = Math.max(cur.best1RM, epley1RM(set.weightKg, set.reps))
        cur.heaviestKg = Math.max(cur.heaviestKg, set.weightKg)
        out[k] = cur
      }
    }
  }
  return out
}

/** The sets from the most recent FINISHED session that included this exercise ("last time"). */
export function lastTimeSets(sessions: StrengthSession[], exercise: string, excludeId?: string): StrengthSet[] | null {
  const done = sessions
    .filter((s) => s.id !== excludeId && s.endedAt)
    .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))
  for (const s of done) {
    const e = s.exercises.find((x) => sameName(x.name, exercise))
    if (e && e.sets.length > 0) return e.sets
  }
  return null
}

export interface PersonalRecord {
  exercise: string
  kind: 'estimated 1RM' | 'heaviest set'
  value: number
}

/**
 * Records set in this session compared with all OTHER sessions. A first-ever exercise has nothing
 * to beat, so it is not called a record (no "PR" just for trying something new).
 */
export function detectPRs(session: StrengthSession, all: StrengthSession[]): PersonalRecord[] {
  const prior = bestByExercise(all, session.id)
  const prs: PersonalRecord[] = []
  for (const e of session.exercises) {
    const before = prior[normName(e.name).toLowerCase()]
    if (!before || e.sets.length === 0) continue
    const top1 = Math.max(...e.sets.map((s) => epley1RM(s.weightKg, s.reps)))
    const topW = Math.max(...e.sets.map((s) => s.weightKg))
    if (top1 > before.best1RM + 1e-9) prs.push({ exercise: normName(e.name), kind: 'estimated 1RM', value: Math.round(top1 * 10) / 10 })
    if (topW > before.heaviestKg + 1e-9) prs.push({ exercise: normName(e.name), kind: 'heaviest set', value: topW })
  }
  return prs
}

/** Keep one spelling per exercise: the user's earlier spelling, else the built-in list's, else what was typed. */
export function canonicalName(name: string, sessions: StrengthSession[]): string {
  const n = normName(name)
  const k = n.toLowerCase()
  for (const s of [...sessions].sort((x, y) => Date.parse(y.startedAt) - Date.parse(x.startedAt))) {
    const hit = s.exercises.find((e) => normName(e.name).toLowerCase() === k)
    if (hit) return normName(hit.name)
  }
  return EXERCISES.find((e) => e.toLowerCase() === k) ?? n
}

/** Suggestions: the user's own exercises first (most recent), then the built-in list; filtered by the query. */
export function suggestExercises(query: string, sessions: StrengthSession[], limit = 8): string[] {
  const q = normName(query).toLowerCase()
  const seen = new Set<string>()
  const mine: string[] = []
  for (const s of [...sessions].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))) {
    for (const e of s.exercises) {
      const k = normName(e.name).toLowerCase()
      if (!seen.has(k)) { seen.add(k); mine.push(normName(e.name)) }
    }
  }
  const rest = EXERCISES.filter((n) => !seen.has(n.toLowerCase()))
  return [...mine, ...rest].filter((n) => q === '' || n.toLowerCase().includes(q)).slice(0, limit)
}

// ---------------------------------------------------------------- storage (per-user, this device)

const key = (userId: string) => `nutryos_strength_v1_${userId}`

export function loadSessions(userId: string): StrengthSession[] {
  try {
    const raw = localStorage.getItem(key(userId))
    if (!raw) return []
    const data = JSON.parse(raw)
    if (!Array.isArray(data)) return []
    return data.filter(
      (s): s is StrengthSession =>
        s && typeof s.id === 'string' && typeof s.startedAt === 'string' && Array.isArray(s.exercises),
    )
  } catch {
    return []
  }
}

/** Tells other parts of the page (the Today workout strip) that sessions, routines or the weekly plan changed. */
export const GYM_CHANGE_EVENT = 'nutryos-gym-change'
/** Asks the strength log to start (or resume) today's workout. The Today card sends it; the log opens the session. */
export const START_WORKOUT_EVENT = 'nutryos-start-workout'
export function requestStartWorkout(): void {
  try { window.dispatchEvent(new Event(START_WORKOUT_EVENT)) } catch { /* no window (tests) */ }
}
export function notifyGymChange(): void {
  try { window.dispatchEvent(new Event(GYM_CHANGE_EVENT)) } catch { /* no window (tests): nothing is listening */ }
}

/**
 * Removed ids are remembered ("tombstones") so a deleted session or routine is not brought back by the
 * cloud merge from another device. Capped so the list cannot grow without bound.
 */
export interface GymTombs { sessions: Record<string, string>; routines: Record<string, string> }
const tkey = (userId: string) => `nutryos_gym_tombs_v1_${userId}`
const MAX_TOMBS = 500
export function loadTombs(userId: string): GymTombs {
  try {
    const raw = JSON.parse(localStorage.getItem(tkey(userId)) ?? 'null')
    const ok = (o: unknown): Record<string, string> => (o && typeof o === 'object' ? (o as Record<string, string>) : {})
    return { sessions: ok(raw?.sessions), routines: ok(raw?.routines) }
  } catch { return { sessions: {}, routines: {} } }
}
export function saveTombs(userId: string, tombs: GymTombs): void {
  const cap = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).sort((a, b) => b[1].localeCompare(a[1])).slice(0, MAX_TOMBS))
  try { localStorage.setItem(tkey(userId), JSON.stringify({ sessions: cap(tombs.sessions), routines: cap(tombs.routines) })) } catch { /* full or blocked: the removal just may not stick across devices */ }
}
function recordRemovals(userId: string, kind: 'sessions' | 'routines', before: { id: string }[], after: { id: string }[]): void {
  const keep = new Set(after.map((x) => x.id))
  const gone = before.filter((x) => !keep.has(x.id))
  if (gone.length === 0) return
  const tombs = loadTombs(userId)
  const now = new Date().toISOString()
  for (const g of gone) tombs[kind][g.id] = now
  saveTombs(userId, tombs)
}

export function saveSessions(userId: string, sessions: StrengthSession[]): boolean {
  try {
    recordRemovals(userId, 'sessions', loadSessions(userId), sessions)
    localStorage.setItem(key(userId), JSON.stringify(sessions))
    notifyGymChange()
    return true
  } catch {
    return false // storage full or blocked: the caller shows that the session was NOT saved
  }
}

export function newSession(now = new Date(), plan?: string[]): StrengthSession {
  const s: StrengthSession = { id: `s${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 6)}`, startedAt: now.toISOString(), exercises: [] }
  return plan && plan.length > 0 ? { ...s, plan: plan.map(normName).filter(Boolean) } : s
}

/** Planned exercises that have no set yet, in routine order. */
export function upNext(session: StrengthSession): string[] {
  const logged = new Set(session.exercises.filter((e) => e.sets.length > 0).map((e) => normName(e.name).toLowerCase()))
  return (session.plan ?? []).filter((n) => !logged.has(n.toLowerCase()))
}

// ---------------------------------------------------------------- routines (per-user, this device)

const rkey = (userId: string) => `nutryos_strength_routines_v1_${userId}`
export const MAX_ROUTINES = 12

export function loadRoutines(userId: string): Routine[] {
  try {
    const raw = localStorage.getItem(rkey(userId))
    if (!raw) return []
    const data = JSON.parse(raw)
    if (!Array.isArray(data)) return []
    return data.filter(
      (r): r is Routine => r && typeof r.id === 'string' && typeof r.name === 'string' && Array.isArray(r.exercises) && r.exercises.every((x: unknown) => typeof x === 'string'),
    )
  } catch {
    return []
  }
}

export function saveRoutines(userId: string, routines: Routine[]): boolean {
  try {
    recordRemovals(userId, 'routines', loadRoutines(userId), routines)
    localStorage.setItem(rkey(userId), JSON.stringify(routines))
    notifyGymChange()
    return true
  } catch {
    return false
  }
}

/** A routine from a finished (or any) session: its exercises in the order they were first logged. Null if there is nothing to save or no name. */
export function routineFromSession(session: StrengthSession, name: string, now = new Date()): Routine | null {
  const n = normName(name)
  const exercises = session.exercises.filter((e) => e.sets.length > 0).map((e) => normName(e.name))
  if (!n || exercises.length === 0) return null
  return { id: `r${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 5)}`, name: n.slice(0, 40), exercises, createdAt: now.toISOString() }
}

/** Add a routine, replacing one with the same name (case-insensitive) and keeping at most MAX_ROUTINES (newest kept). */
export function upsertRoutine(routines: Routine[], r: Routine): Routine[] {
  const rest = routines.filter((x) => normName(x.name).toLowerCase() !== normName(r.name).toLowerCase())
  return [...rest, r].slice(-MAX_ROUTINES)
}

export function addSet(session: StrengthSession, exercise: string, weightKg: number, reps: number, now = new Date()): StrengthSession {
  const name = normName(exercise)
  if (!name || !validSet(weightKg, reps)) return session
  const exercises = session.exercises.map((e) => ({ ...e, sets: [...e.sets] }))
  let target = exercises.find((e) => sameName(e.name, name))
  if (!target) { target = { name, sets: [] }; exercises.push(target) }
  target.sets.push({ weightKg, reps, at: now.toISOString() })
  return { ...session, exercises }
}

export function removeSet(session: StrengthSession, exercise: string, index: number): StrengthSession {
  const exercises = session.exercises
    .map((e) => (sameName(e.name, exercise) ? { ...e, sets: e.sets.filter((_, i) => i !== index) } : e))
    .filter((e) => e.sets.length > 0 || !sameName(e.name, exercise))
  return { ...session, exercises }
}

/** Changes the weight and reps of one logged set (keeps when it was logged). Returns the session unchanged if the numbers are not valid. */
export function updateSet(session: StrengthSession, exercise: string, index: number, weightKg: number, reps: number): StrengthSession {
  if (!validSet(weightKg, reps)) return session
  const exercises = session.exercises.map((e) =>
    sameName(e.name, exercise) ? { ...e, sets: e.sets.map((s, i) => (i === index ? { ...s, weightKg, reps } : s)) } : e,
  )
  return { ...session, exercises }
}

/** Stamps a change made by the user, so a deleted or corrected set is not undone by an older copy in the cloud. */
export function touchSession(session: StrengthSession, now = new Date()): StrengthSession {
  return { ...session, editedAt: now.toISOString() }
}

export function finishSession(session: StrengthSession, now = new Date()): StrengthSession {
  return { ...session, endedAt: now.toISOString() }
}
