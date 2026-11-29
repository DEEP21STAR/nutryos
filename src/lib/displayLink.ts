/** "Desk display": posts a couple of short tiles (calories left, gym week) to a feed on THIS computer. Off by default; nothing else leaves the device. */
export interface DisplayLink { enabled: boolean; url: string }
export const DISPLAY_LINK_KEY = 'nutryos-display-link-v1'
export const DEFAULT_FEED = 'http://127.0.0.1:8780'

export function loadDisplayLink(): DisplayLink {
  try {
    const raw = JSON.parse(localStorage.getItem(DISPLAY_LINK_KEY) ?? 'null')
    if (raw && typeof raw === 'object') return { enabled: raw.enabled === true, url: typeof raw.url === 'string' && /^https?:\/\//.test(raw.url) ? raw.url.slice(0, 200) : DEFAULT_FEED }
  } catch { /* fall through */ }
  return { enabled: false, url: DEFAULT_FEED }
}
export function saveDisplayLink(l: DisplayLink): void {
  try { localStorage.setItem(DISPLAY_LINK_KEY, JSON.stringify(l)) } catch { /* private window: it simply resets */ }
}

export interface DisplayTile { id: string; label: string; l2?: string; value: string; fill: number; rgb: string }

/** Calories left today: value is what is left (never negative), ring is how much of the goal is eaten, amber near the goal, red over it. */
export function caloriesTile(eaten: number, goal: number): DisplayTile | null {
  if (![eaten, goal].every(Number.isFinite) || goal <= 0) return null
  const left = Math.max(0, Math.round(goal - eaten))
  const ratio = Math.max(0, eaten) / goal
  return { id: 'kcal', label: 'Calories left', l2: `${Math.round(eaten).toLocaleString('en-NZ')} of ${Math.round(goal).toLocaleString('en-NZ')}`.slice(0, 24), value: left.toLocaleString('en-NZ'), fill: Math.min(1, ratio), rgb: ratio > 1.0 ? 'f43f5e' : ratio > 0.9 ? 'fbbf24' : '34d399' }
}

/** Gym this week: sessions done of the weekly goal. */
export function gymTile(done: number, goal: number): DisplayTile | null {
  if (![done, goal].every(Number.isFinite) || goal <= 0) return null
  return { id: 'gym', label: 'Gym this week', value: `${done}/${goal}`, fill: Math.min(1, done / goal), rgb: done >= goal ? '34d399' : 'a78bfa' }
}

/** Only this computer or your home network: the numbers can never be sent to the internet. */
export function isLocalFeedUrl(raw: string): boolean {
  try {
    const u = new URL(raw)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false
    const h = u.hostname.replace(/^\[|\]$/g, '').toLowerCase()
    if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h === '::1') return true
    const m = h.match(/^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/)
    if (!m) return false
    const a = Number(m[1]), b = Number(m[2])
    return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31)
  } catch { return false }
}

/** An empty list is sent on purpose: it clears stale tiles on the display. */
export async function pushTiles(baseUrl: string, tiles: DisplayTile[]): Promise<boolean> {
  if (!isLocalFeedUrl(baseUrl)) return false
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 4000)
    const r = await fetch(baseUrl.replace(/\/+$/, '') + '/push/app', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ app: 'nutryos', tiles }), signal: ctl.signal })
    clearTimeout(t)
    return r.ok
  } catch { return false }
}
