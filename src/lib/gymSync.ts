import { supabase } from '@/lib/supabase'
import {
  loadSessions, saveSessions, loadRoutines, saveRoutines, loadTombs, saveTombs, GYM_CHANGE_EVENT,
  type StrengthSession, type Routine, type GymTombs,
} from '@/lib/strength'
import { loadWeekPlan, loadWeekPlanAt, saveWeekPlan, EMPTY_PLAN, type WeekPlan } from '@/lib/gymStats'

/**
 * Cloud backup for gym data. Local-first: the app always works from this device's storage, and this
 * module merges that with one `gym_state` row per user. A merge never loses a session: sessions and
 * routines are unioned by id, things the user deleted stay deleted (tombstones), and the weekly plan
 * keeps whichever edit is newer. If the table has not been created yet the app says so and carries on.
 */

export interface GymBlob {
  sessions: StrengthSession[]
  routines: Routine[]
  plan: WeekPlan
  planAt: string // ISO of the last plan edit, '' if never
  tombs: GymTombs
}

const setCount = (s: StrengthSession) => s.exercises.reduce((n, e) => n + e.sets.length, 0)

/** Newest edit wins (so a deleted set stays deleted). Without edit times: more sets, then the finished one, then the local one. */
function pickSession(local: StrengthSession, remote: StrengthSession): StrengthSession {
  const la = Date.parse(local.editedAt ?? '') || 0, ra = Date.parse(remote.editedAt ?? '') || 0
  if (la !== ra) return la > ra ? local : remote
  const a = setCount(local), b = setCount(remote)
  if (a !== b) return a > b ? local : remote
  if (!!local.endedAt !== !!remote.endedAt) return local.endedAt ? local : remote
  return local
}

export function mergeGym(local: GymBlob, remote: GymBlob | null): GymBlob {
  if (!remote) return local
  const tombs: GymTombs = {
    sessions: { ...remote.tombs.sessions, ...local.tombs.sessions },
    routines: { ...remote.tombs.routines, ...local.tombs.routines },
  }
  const sessionMap = new Map<string, StrengthSession>()
  for (const s of remote.sessions) sessionMap.set(s.id, s)
  for (const s of local.sessions) {
    const other = sessionMap.get(s.id)
    sessionMap.set(s.id, other ? pickSession(s, other) : s)
  }
  const sessions = [...sessionMap.values()]
    .filter((s) => !(s.id in tombs.sessions))
    .sort((x, y) => Date.parse(x.startedAt) - Date.parse(y.startedAt))
  const routineMap = new Map<string, Routine>()
  for (const r of remote.routines) routineMap.set(r.id, r)
  for (const r of local.routines) routineMap.set(r.id, r)
  const routines = [...routineMap.values()].filter((r) => !(r.id in tombs.routines))
  const remoteNewer = Date.parse(remote.planAt || '') > Date.parse(local.planAt || '')
  const plan = remoteNewer ? remote.plan : local.plan
  const planAt = remoteNewer ? remote.planAt : local.planAt
  return { sessions, routines, plan, planAt, tombs }
}

export function readLocalGym(userId: string): GymBlob {
  return {
    sessions: loadSessions(userId), routines: loadRoutines(userId),
    plan: loadWeekPlan(), planAt: loadWeekPlanAt(), tombs: loadTombs(userId),
  }
}

export type GymSyncStatus = 'idle' | 'synced' | 'local-only' | 'error'
export const GYM_SYNC_STATUS_EVENT = 'nutryos-gym-sync-status'
let status: GymSyncStatus = 'idle'
export function gymSyncStatus(): GymSyncStatus { return status }
function setStatus(s: GymSyncStatus) {
  if (s === status) return
  status = s
  try { window.dispatchEvent(new Event(GYM_SYNC_STATUS_EVENT)) } catch { /* no window (tests) */ }
}

let applying = false // true while a merge is being written to this device, so it does not trigger another upload

