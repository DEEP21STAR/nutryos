/**
 * Weight entries kept on this device. Used when the database's weight table has not been set up
 * (so logging weight works from day one instead of showing a "run this SQL" notice), and to keep
 * any entry made while it was missing. Per-user, localStorage, nothing sent anywhere; included in
 * the backup export. Entries from the database and from here are merged for charts and summaries.
 */
import type { WeightLog } from '@/lib/weightRepo'

export const MIN_KG = 20
export const MAX_KG = 400

export function validWeightKg(kg: number): boolean {
  return Number.isFinite(kg) && kg >= MIN_KG && kg <= MAX_KG
}

const key = (userId: string) => `nutryos_weight_v1_${userId}`

export function loadLocalWeights(userId: string): WeightLog[] {
  try {
    const raw = localStorage.getItem(key(userId))
    if (!raw) return []
    const data = JSON.parse(raw)
    if (!Array.isArray(data)) return []
    return data.filter(
      (w): w is WeightLog => w && typeof w.id === 'string' && validWeightKg(w.weightKg) && Number.isFinite(Date.parse(w.loggedAt)),
    )
  } catch {
    return []
  }
}

export function saveLocalWeights(userId: string, list: WeightLog[]): boolean {
  try {
    localStorage.setItem(key(userId), JSON.stringify(list))
    return true
  } catch {
    return false
  }
}

/** Adds one entry and returns it (or null when the weight is not plausible or storage failed). */
export function addLocalWeight(userId: string, weightKg: number, now = new Date()): WeightLog | null {
  if (!validWeightKg(weightKg)) return null
  const entry: WeightLog = {
    id: `lw${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
    weightKg: Math.round(weightKg * 10) / 10,
    loggedAt: now.toISOString(),
  }
  return saveLocalWeights(userId, [...loadLocalWeights(userId), entry]) ? entry : null
}

/** Database entries plus device-only ones, oldest first; an entry with the same id appears once. */
export function mergeWeights(remote: WeightLog[], local: WeightLog[]): WeightLog[] {
  const seen = new Set(remote.map((w) => w.id))
  return [...remote, ...local.filter((w) => !seen.has(w.id))].sort((a, b) => Date.parse(a.loggedAt) - Date.parse(b.loggedAt))
}

export function localWeightsSince(userId: string, sinceISO: string): WeightLog[] {
  const since = Date.parse(sinceISO)
  return loadLocalWeights(userId).filter((w) => Date.parse(w.loggedAt) >= since)
}
