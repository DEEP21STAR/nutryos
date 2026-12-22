import { ink } from '@/lib/ink'
import { useEffect, useState } from 'react'
import { Droplet } from 'lucide-react'
import { addWaterMl, getTodayWaterMl, WATER_GOAL_ML } from '@/lib/waterTracking'
import { hapticTap } from '@/lib/haptics'
import { useEffects } from '@/lib/effects'
import { LiquidGlass } from '@/components/LiquidGlass'

const WATER_COLOR = '#60a5fa'
const QUICK_ADD = [
  { label: 'Glass', ml: 250 },
  { label: 'Bottle', ml: 500 },
]

/** Today-tab water widget — free for everyone (see waterTracking.ts's own header comment for the
 * real competitive reasoning). Deliberately reads its own state via useState(getTodayWaterMl)
 * rather than a prop from App.tsx: this is genuinely local/daily state, not account data other
 * components need to share, so it doesn't need App.tsx threading it through. */
export function WaterTracker() {
  const [ml, setMl] = useState(getTodayWaterMl)
  // re-read on any change, including App's new-day signal, so yesterday's water is not shown as today's
  useEffect(() => {
    const on = () => setMl(getTodayWaterMl())
    window.addEventListener('nutrios-water', on)
    return () => window.removeEventListener('nutrios-water', on)
  }, [])
  const pct = Math.min(100, (ml / WATER_GOAL_ML) * 100)

  const effects = useEffects()
  const [pouring, setPouring] = useState(0) // ml in the air while the glass is held
  const [undo, setUndo] = useState(0)
  useEffect(() => {
    if (!undo) return
    const t = setTimeout(() => setUndo(0), 8000)
    return () => clearTimeout(t)
  }, [undo, ml])

  function handleAdd(amount: number) {
    hapticTap()
    setMl(addWaterMl(amount))
    setUndo(amount)
  }

  const glasses = Math.max(0, Math.ceil((WATER_GOAL_ML - ml) / 250))
  return (
    <div className="glass-card card-tone card-tone-water mx-4 mt-4 flex w-[calc(100%-2rem)] flex-col gap-3 p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Droplet size={18} style={{ color: ink(WATER_COLOR), filter: `drop-shadow(0 0 5px ${WATER_COLOR})` }} />
          <span className="text-body font-semibold">Water</span>
        </div>
        <span className="text-caption text-text-tertiary">
          {((ml + pouring) / 1000).toFixed(effects === 'magic' ? 2 : 1)}L / {(WATER_GOAL_ML / 1000).toFixed(1)}L
        </span>
      </div>

      <div className="flex items-center gap-4">
        {effects === 'magic' ? <LiquidGlass ml={ml} goal={WATER_GOAL_ML} onPour={handleAdd} onPouring={setPouring} /> : <WaterGlass pct={pct} ml={ml} goal={WATER_GOAL_ML} />}
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <p className="text-body text-text-secondary" aria-live="polite">
            {pouring > 0 ? `Pouring ${pouring} ml` : pct >= 100 ? 'Goal reached. Nice work.' : ml === 0 ? 'Start with a glass.' : `${glasses} ${glasses === 1 ? 'glass' : 'glasses'} to go.`}
          </p>
          <div className="flex gap-2">
            {QUICK_ADD.map((q) => (
              <button
                key={q.label}
                onClick={() => handleAdd(q.ml)}
                className="min-h-11 flex-1 rounded-xl border px-1 py-2 text-caption font-semibold transition active:scale-95"
                style={{ borderColor: `${WATER_COLOR}66`, backgroundColor: `${WATER_COLOR}1a`, color: ink(WATER_COLOR) }}
              >
                +{q.label} ({q.ml}ml)
              </button>
            ))}
          </div>
          {(undo > 0 || effects === 'magic') && (
            <div className="flex min-h-6 items-center text-caption text-text-tertiary">
              {undo > 0 ? (
                <button onClick={() => { setMl(addWaterMl(-undo)); setUndo(0) }} className="-my-2 min-h-11 font-semibold underline" style={{ color: ink(WATER_COLOR) }}>Undo {undo} ml</button>
              ) : 'Hold the glass to pour. Drag to tip it.'}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/** A glass that fills with a slow double wave and a few bubbles. The fill level is the real progress; the motion is decoration and stops under reduced motion. */
function WaterGlass({ pct, ml, goal }: { pct: number; ml: number; goal: number }) {
  const top = 12, bottom = 88 // liquid surface travels between these y values
  const y = bottom - ((bottom - top) * pct) / 100
  return (
    <div className="water-glass relative h-24 w-[72px] shrink-0" role="progressbar" aria-label="Water today" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={ml} aria-valuetext={`${(ml / 1000).toFixed(2)} of ${(goal / 1000).toFixed(1)} litres`}>
      <svg viewBox="0 0 72 96" className="h-full w-full overflow-visible" aria-hidden="true" focusable="false">
        <defs>
          <clipPath id="wg-clip"><path d="M10 6h52l-5 78a8 8 0 0 1-8 7H23a8 8 0 0 1-8-7z" /></clipPath>
          <linearGradient id="wg-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7dd3fc" /><stop offset="1" stopColor="#2563eb" /></linearGradient>
          <linearGradient id="wg-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#bae6fd" /><stop offset="1" stopColor="#60a5fa" /></linearGradient>
        </defs>
        <path d="M10 6h52l-5 78a8 8 0 0 1-8 7H23a8 8 0 0 1-8-7z" fill="rgba(96,165,250,0.08)" />
        <g clipPath="url(#wg-clip)">
          <g className="wg-level" style={{ transform: `translateY(${y}px)` }}>
            <g className="wg-wave wg-wave-back"><path d="M-72 4q18-8 36 0t36 0 36 0 36 0V100H-72z" fill="#3b82f6" opacity="0.55" /></g>
            <g className="wg-wave wg-wave-front"><path d="M-72 4q18 7 36 0t36 0 36 0 36 0V100H-72z" fill="url(#wg-fill)" /></g>
            {pct > 3 && (<g className="wg-bubbles" fill="#e0f2fe"><circle className="wg-b1" cx="26" cy="70" r="2" /><circle className="wg-b2" cx="42" cy="74" r="1.5" /><circle className="wg-b3" cx="34" cy="78" r="2.5" /></g>)}
          </g>
        </g>
        <path d="M10 6h52l-5 78a8 8 0 0 1-8 7H23a8 8 0 0 1-8-7z" fill="none" stroke="url(#wg-rim)" strokeWidth="2.5" strokeLinejoin="round" />
        {[0.25, 0.5, 0.75].map((t) => (<line key={t} x1="53" x2="60" y1={bottom - (bottom - top) * t} y2={bottom - (bottom - top) * t} stroke="#bae6fd" strokeOpacity="0.6" strokeWidth="1.5" strokeLinecap="round" />))}
        <path d="M18 14l3 56" stroke="white" strokeOpacity="0.28" strokeWidth="3" strokeLinecap="round" />
      </svg>
    </div>
  )
}
