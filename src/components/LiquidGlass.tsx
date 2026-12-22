import { useEffect, useRef } from 'react'
import { COLS, isStill, newLiquid, splash, step } from '@/lib/liquid'
import { startPour } from '@/lib/sounds'
import { hapticTap } from '@/lib/haptics'

// Glass drawn in a 72 x 96 box, with room above for the pour and at the sides for splashes.
const BOX = { x: -12, y: -26, w: 96, h: 126 }
const TOP = 14, BOTTOM = 89

function glassPath(c: CanvasRenderingContext2D) {
  c.beginPath(); c.moveTo(8, 4); c.lineTo(64, 4); c.lineTo(58.5, 84); c.quadraticCurveTo(58, 92, 50, 92); c.lineTo(22, 92); c.quadraticCurveTo(14, 92, 13.5, 84); c.closePath()
}

/**
 * A glass of real liquid: it rises to the true amount, sloshes, and settles, then stops drawing.
 * Drag to tip it, hold it still to pour. The +Glass and +Bottle buttons do the same job for keyboards.
 */
export function LiquidGlass({ ml, goal, onPour, onPouring }: { ml: number; goal: number; onPour: (ml: number) => void; onPouring: (ml: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const live = useRef({ ml, goal, onPour, onPouring })
  const wake = useRef<(why?: 'added') => void>(() => {})
  const before = useRef(ml)
  useEffect(() => {
    live.current = { ml, goal, onPour, onPouring }
    if (ml !== before.current) { const added = ml > before.current; before.current = ml; wake.current(added ? 'added' : undefined) }
  })

  useEffect(() => {
    const canvas = ref.current, c = canvas?.getContext('2d')
    if (!canvas || !c) return
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const fill = (v: number) => Math.min(1, v / live.current.goal)
    const q = newLiquid(still ? fill(live.current.ml) : 0)
    const drops: { x: number; y: number; vx: number; vy: number; r: number }[] = []
    const bubbles: { x: number; y: number; r: number; s: number }[] = []
    let raf = 0, last = 0, left = 0, tilt = 0, phone = 0, stream = 0, streamUntil = 0, poured = 0, holding = false
    let water: ReturnType<typeof startPour> | null = null
    let press: { id: number; x: number; y: number; moved: boolean; timer: number } | null = null

    const surface = (x: number) => { // y of the water at x (0..72)
      const base = BOTTOM - (BOTTOM - TOP) * q.level, f = Math.max(0, Math.min(COLS - 1.001, ((x - 8) / 56) * (COLS - 1))), i = Math.floor(f)
      return Math.min(BOTTOM + 3, base + Math.tan(q.angle) * (x - 36) * Math.min(1, q.level * 5) - (q.h[i] + (q.h[i + 1] - q.h[i]) * (f - i)) * Math.min(1, q.level * 7))
    }
    function draw(now: number) {
      const cv = canvas!, g = c!, dpr = Math.min(window.devicePixelRatio || 1, 2.5), w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr)
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h }
      const k = w / BOX.w
      g.setTransform(k, 0, 0, k, -BOX.x * k, -BOX.y * k)
      g.clearRect(BOX.x, BOX.y, BOX.w, BOX.h)
      glassPath(g); g.fillStyle = 'rgba(96,165,250,0.09)'; g.fill()
      g.save(); glassPath(g); g.clip()
      if (q.level > 0.003) {
        const shape = (dx: number, dy: number) => { g.beginPath(); g.moveTo(4, 96); for (let x = 4; x <= 68; x += 1.6) g.lineTo(x, surface(x + dx) + dy); g.lineTo(68, 96); g.closePath() }
        shape(-9, -1.8); g.fillStyle = '#1d4ed8'; g.fill() // the far edge of the surface
        const y0 = BOTTOM - (BOTTOM - TOP) * q.level, body = g.createLinearGradient(0, y0 - 6, 0, 92)
        body.addColorStop(0, '#8be0ff'); body.addColorStop(0.16, '#38a8f8'); body.addColorStop(1, '#1e40af')
        shape(0, 0); g.fillStyle = body; g.fill()
        g.save(); shape(0, 0); g.clip()
        g.globalCompositeOperation = 'lighter'
        for (let i = 0; i < 3; i++) { // light bent through moving water
          const x = 20 + i * 15 + Math.sin(now / 900 + i * 2) * 4 + q.angle * 26, l = g.createLinearGradient(x - 5, 0, x + 5, 0)
          l.addColorStop(0, 'rgba(160,225,255,0)'); l.addColorStop(0.5, 'rgba(160,225,255,0.17)'); l.addColorStop(1, 'rgba(160,225,255,0)')
          g.fillStyle = l; g.beginPath(); g.moveTo(x - 4, 0); g.lineTo(x + 5, 0); g.lineTo(x + 1 - q.angle * 20, 96); g.lineTo(x - 9 - q.angle * 20, 96); g.fill()
        }
        g.globalCompositeOperation = 'source-over'
        g.lineWidth = 0.7; g.strokeStyle = 'rgba(224,247,255,0.75)'
        for (const b of bubbles) { g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.stroke() }
        g.restore()
        g.beginPath(); for (let x = 4; x <= 68; x += 1.6) g.lineTo(x, surface(x)); g.strokeStyle = 'rgba(235,250,255,0.95)'; g.lineWidth = 1.3; g.stroke()
      }
      g.restore()
      if (stream > 0.02) { // the pour
        const end = surface(36) + 1, wob = Math.sin(now / 60) * 0.5, r = 2.6 * stream, l = g.createLinearGradient(33, 0, 39, 0)
        l.addColorStop(0, '#4db7fb'); l.addColorStop(0.45, '#e6f8ff'); l.addColorStop(1, '#2f8ff0')
        g.fillStyle = l; g.beginPath(); g.moveTo(36 - r * 1.3, BOX.y); g.lineTo(36 + r * 1.3, BOX.y); g.quadraticCurveTo(36 + r * 0.6 + wob, (BOX.y + end) / 2, 36 + r * 0.9, end); g.lineTo(36 - r * 0.9, end); g.quadraticCurveTo(36 - r * 0.6 + wob, (BOX.y + end) / 2, 36 - r * 1.3, BOX.y); g.fill()
      }
      g.fillStyle = '#8bd8ff'; for (const d of drops) { g.beginPath(); g.arc(d.x, d.y, d.r, 0, 7); g.fill() }
      glassPath(g); const rim = g.createLinearGradient(8, 0, 64, 92); rim.addColorStop(0, '#d6f2ff'); rim.addColorStop(0.5, '#7cc4fb'); rim.addColorStop(1, '#4f9cf3')
      g.strokeStyle = rim; g.lineWidth = 2.2; g.lineJoin = 'round'; g.stroke()
      g.strokeStyle = 'rgba(186,230,253,0.65)'; g.lineWidth = 1.3; g.lineCap = 'round'
      for (const t of [0.25, 0.5, 0.75]) { const y = BOTTOM - (BOTTOM - TOP) * t; g.beginPath(); g.moveTo(53, y); g.lineTo(58.5, y); g.stroke() }
      g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(15.5, 13); g.lineTo(19, 68); g.stroke()
    }
    function frame(now: number) {
      const dt = Math.min(last ? (now - last) / 1000 : 0.016, 0.05)
      last = now
      const pouring = holding || now < streamUntil, target = fill(live.current.ml + poured), lean = tilt + phone
      if (holding) {
        const was = Math.floor(poured / 50)
        poured = Math.min(1500, poured + dt * 170)
        if (Math.floor(poured / 50) !== was) hapticTap()
        live.current.onPouring(Math.round(poured / 10) * 10)
        water?.(target)
      }
      stream += ((pouring ? 1 : 0) - stream) * Math.min(1, dt * 12)
      if (stream > 0.4) {
        splash(q, 0.5 + (Math.random() - 0.5) * 0.12, -26 * stream)
        if (Math.random() < 0.35 && drops.length < 24) drops.push({ x: 36, y: surface(36), vx: (Math.random() - 0.5) * 46, vy: -34 - Math.random() * 40, r: 0.6 + Math.random() * 0.9 })
        if (Math.random() < 0.4 && bubbles.length < 16) bubbles.push({ x: 28 + Math.random() * 16, y: Math.min(86, surface(36) + 10 + Math.random() * 22), r: 0.7 + Math.random() * 1.7, s: 9 + Math.random() * 12 })
      }
      for (left += dt; left > 0; left -= 1 / 120) step(q, lean, target)
      for (let i = drops.length; i--;) { const d = drops[i]; d.vy += 210 * dt; d.x += d.vx * dt; d.y += d.vy * dt; if (d.vy > 0 && d.y > surface(d.x)) { if (d.x > 10 && d.x < 62) splash(q, (d.x - 8) / 56, -7); drops.splice(i, 1) } }
      for (let i = bubbles.length; i--;) { const b = bubbles[i]; b.y -= b.s * dt; b.x += Math.sin(now / 180 + b.s) * dt * 5; if (b.y < surface(b.x) + b.r) bubbles.splice(i, 1) }
      draw(now)
      if (!pouring && !press && stream < 0.02 && !drops.length && !bubbles.length && isStill(q, lean, target)) { raf = 0; last = 0; return }
      raf = requestAnimationFrame(frame)
    }
    const start = () => { if (!raf) raf = requestAnimationFrame(frame) }
    wake.current = (why) => {
      if (still) { q.level = fill(live.current.ml); draw(0); return }
      if (why === 'added' && !poured) streamUntil = performance.now() + 650
      poured = 0
      start()
    }
    const down = (e: PointerEvent) => {
      if (e.button) return
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, timer: window.setTimeout(() => { if (press && !press.moved) { holding = true; hapticTap(); water = startPour() } }, 280) }
      canvas.setPointerCapture(e.pointerId)
      if (!still) start()
    }
    const move = (e: PointerEvent) => {
      if (!press || press.id !== e.pointerId || holding) return
      const dx = e.clientX - press.x
      if (Math.abs(dx) > 7) { press.moved = true; clearTimeout(press.timer) }
      if (press.moved) tilt = Math.max(-0.5, Math.min(0.5, dx * 0.011))
    }
    const end = () => {
      if (!press) return
      clearTimeout(press.timer); press = null; tilt = 0
      if (!holding) return
      holding = false
      water?.(null); water = null
      const amount = Math.round(poured / 10) * 10
      live.current.onPouring(0)
      if (amount > 0) live.current.onPour(amount)
      else poured = 0
    }
    // the browser took over (a page scroll): keep nothing that was not let go on purpose
    const cancel = () => { if (holding) { holding = false; poured = 0; live.current.onPouring(0) } end() }
    const noMenu = (e: Event) => e.preventDefault()
    let base: number | null = null
    const lean = (e: DeviceOrientationEvent) => {
      if (e.gamma === null) return
      base = base === null ? e.gamma : base + (e.gamma - base) * 0.01
      const next = Math.max(-0.45, Math.min(0.45, ((e.gamma - base) * Math.PI) / 180))
      if (Math.abs(next - phone) > 0.02) { phone = next; if (seen) start() }
    }
    let seen = false
    const eye = new IntersectionObserver(([x]) => { const first = !seen && x.isIntersecting; seen = x.isIntersecting; if (first && !still) start() })
    eye.observe(canvas)
    if (still) draw(0)
    canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', cancel); canvas.addEventListener('contextmenu', noMenu)
    if (!still) window.addEventListener('deviceorientation', lean)
    return () => {
      cancelAnimationFrame(raf); eye.disconnect(); if (press) clearTimeout(press.timer); water?.(null)
      wake.current = () => {}
      canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', end); canvas.removeEventListener('pointercancel', cancel); canvas.removeEventListener('contextmenu', noMenu)
      window.removeEventListener('deviceorientation', lean)
    }
  }, [])

  return (
    <div className="relative -my-2 h-[136px] w-[104px] shrink-0" role="progressbar" aria-label="Water today" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={ml} aria-valuetext={`${(ml / 1000).toFixed(2)} of ${(goal / 1000).toFixed(1)} litres`}>
      <canvas ref={ref} data-testid="liquid-glass" aria-hidden="true" className="h-full w-full cursor-grab touch-pan-y select-none active:cursor-grabbing" style={{ WebkitTouchCallout: 'none' }} />
    </div>
  )
}
