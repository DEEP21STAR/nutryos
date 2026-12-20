import { useEffect, useState } from 'react'
import { liftPattern, type LiftPattern } from '@/lib/liftPattern'
import { figureBuild, loadBuild, LOOK_CHANGE_EVENT } from '@/lib/profileLook'
import { figureColor, loadFigureSex, saveFigureSex, SEX_CHANGE_EVENT, type FigureSex } from '@/lib/profileSex'

/** Joint positions in a 120x100 side-view box. Two key poses per movement; the figure eases between them. */
interface Pose { head: [number, number]; neck: [number, number]; hip: [number, number]; knee: [number, number]; ankle: [number, number]; elbow: [number, number]; wrist: [number, number] }
const P: Record<LiftPattern, [Pose, Pose]> = {
  squat: [
    { head: [60, 14], neck: [60, 24], hip: [60, 52], knee: [62, 72], ankle: [60, 92], elbow: [66, 32], wrist: [64, 24] },
    { head: [70, 24], neck: [66, 38], hip: [46, 70], knee: [74, 68], ankle: [60, 92], elbow: [78, 50], wrist: [70, 38] },
  ],
  bench: [
    { head: [18, 70], neck: [27, 70], hip: [62, 70], knee: [84, 58], ankle: [88, 86], elbow: [34, 52], wrist: [34, 36] },
    { head: [18, 70], neck: [27, 70], hip: [62, 70], knee: [84, 58], ankle: [88, 86], elbow: [42, 64], wrist: [34, 58] },
  ],
  deadlift: [
    { head: [60, 14], neck: [60, 24], hip: [58, 52], knee: [60, 72], ankle: [60, 92], elbow: [60, 44], wrist: [60, 62] },
    { head: [76, 36], neck: [68, 40], hip: [36, 56], knee: [56, 74], ankle: [60, 92], elbow: [66, 60], wrist: [62, 80] },
  ],
  press: [
    { head: [54, 16], neck: [60, 26], hip: [60, 52], knee: [60, 72], ankle: [60, 92], elbow: [70, 38], wrist: [62, 26] },
    { head: [54, 16], neck: [60, 26], hip: [60, 52], knee: [60, 72], ankle: [60, 92], elbow: [70, 18], wrist: [62, 4] },
  ],
  row: [
    { head: [82, 34], neck: [72, 36], hip: [40, 52], knee: [48, 72], ankle: [50, 92], elbow: [72, 56], wrist: [72, 76] },
    { head: [82, 34], neck: [72, 36], hip: [40, 52], knee: [48, 72], ankle: [50, 92], elbow: [56, 46], wrist: [64, 58] },
  ],
  curl: [
    { head: [60, 14], neck: [60, 24], hip: [60, 52], knee: [60, 72], ankle: [60, 92], elbow: [60, 44], wrist: [62, 64] },
    { head: [60, 14], neck: [60, 24], hip: [60, 52], knee: [60, 72], ankle: [60, 92], elbow: [60, 44], wrist: [72, 32] },
  ],
}
const j = (a: [number, number]) => `${a[0]},${a[1]}`
const seq = (f: (p: Pose) => string, a: Pose, b: Pose) => `${f(a)};${f(b)};${f(a)}`
const spine = (p: Pose) => `M${j(p.neck)} L${j(p.hip)}`
const leg = (p: Pose) => `M${j(p.hip)} L${j(p.knee)} L${j(p.ankle)}`
const arm = (p: Pose) => `M${j(p.neck)} L${j(p.elbow)} L${j(p.wrist)}`

export function useFigureSex(): FigureSex | null {
  const [sex, setSex] = useState(loadFigureSex)
  useEffect(() => {
    const on = () => setSex(loadFigureSex())
    window.addEventListener(SEX_CHANGE_EVENT, on)
    return () => window.removeEventListener(SEX_CHANGE_EVENT, on)
  }, [])
  return sex
}

/** Two small chips under the figure so anyone (including people who set up before this existed) can match it to themselves. */
export function FigureSexPick() {
  const sex = useFigureSex()
  return (
    <div className="flex items-center gap-1.5 text-xs text-text-tertiary" data-testid="figure-sex" role="group" aria-label="Figure style">
      <span>Figure</span>
      {(['male', 'female'] as const).map((k) => (
        <button key={k} type="button" aria-pressed={sex === k} onClick={() => saveFigureSex(sex === k ? null : k)}
          className="rounded-full px-2.5 py-1 font-medium"
          style={{ background: sex === k ? `color-mix(in oklab, ${figureColor(k)} 28%, transparent)` : 'color-mix(in oklab, var(--color-text-primary) 7%, transparent)', color: 'var(--color-text-primary)' }}>
          {k === 'male' ? 'Male' : 'Female'}
        </button>
      ))}
    </div>
  )
}

function useBuild() {
  const [b, setB] = useState(loadBuild)
  useEffect(() => {
    const on = () => setB(loadBuild())
    window.addEventListener(LOOK_CHANGE_EVENT, on)
    return () => window.removeEventListener(LOOK_CHANGE_EVENT, on)
  }, [])
  return b
}

export function LiftFigure({ name, calm }: { name: string; calm: boolean }) {
  const accent = figureColor(useFigureSex())
  const shape = figureBuild(useBuild())
  const pat = liftPattern(name)
  const [a, b] = P[pat]
  const dur = '2.4s'
  const still = calm ? b : a
  const anim = (attr: string, values: string) => (calm ? null : <animate attributeName={attr} values={values} dur={dur} repeatCount="indefinite" calcMode="spline" keyTimes="0;.5;1" keySplines=".45 0 .25 1;.45 0 .25 1" />)
  const stroke = { fill: 'none', stroke: accent, strokeWidth: shape.stroke, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  return (
    <svg viewBox="0 0 120 100" className="h-28 w-full" role="img" aria-label={`${name}: animated ${pat} movement`}>
      <line x1="6" y1="94" x2="114" y2="94" stroke="color-mix(in oklab, var(--color-text-primary) 18%, transparent)" strokeWidth="2" strokeLinecap="round" />
      {pat === 'bench' && <rect x="22" y="76" width="64" height="6" rx="3" fill="color-mix(in oklab, var(--color-text-primary) 12%, transparent)" />}
      <path d={spine(still)} {...stroke}>{anim('d', seq(spine, a, b))}</path>
      <path d={leg(still)} {...stroke}>{anim('d', seq(leg, a, b))}</path>
      <path d={arm(still)} {...stroke} stroke={`color-mix(in oklab, ${accent} 55%, white)`}>{anim('d', seq(arm, a, b))}</path>
      <circle cx={still.head[0]} cy={still.head[1]} r={shape.head} fill={accent}>{anim('cx', `${a.head[0]};${b.head[0]};${a.head[0]}`)}{anim('cy', `${a.head[1]};${b.head[1]};${a.head[1]}`)}</circle>
      <circle cx={still.wrist[0]} cy={still.wrist[1]} r="5.5" fill="#fbbf24">{anim('cx', `${a.wrist[0]};${b.wrist[0]};${a.wrist[0]}`)}{anim('cy', `${a.wrist[1]};${b.wrist[1]};${a.wrist[1]}`)}</circle>
    </svg>
  )
}
