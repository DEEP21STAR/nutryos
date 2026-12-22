import { useEffect, useRef } from 'react'
import { hapticTap } from '@/lib/haptics'

const GAP = 11 // px between marks

/**
 * A ruler to slide under a pointer, beside the number box it feeds. It never fills in an answer by itself:
 * until it is touched the box stays empty. The box is the keyboard and screen-reader way in, so this is hidden from both.
 */
export function RulerDial({ value, onChange, min, max, step, start, color }: { value: string; onChange: (v: string) => void; min: number; max: number; step: number; start: number; color: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const hand = useRef(false)
  const drag = useRef<{ x: number; left: number } | null>(null)
  const count = Math.round((max - min) / step)
  const num = parseFloat(value)
  const known = Number.isFinite(num)

  // typed numbers move the ruler; the hand's own movement does not fight itself
  useEffect(() => {
    const el = ref.current
    if (!el || hand.current) return
    const v = known ? Math.max(min, Math.min(max, num)) : start
    el.scrollLeft = ((v - min) / step) * GAP
  }, [num, known, min, max, step, start])

  function read() {
    const el = ref.current
    if (!el || !hand.current) return
    const v = String(+(min + Math.max(0, Math.min(count, Math.round(el.scrollLeft / GAP))) * step).toFixed(1))
    if (v !== value) { onChange(v); hapticTap() }
  }
  const take = () => { hand.current = true; if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur() }

  return (
    <div className="relative" aria-hidden="true" data-testid="ruler" style={{ opacity: known ? 1 : 0.6, transition: 'opacity .3s' }}>
      <div ref={ref} onScroll={read} onTouchStart={take} onWheel={take} onScrollEnd={() => { if (!drag.current) hand.current = false }}
        onPointerDown={(e) => { if (e.pointerType !== 'mouse') return; take(); drag.current = { x: e.clientX, left: e.currentTarget.scrollLeft }; e.currentTarget.setPointerCapture(e.pointerId) }}
        onPointerMove={(e) => { if (drag.current) e.currentTarget.scrollLeft = drag.current.left - (e.clientX - drag.current.x) }}
        onPointerUp={() => { drag.current = null; read(); hand.current = false }}
        className="ruler h-[74px] cursor-grab select-none overflow-x-auto overflow-y-hidden active:cursor-grabbing">
        <svg height="74" className="block overflow-visible text-text-tertiary" style={{ width: `calc(100% + ${count * GAP}px)` }}>
          <svg x="50%" className="overflow-visible" style={{ transform: `translateX(-${(count * GAP) / 2}px)` }}>
            {Array.from({ length: count + 1 }, (_, i) => {
              const k = Math.round(min / step) + i, big = k % 10 === 0, mid = k % 5 === 0 // long marks fall on round numbers
              return (
                <g key={i}>
                  <line x1={i * GAP} x2={i * GAP} y1="8" y2={big ? 38 : mid ? 30 : 23} stroke="currentColor" strokeWidth={big ? 2.2 : 1.3} strokeLinecap="round" opacity={big ? 1 : 0.55} />
                  {big && <text x={i * GAP} y="60" textAnchor="middle" fontSize="15" fill="currentColor">{+(min + i * step).toFixed(1)}</text>}
                </g>
              )
            })}
          </svg>
        </svg>
      </div>
      <div className="pointer-events-none absolute left-1/2 top-0 h-[46px] w-[4px] -translate-x-1/2 rounded-full" style={{ background: color, boxShadow: `0 0 12px ${color}` }} />
    </div>
  )
}
