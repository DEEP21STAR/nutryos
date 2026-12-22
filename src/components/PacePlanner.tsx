import { useRef } from 'react'
import { calculateGoals, realRateKgPerWeek, weeksToTarget, type OnboardingAnswers } from '@/lib/bmr'
import { hapticTap } from '@/lib/haptics'

const W = 300, H = 150, L = 14, R = 286, MIN = 0.1, MAX = 1
const fmt = (d: Date) => d.toLocaleDateString('en-NZ', { day: 'numeric', month: 'short', year: 'numeric' })

/** Pick a pace by dragging the finish flag, or with the slider under it. The date, the calories and the line all move together. */
export function PacePlanner({ answers, targetKg, rate, onRate, color, hold = false }: { /** the target needs a doctor's view first: no finish date or flag is shown */ hold?: boolean; answers: OnboardingAnswers; targetKg: number; rate: number; onRate: (r: number) => void; color: string }) {
  const svg = useRef<SVGSVGElement>(null)
  const held = useRef<number | null>(null)
  const gap = Math.abs(answers.weightKg - targetKg), down = answers.goalDirection === 'lose'
  const horizon = Math.max(2, gap / 0.25) // the right edge is a quarter of a kilo a week
  const weeks = weeksToTarget(answers, targetKg), kcal = calculateGoals(answers).calorieGoal, real = realRateKgPerWeek(answers)
  const x = (w: number) => L + (R - L) * (w / horizon)
  const top = down ? 26 : 112, end = down ? 112 : 46
  const reach = weeks === null ? 0 : Math.min(1, horizon / (gap / Math.max(real, 0.001)))
  const fx = weeks === null ? R : x(Math.min(horizon, gap / real)), fy = weeks === null ? top : top + (end - top) * reach
  const set = (v: number) => { const r = Math.round(Math.max(MIN, Math.min(MAX, v)) * 20) / 20; if (r !== rate) { onRate(r); hapticTap() } }
  const slide = (e: React.PointerEvent) => {
    const b = svg.current!.getBoundingClientRect(), wk = ((((e.clientX - b.left) / b.width) * W - L) / (R - L)) * horizon
    set(wk <= 0.5 ? MAX : gap / wk)
  }
  const date = new Date(); if (weeks) date.setDate(date.getDate() + weeks * 7)
  const word = rate <= 0.5 ? 'Steady, the pace most people keep up' : rate < 0.8 ? 'Firm, needs planning' : 'Hard to keep up'

  return (
    <div className="flex flex-col gap-3" data-testid="pace-planner">
      <div className="flex items-end justify-between gap-3">
        <div><p className="text-caption text-text-tertiary">Daily calories</p><p className="text-title tabular-nums" data-testid="pace-kcal">{kcal.toLocaleString('en-NZ')}</p></div>
        <div className="text-right"><p className="text-caption text-text-tertiary">{hold ? 'Finish date' : `${targetKg} kg by about`}</p><p className="text-title" data-testid="pace-date">{hold ? 'Ask first' : weeks === null ? 'Not at this pace' : fmt(date)}</p></div>
      </div>
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" className="pace-chart w-full cursor-ew-resize touch-pan-y select-none text-text-tertiary" data-testid="pace-chart"
        onPointerDown={(e) => { if (e.button) return; held.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); slide(e) }}
        onPointerMove={(e) => { if (held.current === e.pointerId) slide(e) }} onPointerUp={() => { held.current = null }} onPointerCancel={() => { held.current = null }}>
        <defs><linearGradient id="pace-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".34" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
        <line x1={L} x2={R} y1={end} y2={end} stroke="currentColor" strokeDasharray="3 5" opacity=".6" />
        <text x={L} y={down ? 14 : 136} fontSize="13" fill="currentColor">{answers.weightKg} kg now</text>
        <text x={L} y={down ? 134 : 36} fontSize="13" fill="currentColor">{targetKg} kg</text>
        <path d={`M${L} ${top}C${L + (fx - L) * 0.4} ${top + (fy - top) * 0.46} ${L + (fx - L) * 0.62} ${fy - (fy - top) * 0.2} ${fx} ${fy}L${fx} ${H - 8}L${L} ${H - 8}Z`} fill="url(#pace-fill)" />
        <path d={`M${L} ${top}C${L + (fx - L) * 0.4} ${top + (fy - top) * 0.46} ${L + (fx - L) * 0.62} ${fy - (fy - top) * 0.2} ${fx} ${fy}`} fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" />
        <circle cx={L} cy={top} r="5" fill={color} />
        <g transform={`translate(${fx} ${fy})`} style={{ filter: `drop-shadow(0 0 8px ${color})` }}>
          <circle r="13" fill={color} opacity=".25" /><circle r="8" fill="#fff" />
          {!hold && <path d="M0-8V-34L-20-27 0-20" fill={color} stroke="#fff" strokeWidth="2" strokeLinejoin="round" />}
        </g>
      </svg>
      <input type="range" min={MIN} max={MAX} step={0.05} value={rate} onChange={(e) => set(Number(e.target.value))} className="pace-range" style={{ '--c': color, '--fill': `${((rate - MIN) / (MAX - MIN)) * 100}%` } as React.CSSProperties}
        aria-label="Pace in kilograms a week" aria-valuetext={`${rate} kilograms a week, ${kcal} calories a day, ${hold ? 'please talk to a doctor first' : weeks === null ? 'does not reach your target' : `about ${weeks} weeks`}`} />
      <div className="text-center">
        <p className="text-body font-semibold">{rate} kg a week</p>
        <p className="text-caption text-text-secondary">{real < rate - 0.03 ? `Kept at a safe minimum of ${kcal.toLocaleString('en-NZ')} kcal, so really about ${real.toFixed(2)} kg a week.` : `${word}. An estimate: bodies slow down as they change.`}</p>
      </div>
    </div>
  )
}
