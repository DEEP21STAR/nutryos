import { useEffect, useRef, useState } from 'react'
import { getStreakFreezeStatus } from '@/lib/streakFreeze'
import { isLoggedOn, longestLoggingStreak } from '@/lib/stats'
import { plantFor, plantLine } from '@/lib/plant'
import { hapticTap } from '@/lib/haptics'
import { prefersReducedMotion } from '@/lib/utils'
import type { Meal } from '@/lib/types'

const W = 220, H = 190, GROUND = 158, X = W / 2

/** A plant that gains a leaf for every day in the logging streak. Brush it and it sways. */
export function StreakPlant({ meals }: { meals: Meal[] }) {
  const streak = getStreakFreezeStatus(meals).effectiveStreak
  const best = longestLoggingStreak(meals).length
  const today = meals.some((m) => isLoggedOn(m, new Date()))
  const plant = plantFor(streak)
  const calm = prefersReducedMotion()
  const [pose, setPose] = useState({ bend: 0, grow: calm ? 1 : 0 })
  const phys = useRef({ bend: 0, v: 0, grow: calm ? 1 : 0, raf: 0, last: 0 })

  // runs only while something is moving
  function wake() {
    const p = phys.current
    if (p.raf || calm) return
    p.last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.033, (now - p.last) / 1000); p.last = now
      p.v += (-60 * p.bend - 3.2 * p.v) * dt
      p.bend += p.v * dt
      p.grow = Math.min(1, p.grow + dt / 1.5)
      const still = p.grow === 1 && Math.abs(p.bend) < 0.12 && Math.abs(p.v) < 0.6
      if (still) p.bend = p.v = 0
      setPose({ bend: p.bend, grow: 1 - (1 - p.grow) ** 3 })
      p.raf = still ? 0 : requestAnimationFrame(tick)
    }
    p.raf = requestAnimationFrame(tick)
  }
  useEffect(() => {
    const p = phys.current
    wake()
    return () => { cancelAnimationFrame(p.raf); p.raf = 0 }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const brush = (e: React.PointerEvent) => {
    const push = Math.max(-26, Math.min(26, e.movementX * 1.6))
    if (Math.abs(push) < 1) return
    phys.current.v = Math.max(-240, Math.min(240, phys.current.v + push * 3)); wake()
  }
  const poke = (e: React.PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect()
    phys.current.v += e.clientX < b.left + b.width / 2 ? 150 : -150; hapticTap(); wake()
  }

  const h = plant.height * pose.grow
  // the stem: a gentle S that leans with the wind; t runs 0 (soil) to 1 (tip)
  const at = (t: number) => ({ x: X + Math.sin(t * 3.4) * 5 * (h / 126) + pose.bend * t * t, y: GROUND - 6 - h * t + Math.abs(pose.bend) * t * t * 0.18 })
  const stem = Array.from({ length: 15 }, (_, i) => at(i / 14)).map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
  const spots = [{ t: 1, r: 1, lean: 0 }, { t: 0.72, r: 0.72, lean: 30 }, { t: 0.5, r: 0.66, lean: -32 }].slice(0, plant.flowers)

  return (
    <section className="glass-card mx-4 mt-6 p-4" aria-label="Your streak plant" data-testid="streak-plant" data-leaves={plant.leaves} data-flowers={plant.flowers}>
      <div className="flex items-center gap-2">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-[190px] w-[52%] shrink-0 touch-pan-y overflow-visible" onPointerMove={brush} onPointerDown={poke} aria-hidden="true">
          <defs>
            <linearGradient id="sp-stem" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#0a8f68" /><stop offset="1" stopColor="var(--color-accent-health)" /></linearGradient>
            <linearGradient id="sp-leaf" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#0b9c72" /><stop offset="1" stopColor="var(--color-accent-health)" /></linearGradient>
            <radialGradient id="sp-glow"><stop offset="0" stopColor="var(--ux-accent-a)" stopOpacity=".38" /><stop offset="1" stopColor="var(--ux-accent-a)" stopOpacity="0" /></radialGradient>
            <linearGradient id="sp-pot" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".34" /><stop offset=".5" stopColor="#8fb6c4" stopOpacity=".16" /><stop offset="1" stopColor="#8fb6c4" stopOpacity=".36" /></linearGradient>
          </defs>
          <ellipse cx={X} cy={GROUND - h * 0.55} rx="86" ry={50 + h * 0.4} fill="url(#sp-glow)" />
          {streak === 0 ? (
            <ellipse className="sp-seed" cx={X} cy={GROUND + 5} rx="6" ry="4.5" fill="var(--color-accent-health)" />
          ) : (
            <>
              <path d={stem} fill="none" stroke="url(#sp-stem)" strokeWidth="4.5" strokeLinecap="round" />
              {Array.from({ length: plant.leaves }, (_, i) => {
                const t = plant.leaves === 1 ? 0.85 : 0.14 + (0.78 * i) / (plant.leaves - 1)
                const p = at(t), side = i % 2 ? -1 : 1
                const open = Math.max(0, Math.min(1, pose.grow * 2.2 - t * 1.2)) * (1.12 - t * 0.5) * (plant.leaves > 10 ? 0.86 : 1)
                return (
                  <g key={i} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${(side > 0 ? -24 : 204) + pose.bend * t * 0.9 - side * (1 - open) * 40}) scale(${open.toFixed(3)})`}>
                    <path d="M0 0C8 -11 24 -12 33 -1C24 7 9 8 0 0Z" fill="url(#sp-leaf)" />
                    <path d="M3 -.4Q17 -3 29 -1" stroke="#fff" strokeOpacity=".38" strokeWidth="1" fill="none" strokeLinecap="round" />
                  </g>
                )
              })}
              {plant.bud && <ellipse cx={at(1).x} cy={at(1).y - 5} rx="5" ry="8" fill="var(--ux-accent-b)" transform={`rotate(${pose.bend} ${at(1).x} ${at(1).y})`} />}
              {spots.map((f, k) => {
                const p = at(f.t), grown = Math.max(0, pose.grow * 3 - 2) * f.r
                return (
                  <g key={k} transform={`translate(${(p.x + f.lean).toFixed(1)} ${(p.y - (k ? 12 : 4)).toFixed(1)}) rotate(${pose.bend * 1.2}) scale(${grown.toFixed(3)})`}>
                    {k > 0 && <path d={`M0 0Q${-f.lean * 0.4} 10 ${-f.lean / f.r} ${12 / f.r}`} stroke="url(#sp-stem)" strokeWidth="3.5" fill="none" />}
                    {Array.from({ length: 8 }, (_, i) => <ellipse key={i} cx="0" cy="-12" rx="6.4" ry="11.5" fill="var(--ux-accent-b)" fillOpacity=".82" stroke="#fff" strokeOpacity=".35" strokeWidth=".7" transform={`rotate(${i * 45})`} />)}
                    <circle r="6.6" fill="#ffc53d" /><circle r="3" fill="#fff" fillOpacity=".6" cx="-1.5" cy="-1.5" />
                  </g>
                )
              })}
            </>
          )}
          <ellipse cx={X} cy={GROUND} rx="33" ry="6" fill="#3a2a22" />
          <path d={`M${X - 38} ${GROUND - 5}H${X + 38}L${X + 28} ${H - 5}Q${X + 27} ${H} ${X + 22} ${H}H${X - 22}Q${X - 27} ${H} ${X - 28} ${H - 5}Z`} fill="url(#sp-pot)" stroke="var(--color-text-tertiary)" strokeOpacity=".5" />
        </svg>
        <div className="min-w-0 flex-1">
          <p className="text-caption text-text-tertiary">Your streak plant</p>
          <p className="mt-1 text-title text-text-primary">{streak} day{streak === 1 ? '' : 's'}</p>
          <p className="mt-1 text-body text-text-secondary">{plantLine(streak, today)}</p>
          {best > streak && <p className="mt-2 text-caption text-text-tertiary">Your tallest so far: {best} days.</p>}
        </div>
      </div>
    </section>
  )
}
