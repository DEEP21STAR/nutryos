import { useEffect, useRef, useState } from 'react'
import { caloriesTile, gymTile, isLocalFeedUrl, loadDisplayLink, pushTiles, saveDisplayLink, type DisplayLink, type DisplayTile } from '@/lib/displayLink'
import { loadSessions } from '@/lib/strength'
import { loadWeekGoal, sessionsThisWeek } from '@/lib/gymStats'

export interface DisplayData { eaten: number; goal: number; userId: string | null }
/** The tiles right now: calories from today's meals, gym from this device's strength log. */
export function currentTiles(d: DisplayData): DisplayTile[] {
  let gym: DisplayTile | null = null
  if (d.userId) { try { gym = gymTile(sessionsThisWeek(loadSessions(d.userId)), loadWeekGoal()) } catch { gym = null } }
  return [caloriesTile(d.eaten, d.goal), gym].filter((t): t is DisplayTile => t !== null)
}

/** Background pusher (renders nothing). Sends when the numbers change and every minute while the app is open and the link is on. */
export function DisplayPush({ data }: { data: DisplayData }) {
  const ref = useRef(data)
  ref.current = data
  const key = `${Math.round(data.eaten)}|${Math.round(data.goal)}|${data.userId ?? ''}`
  useEffect(() => {
    const send = () => { const l = loadDisplayLink(); if (!l.enabled) return; if (ref.current.goal > 0) void pushTiles(l.url, currentTiles(ref.current)) } // goal 0 = still loading: never send a default goal
    send()
    const every = window.setInterval(send, 60_000)
    const onVis = () => { if (!document.hidden) send() }
    document.addEventListener('visibilitychange', onVis)
    return () => { window.clearInterval(every); document.removeEventListener('visibilitychange', onVis) }
  }, [key])
  return null
}

export function DisplayLinkSection({ data }: { data: DisplayData }) {
  const [link, setLink] = useState<DisplayLink>(loadDisplayLink)
  const [msg, setMsg] = useState('')
  const update = (p: Partial<DisplayLink>) => {
    const n = { ...link, ...p }; setLink(n); saveDisplayLink(n)
    if (p.enabled && data.goal > 0) void pushTiles(n.url, currentTiles(data)) // send once straight away when switched on
    if (p.enabled === false) void pushTiles(link.url, []) // switching off clears the tiles on the display
  }
  return (
    <section className="glass-card flex flex-col gap-3 p-4" aria-label="Desk display">
      <h3 className="text-body font-semibold">Desk display</h3>
      <p className="text-caption text-text-secondary">Show calories left and your gym week on a small display on your own computer. Only a few short numbers (calories eaten and goal, gym sessions this week) go to a feed on this computer or your home network; other addresses are refused and nothing goes to the internet. Your browser will ask to allow local network access once: choose Allow. On this computer use http://127.0.0.1:8780. Off unless you switch it on.</p>
      <label className="flex min-h-11 items-center gap-3 text-body">
        <input type="checkbox" checked={link.enabled} onChange={(e) => update({ enabled: e.target.checked })} className="h-5 w-5" />
        Show on my desk display
      </label>
      {link.enabled && (
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="nut-display-url" className="text-caption text-text-secondary">Feed address</label>
          <input id="nut-display-url" value={link.url} onChange={(e) => update({ url: e.target.value })} inputMode="url" className="min-h-11 min-w-0 flex-1 basis-56 rounded-lg border border-white/10 bg-bg-secondary px-2 text-body" />
          <button type="button" className="min-h-11 rounded-lg border border-white/15 px-3 text-body" onClick={async () => { if (!isLocalFeedUrl(link.url)) { setMsg('That address is not on this computer or your home network, so nothing was sent. Use an address like http://127.0.0.1:8780.'); return } setMsg('Sending...'); const ok = await pushTiles(link.url, currentTiles(data)); setMsg(ok ? 'Sent. It shows within a few seconds.' : 'Could not reach the feed. Is it running on this computer? If your browser asks about local network access, choose Allow.') }}>Send a test</button>
        </div>
      )}
      <p className="min-h-5 text-caption text-text-tertiary" aria-live="polite" data-testid="display-link-msg">{msg}</p>
    </section>
  )
}
