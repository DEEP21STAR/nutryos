/**
 * Body trends: summary numbers over the existing weight log, plus tape measurements. Measurements
 * are local-first (this browser's localStorage, per user, no database change, nothing sent
 * anywhere) and travel in the NUTRYOS backup export. Original code; the numbers are plain means
 * and differences, labelled as such.
 */

export interface WeightPoint {
  weightKg: number
  loggedAt: string // ISO timestamp
}

const DAY = 86_400_000

export interface WeightSummary {
  latestKg: number
  weekAvgKg: number | null // mean of the logs in the last 7 days
  prevWeekAvgKg: number | null // mean of the logs in the 7 days before that
  weekChangeKg: number | null // weekAvg - prevWeekAvg (only when both weeks have logs)
  monthChangeKg: number | null // latest minus the log nearest to 30 days ago (within 25 to 35 days back)
  count: number
}

function mean(xs: number[]): number | null {
  return xs.length === 0 ? null : xs.reduce((a, b) => a + b, 0) / xs.length
}

const r1 = (n: number) => Math.round(n * 10) / 10

export function weightSummary(logs: WeightPoint[], now = new Date()): WeightSummary | null {
  const pts = logs
    .map((l) => ({ t: Date.parse(l.loggedAt), v: l.weightKg }))
    .filter((p) => Number.isFinite(p.t) && Number.isFinite(p.v) && p.v > 0)
    .sort((a, b) => a.t - b.t)
  if (pts.length === 0) return null
  const n = now.getTime()
  const w1 = mean(pts.filter((p) => p.t > n - 7 * DAY && p.t <= n).map((p) => p.v))
  const w0 = mean(pts.filter((p) => p.t > n - 14 * DAY && p.t <= n - 7 * DAY).map((p) => p.v))
  const latest = pts[pts.length - 1]
  let month: number | null = null
  const target = latest.t - 30 * DAY
  const candidates = pts.filter((p) => p.t < latest.t && p.t >= latest.t - 35 * DAY && p.t <= latest.t - 25 * DAY)
  if (candidates.length > 0) {
    const nearest = candidates.reduce((a, b) => (Math.abs(a.t - target) <= Math.abs(b.t - target) ? a : b))
    month = r1(latest.v - nearest.v)
  }
  return {
    latestKg: r1(latest.v),
    weekAvgKg: w1 === null ? null : r1(w1),
    prevWeekAvgKg: w0 === null ? null : r1(w0),
    weekChangeKg: w1 !== null && w0 !== null ? r1(w1 - w0) : null,
    monthChangeKg: month,
    count: pts.length,
  }
}

// ---------------------------------------------------------------- tape measurements

export const SITES = ['Waist', 'Chest', 'Hips', 'Upper arm', 'Thigh'] as const
export type Site = (typeof SITES)[number]

export interface Measurement {
  id: string
  site: Site
  cm: number
  date: string // YYYY-MM-DD (the day measured)
}

export const MIN_CM = 10
export const MAX_CM = 300

export function validCm(cm: number): boolean {
  return Number.isFinite(cm) && cm >= MIN_CM && cm <= MAX_CM
}

export function validDate(d: string, now = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false
  const t = Date.parse(d + 'T12:00:00Z')
  return Number.isFinite(t) && t <= now.getTime() + DAY
}

const key = (userId: string) => `nutryos_body_v1_${userId}`

export function loadMeasurements(userId: string): Measurement[] {
  try {
    const raw = localStorage.getItem(key(userId))
    if (!raw) return []
    const data = JSON.parse(raw)
    if (!Array.isArray(data)) return []
    return data.filter(
      (m): m is Measurement =>
        m && typeof m.id === 'string' && (SITES as readonly string[]).includes(m.site) && validCm(m.cm) && typeof m.date === 'string',
    )
  } catch {
    return []
  }
}

export function saveMeasurements(userId: string, list: Measurement[]): boolean {
  try {
    localStorage.setItem(key(userId), JSON.stringify(list))
    return true
  } catch {
    return false
  }
}

export function addMeasurement(list: Measurement[], site: Site, cm: number, date: string, now = new Date()): Measurement[] {
  if (!validCm(cm) || !validDate(date, now)) return list
  const m: Measurement = { id: `m${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 5)}`, site, cm: r1(cm), date }
  // one entry per site per day: a second entry for the same day replaces the first
  return [...list.filter((x) => !(x.site === site && x.date === date)), m]
}

export function removeMeasurement(list: Measurement[], id: string): Measurement[] {
  return list.filter((m) => m.id !== id)
}

/** Entries for one site, oldest first. */
export function seriesFor(list: Measurement[], site: Site): Measurement[] {
  return list.filter((m) => m.site === site).sort((a, b) => a.date.localeCompare(b.date))
}

export interface SiteSummary {
  site: Site
  latestCm: number | null
  changeCm: number | null // latest minus the previous entry (null with fewer than 2 entries)
  since: string | null // date of that previous entry
}

export function siteSummary(list: Measurement[], site: Site): SiteSummary {
  const s = seriesFor(list, site)
  if (s.length === 0) return { site, latestCm: null, changeCm: null, since: null }
  const last = s[s.length - 1]
  const prev = s.length > 1 ? s[s.length - 2] : null
  return { site, latestCm: last.cm, changeCm: prev ? r1(last.cm - prev.cm) : null, since: prev ? prev.date : null }
}

/** SVG polyline points ("x,y x,y ...") for a small sparkline in a w x h box; empty when fewer than 2 points. */
export function sparkPoints(values: number[], w: number, h: number, pad = 2): string {
  if (values.length < 2) return ''
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const span = hi - lo || 1
  return values
    .map((v, i) => {
      const x = pad + (i * (w - 2 * pad)) / (values.length - 1)
      const y = h - pad - ((v - lo) / span) * (h - 2 * pad)
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
}