function writeLocal(userId: string, b: GymBlob) {
  applying = true
  try {
    saveTombs(userId, b.tombs)
    saveSessions(userId, b.sessions)
    saveRoutines(userId, b.routines)
    saveWeekPlan(b.plan, b.planAt)
  } finally { applying = false }
}

interface Row { sessions: unknown; routines: unknown; plan: unknown; plan_at: string | null; tombs: unknown }
const isMissingTable = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === 'PGRST205' || e.code === '42P01' || /could not find the table|does not exist/i.test(e.message ?? ''))

function rowToBlob(r: Row): GymBlob {
  const arr = (x: unknown) => (Array.isArray(x) ? x : [])
  const t = (r.tombs && typeof r.tombs === 'object' ? r.tombs : {}) as Partial<GymTombs>
  const plan = arr(r.plan)
  return {
    sessions: arr(r.sessions).filter((s): s is StrengthSession => s && typeof s.id === 'string' && Array.isArray(s.exercises)),
    routines: arr(r.routines).filter((x): x is Routine => x && typeof x.id === 'string' && Array.isArray(x.exercises)),
    plan: plan.length === 7 ? plan.map((x) => (typeof x === 'string' && x ? x : null)) : [...EMPTY_PLAN],
    planAt: r.plan_at ?? '',
    tombs: { sessions: t.sessions ?? {}, routines: t.routines ?? {} },
  }
}

let inFlight: Promise<GymSyncStatus> | null = null
let queued: Promise<GymSyncStatus> | null = null

/** Pull, merge, write back to this device, then upload the merged result. Safe to call often. */
export function syncGymNow(userId: string): Promise<GymSyncStatus> {
  // A change made while an upload is running is not in that upload: run once more straight after it.
  if (inFlight) return (queued ??= inFlight.then(() => { queued = null; return syncGymNow(userId) }))
  inFlight = (async (): Promise<GymSyncStatus> => {
    try {
      const { data, error } = await supabase.from('gym_state').select('*').eq('user_id', userId).maybeSingle()
      if (isMissingTable(error)) { setStatus('local-only'); return status }
      if (error) { setStatus('error'); return status }
      const merged = mergeGym(readLocalGym(userId), data ? rowToBlob(data as Row) : null)
      writeLocal(userId, merged)
      const up = await supabase.from('gym_state').upsert({
        user_id: userId, sessions: merged.sessions, routines: merged.routines, plan: merged.plan,
        plan_at: merged.planAt || null, tombs: merged.tombs, updated_at: new Date().toISOString(),
      })
      if (isMissingTable(up.error)) { setStatus('local-only'); return status }
      setStatus(up.error ? 'error' : 'synced')
      return status
    } catch {
      setStatus('error') // offline or blocked: the device copy is untouched and the next change retries
      return status
    } finally { inFlight = null }
  })()
  return inFlight
}

/** Start syncing for a signed-in user: once now, after every gym change, and when the app comes back to the front. */
export function startGymSync(userId: string): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const later = () => { clearTimeout(timer); timer = setTimeout(() => { void syncGymNow(userId) }, 1500) }
  const onChange = () => { if (!applying) later() }
  const onVisible = () => { if (document.visibilityState === 'visible') later() }
  window.addEventListener(GYM_CHANGE_EVENT, onChange)
  document.addEventListener('visibilitychange', onVisible)
  void syncGymNow(userId)
  // Ask the browser not to evict this site's storage. Chromium decides silently; Firefox would show a permission prompt (and stalled startup in tests), so it is skipped there.
  try { if (!/Firefox\//.test(navigator.userAgent)) void navigator.storage?.persist?.() } catch { /* not supported: the browser decides */ }
  return () => {
    clearTimeout(timer)
    window.removeEventListener(GYM_CHANGE_EVENT, onChange)
    document.removeEventListener('visibilitychange', onVisible)
  }
}
