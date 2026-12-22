import { useEffect, useMemo, useRef, useState } from 'react'
import { Play } from 'lucide-react'
import { TodayRing } from '@/components/TodayRing'
import { byTime, followTurn, totalsAfter, turnOf } from '@/lib/dayReplay'
import { useEffects } from '@/lib/effects'
import { playNote } from '@/lib/sounds'
import { hapticTap } from '@/lib/haptics'
import type { Goals, MacroTotals, Meal } from '@/lib/types'

const BEAT = 1100

/** The Today ring, which can be turned by hand to replay the day meal by meal. Letting go returns to now. */
export function DayRing({ meals, totals, goals, caloriesBurned }: { meals: Meal[]; totals: MacroTotals; goals: Goals; caloriesBurned: number }) {
  const magic = useEffects() === 'magic'
  const day = useMemo(() => byTime(meals), [meals])
  const n = day.length
  const [shown, setShown] = useState<number | null>(null) // how many meals the ring includes; null is now
  const [playing, setPlaying] = useState(false)
  const [turn, setTurn] = useState(1)
  const grab = useRef<{ id: number; last: number; at: number; box: DOMRect } | null>(null)
  const back = useRef(0)

  // a meal logged or removed mid-replay: go straight back to the live ring
  const [seen, setSeen] = useState(meals)
  if (seen !== meals) { setSeen(meals); setShown(null); setPlaying(false) }

  useEffect(() => () => clearTimeout(back.current), [])
  useEffect(() => {
    if (!playing) return
    let k = 0
    const t = setInterval(() => {
      k++
      if (k > n) { clearInterval(t); setPlaying(false); setShown(null); return }
      setShown(k); setTurn(k / n); hapticTap(); playNote(k - 1)
    }, BEAT)
    return () => clearInterval(t)
  }, [playing, n])

  if (!magic || n < 2) return <TodayRing totals={totals} goals={goals} caloriesBurned={caloriesBurned} />

  const show = (at: number) => {
    setTurn(at)
    const k = Math.round(at * n)
    if (k !== shown) { setShown(k); hapticTap(); if (k > 0) playNote(k - 1) }
  }
  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect(), dx = e.clientX - box.left - box.width / 2, dy = e.clientY - box.top - box.height / 2
    if (Math.hypot(dx, dy) < 34) return
    clearTimeout(back.current); setPlaying(false)
    const at = turnOf(dx, dy)
    grab.current = { id: e.pointerId, last: at, at, box }
  }
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = grab.current
    if (!g || g.id !== e.pointerId) return
    const now = turnOf(e.clientX - g.box.left - g.box.width / 2, e.clientY - g.box.top - g.box.height / 2)
    if (now === g.last) return
    if (shown === null) e.currentTarget.setPointerCapture(e.pointerId)
    g.at = followTurn(g.at, g.last, now); g.last = now
    show(g.at)
  }
  const up = () => {
    if (!grab.current) return
    grab.current = null
    back.current = window.setTimeout(() => setShown(null), 1300)
  }
  const last = shown ? day[shown - 1] : null
  const time = last && new Date(last.loggedAt).toLocaleTimeString('en-NZ', { hour: 'numeric', minute: '2-digit' })
  const names = last?.items.map((i) => i.name).join(', ')
  const spot = (t: number, r: number) => ({ cx: 130 + Math.sin(t * Math.PI * 2) * r, cy: 130 - Math.cos(t * Math.PI * 2) * r })

  return (
    <div data-testid="day-ring">
      <div className="relative">
        <TodayRing totals={shown === null ? totals : totalsAfter(day, shown)} goals={goals} caloriesBurned={caloriesBurned} />
        {/* the hand: sits over the dial only, and leaves up-and-down swipes to the page */}
        <div data-testid="ring-hand" className="absolute left-1/2 top-2 h-[260px] w-[260px] -translate-x-1/2 cursor-grab touch-pan-y rounded-full active:cursor-grabbing"
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          {shown !== null && (
            <svg viewBox="0 0 260 260" className="pointer-events-none h-full w-full overflow-visible" aria-hidden="true">
              {day.map((m, i) => <circle key={m.id} {...spot((i + 1) / n, 139)} r={i < shown ? 5.5 : 3.5} fill={i < shown ? 'var(--ux-accent-a)' : 'var(--color-text-tertiary)'} style={{ transition: 'r .25s, fill .25s' }} />)}
              <circle {...spot(turn, 122)} r="13" fill="#fff" stroke="var(--ux-accent-a)" strokeWidth="4" style={{ filter: 'drop-shadow(0 0 9px var(--ux-accent-a))' }} />
            </svg>
          )}
        </div>
      </div>
      <div className="mx-auto mt-2 flex min-h-12 max-w-md items-center justify-center px-6 text-center" role="status">
        {shown === null ? (
          <button onClick={() => { clearTimeout(back.current); setTurn(0); setShown(0); setPlaying(true) }} className="flex min-h-11 items-center gap-2 rounded-full px-4 text-caption font-semibold text-text-secondary">
            <Play size={14} aria-hidden="true" /> Replay my day
          </button>
        ) : (
          <p className="text-body text-text-secondary"><span className="line-clamp-2">{last ? <><b className="text-text-primary">{time}</b> {names}</> : 'The day begins'}</span></p>
        )}
      </div>
    </div>
  )
}
