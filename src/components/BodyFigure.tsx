import { useEffect, useState } from 'react'
import { BODY_CHANGE_EVENT, figureProportions, loadBody, saveBody } from '@/lib/profileBody'
import { loadBuild, LOOK_CHANGE_EVENT, BUILDS } from '@/lib/profileLook'
import { figureColor, loadFigureSex, SEX_CHANGE_EVENT } from '@/lib/profileSex'

/** A stylised front-on figure drawn from height, weight, build and the male/female choice. A drawing, not a scan. */
export function BodyFigure({ heightCm, weightKg }: { heightCm: number | null; weightKg: number | null }) {
  const sex = useStored(loadFigureSex, SEX_CHANGE_EVENT)
  const build = useStored(loadBuild, LOOK_CHANGE_EVENT)
  const accent = figureColor(sex)
  const p = figureProportions(heightCm, weightKg, sex, build)
  const H = 240, cx = 60
  const sw = (p.shoulder * H) / 2, ww = (p.waist * H) / 2, hw = (p.hip * H) / 2, limb = Math.max(5, p.limb * H)
  const shoulderY = 56, waistY = 104, hipY = 134, ankleY = 236
  const torso = `M${cx - sw} ${shoulderY} Q${cx - sw - 2} ${shoulderY + 22} ${cx - ww} ${waistY} Q${cx - hw - 1} ${waistY + 14} ${cx - hw} ${hipY}
    L${cx + hw} ${hipY} Q${cx + hw + 1} ${waistY + 14} ${cx + ww} ${waistY} Q${cx + sw + 2} ${shoulderY + 22} ${cx + sw} ${shoulderY} Q${cx} ${shoulderY - 9} ${cx - sw} ${shoulderY}Z`
  const stroke = { stroke: accent, strokeWidth: limb, strokeLinecap: 'round' as const, fill: 'none' }
  return (
    <svg viewBox="0 0 120 252" className="h-56 w-auto" role="img" aria-label="Your figure, drawn from your height, weight and build" data-testid="body-figure">
      <defs>
        <linearGradient id="bf-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={accent} stopOpacity="0.95" /><stop offset="1" stopColor="#8b5cf6" stopOpacity="0.85" /></linearGradient>
        <filter id="bf-glow" x="-20%" y="-10%" width="140%" height="120%"><feGaussianBlur stdDeviation="3" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
      </defs>
      <g filter="url(#bf-glow)" opacity="0.95">
        <circle cx={cx} cy="26" r="15" fill="url(#bf-g)" />
        <rect x={cx - limb * 0.7} y="38" width={limb * 1.4} height="16" rx={limb * 0.5} fill="url(#bf-g)" />
        <path d={`M${cx - sw + 2} ${shoulderY + 4} Q${cx - sw - 12} ${shoulderY + 40} ${cx - sw - 8} 126`} {...stroke} />
        <path d={`M${cx + sw - 2} ${shoulderY + 4} Q${cx + sw + 12} ${shoulderY + 40} ${cx + sw + 8} 126`} {...stroke} />
        <path d={torso} fill="url(#bf-g)" />
        <path d={`M${cx - hw * 0.5} ${hipY - 2} L${cx - hw * 0.42} ${ankleY}`} {...stroke} strokeWidth={limb * 1.25} />
        <path d={`M${cx + hw * 0.5} ${hipY - 2} L${cx + hw * 0.42} ${ankleY}`} {...stroke} strokeWidth={limb * 1.25} />
      </g>
    </svg>
  )
}

function useStored<T>(read: () => T, event: string): T {
  const [v, setV] = useState(read)
  useEffect(() => {
    const on = () => setV(read())
    window.addEventListener(event, on)
    return () => window.removeEventListener(event, on)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event])
  return v
}

/** The Training tab card: the figure, the numbers it is drawn from, and a field to add or change height. */
export function BodyCard({ latestWeightKg }: { latestWeightKg: number | null }) {
  const body = useStored(loadBody, BODY_CHANGE_EVENT)
  const build = useStored(loadBuild, LOOK_CHANGE_EVENT)
  const [draft, setDraft] = useState('')
  const weight = latestWeightKg ?? body.startWeightKg
  const buildLabel = BUILDS.find((b) => b.id === build)?.label
  return (
    <section aria-label="Your figure" className="glass-card card-tone card-tone-violet mx-4 mt-3 flex w-[calc(100%-2rem)] items-center gap-4 p-4" data-testid="body-card">
      <BodyFigure heightCm={body.heightCm} weightKg={weight} />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <h2 className="text-base font-semibold text-text-primary">Your figure</h2>
        <dl className="grid grid-cols-2 gap-2 text-sm">
          <div><dt className="text-[11px] text-text-tertiary">Height</dt><dd className="font-semibold tabular-nums">{body.heightCm ? `${body.heightCm} cm` : 'not set'}</dd></div>
          <div><dt className="text-[11px] text-text-tertiary">Weight</dt><dd className="font-semibold tabular-nums">{weight ? `${weight} kg` : 'not set'}</dd></div>
          <div className="col-span-2"><dt className="text-[11px] text-text-tertiary">Build</dt><dd className="font-semibold">{buildLabel ?? 'not chosen (Settings, Your look)'}</dd></div>
        </dl>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const n = parseFloat(draft); if (n > 50 && n < 260) { saveBody({ heightCm: Math.round(n) }); setDraft('') } }}>
          <input type="number" inputMode="numeric" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={body.heightCm ? 'Change height (cm)' : 'Height (cm)'} aria-label="Height in centimetres"
            className="min-w-0 flex-1 rounded-xl border border-white/10 bg-bg-secondary px-3 py-2 text-sm" data-testid="body-height-input" />
          <button type="submit" className="min-h-11 rounded-xl border px-3 text-sm font-semibold" style={{ borderColor: '#34d39966', color: 'var(--color-gym-text)' }}>Save</button>
        </form>
        <p className="text-[11px] text-text-tertiary">A drawing scaled from your numbers, kept on this device. It is not a scan and not a health measure.</p>
      </div>
    </section>
  )
}
