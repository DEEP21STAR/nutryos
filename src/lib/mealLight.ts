import type { MacroTotals } from '@/lib/types'
import { MACRO_COLORS } from '@/components/TodayRing'
import { RINGS } from '@/lib/introParticles'
import { expectLanding } from '@/lib/effects'

/** Calories each macro brings, as shares of the seal's rim (4/9/4 kcal per gram). Even thirds when nothing is known. */
export function macroShares(t: Pick<MacroTotals, 'proteinG' | 'fatG' | 'carbsG'>): [number, number, number] {
  const p = Math.max(0, t.proteinG) * 4, f = Math.max(0, t.fatG) * 9, c = Math.max(0, t.carbsG) * 4, s = p + f + c
  return s > 0 ? [p / s, f / s, c / s] : [1 / 3, 1 / 3, 1 / 3]
}

const LAND = 1.55, END = 2.35

/**
 * The finish of logging a meal: a seal stamps down with the meal's real calories, its rim split by real macros,
 * then it breaks into light that flies into the matching Today rings. Decoration only; never blocks a tap.
 */
export function playMealLight(t: MacroTotals, onStamp: () => void) {
  document.getElementById('meal-light')?.remove()
  const el = document.createElement('canvas')
  el.id = 'meal-light'; el.setAttribute('aria-hidden', 'true')
  el.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:95;pointer-events:none'
  document.body.append(el)
  const c = el.getContext('2d')
  if (!c) { el.remove(); onStamp(); return }
  expectLanding(LAND)
  const share = macroShares(t), cols = [MACRO_COLORS.protein, MACRO_COLORS.fat, MACRO_COLORS.carbs], TAU = Math.PI * 2
  const W = innerWidth, H = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2), R = Math.min(92, W * 0.24), cx = W / 2, cy = H * 0.46
  el.width = W * dpr; el.height = H * dpr
  const font = getComputedStyle(document.body).getPropertyValue('--font-display') || 'sans-serif'
  // each spark leaves the rim in its macro's colour and lands on that macro's ring; every third feeds the calorie ring
  const sparks = Array.from({ length: 420 }, (_, i) => {
    const u = (i + Math.random()) / 420, m = u < share[0] ? 0 : u < share[0] + share[1] ? 1 : 2, a = u * TAU - Math.PI / 2, to = Math.random() * TAU
    return { a, r: R * (0.86 + Math.random() * 0.2), m, ring: i % 3 === 0 ? 0 : m + 1, to, wait: Math.random() * 0.22, bend: (Math.random() - 0.5) * 220, out: 30 + Math.random() * 90, s: 1.1 + Math.random() * 1.7 }
  })
  const clamp = (x: number) => Math.max(0, Math.min(1, x)), io = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2)
  let time = 0, last = 0, stamped = false
  const spot = () => {
    const b = document.querySelector('[data-tour="ring"]')?.getBoundingClientRect()
    if (b && b.width && b.bottom > 0 && b.top < H) return { x: b.left + b.width / 2, y: b.top + b.height / 2, r: b.width / 2 }
    const tab = document.querySelector('[data-tour="tabbar"] button')?.getBoundingClientRect() // another tab is open: feed the Today button
    return tab ? { x: tab.left + tab.width / 2, y: tab.top + tab.height / 2, r: 16 } : { x: W / 2, y: 0, r: 40 }
  }
  function frame(now: number) {
    time += Math.min(last ? (now - last) / 1000 : 0, 0.1); last = now
    const g = c!
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H)
    const drop = clamp(time / 0.3), size = 1 + (1 - drop * drop) * 1.1 - (time > 0.3 ? 0.07 * Math.sin(clamp((time - 0.3) / 0.25) * Math.PI) : 0)
    const gone = clamp((time - 0.95) / 0.22), seal = drop * (1 - gone)
    if (!stamped && time >= 0.3) { stamped = true; onStamp() }
    if (seal > 0) {
      g.save(); g.translate(cx, cy); g.scale(size, size); g.rotate((1 - drop) * -0.35); g.globalAlpha = seal
      const face = g.createRadialGradient(-R * 0.3, -R * 0.4, 0, 0, 0, R * 1.1)
      face.addColorStop(0, '#17303a'); face.addColorStop(1, '#070d15')
      g.shadowColor = 'rgba(0,229,160,0.55)'; g.shadowBlur = 46; g.fillStyle = face; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill(); g.shadowBlur = 0
      g.lineWidth = R * 0.1; g.lineCap = 'butt'
      let a = -Math.PI / 2
      share.forEach((s, i) => { const b = a + s * TAU * clamp((time - 0.12) / 0.5); g.strokeStyle = cols[i]; g.beginPath(); g.arc(0, 0, R * 0.93, a, Math.max(a, b - 0.05)); g.stroke(); a += s * TAU })
      const tick = clamp((time - 0.32) / 0.25)
      g.strokeStyle = '#6ef3c8'; g.lineWidth = R * 0.075; g.lineCap = g.lineJoin = 'round'
      g.setLineDash([R, R]); g.lineDashOffset = R * (1 - tick); g.beginPath(); g.moveTo(-R * 0.2, -R * 0.38); g.lineTo(-R * 0.04, -R * 0.23); g.lineTo(R * 0.24, -R * 0.54); g.stroke(); g.setLineDash([])
      g.fillStyle = '#f4fffb'; g.textAlign = 'center'; g.textBaseline = 'middle'
      g.font = `700 ${R * 0.46}px ${font}`; g.fillText(Math.round(t.calories * io(clamp((time - 0.15) / 0.55))).toLocaleString('en-NZ'), 0, R * 0.12)
      g.font = `600 ${R * 0.19}px ${font}`; g.fillStyle = '#a9d9cd'; g.fillText('kcal logged', 0, R * 0.48)
      g.restore()
    }
    const ring = clamp((time - 0.3) / 0.5)
    if (ring > 0 && ring < 1) { g.globalAlpha = 0.6 * (1 - ring); g.strokeStyle = '#6ef3c8'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, R * (1 + ring * 1.3), 0, TAU); g.stroke() }
    if (time > 0.9) {
      const to = spot()
      g.globalCompositeOperation = 'lighter'
      for (const s of sparks) {
        const k = clamp((time - 0.92 - s.wait) / 0.62), e = io(k), fade = 1 - clamp((time - LAND - s.wait - 0.15) / 0.45)
        if (k <= 0 || fade <= 0) continue
        const r = s.r + s.out * Math.sin(Math.PI * Math.min(1, k * 1.4)) * (1 - e), rr = to.r * RINGS[s.ring].r
        const x0 = cx + Math.cos(s.a) * r, y0 = cy + Math.sin(s.a) * r, x1 = to.x + Math.cos(s.to) * rr, y1 = to.y + Math.sin(s.to) * rr
        const x = x0 + (x1 - x0) * e + s.bend * Math.sin(Math.PI * e), y = y0 + (y1 - y0) * e
        g.globalAlpha = fade * 0.9; g.fillStyle = s.ring === 0 ? '#00e5a0' : cols[s.m]
        g.beginPath(); g.arc(x, y, s.s * (1 + 0.8 * Math.sin(Math.PI * k)), 0, TAU); g.fill()
        g.globalAlpha = fade * 0.13; g.beginPath(); g.arc(x, y, s.s * 4.5, 0, TAU); g.fill()
      }
      g.globalCompositeOperation = 'source-over'
    }
    g.globalAlpha = 1
    if (time < END && el.isConnected) requestAnimationFrame(frame)
    else el.remove()
  }
  requestAnimationFrame(frame)
  setTimeout(() => el.remove(), 6000) // a hidden tab pauses frames; never leave it behind
}
