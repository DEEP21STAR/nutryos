import { useEffect, useRef, useState } from 'react'
import { SplashAurora } from '@/components/SplashAurora'
import { playBrandChime } from '@/lib/chime'
import { getCachedDisplayName } from '@/lib/displayNameCache'
import { buildParticles, hexToRgb } from '@/lib/introParticles'

/**
 * The opening film: dust gathers into a plate of food, the camera dives in, the food breaks into light,
 * the light becomes the calorie ring, and the ring flies onto the real Today ring underneath.
 * Touch, mouse and tilt stir the light and turn the plate. Falls back through `onFail` (the caller plays the classic opening) when WebGL is missing.
 */
const VERT = `
attribute vec3 aDust; attribute vec3 aPlate; attribute vec2 aRing; attribute vec3 aCa; attribute vec3 aCb; attribute vec2 aS;
uniform vec2 uView; uniform vec2 uC; uniform float uT; uniform float uGather; uniform float uRing; uniform float uCam; uniform float uPitch;
uniform float uSpin; uniform float uR; uniform float uF; uniform float uDpr; uniform float uAlpha; uniform float uBloom; uniform vec3 uPtr;
varying vec3 vCol; varying float vA;
float ease(float x){ x = clamp(x, 0.0, 1.0); return x * x * x * (x * (x * 6.0 - 15.0) + 10.0); }
void main() {
  float seed = aS.x;
  float g = ease((uGather - seed * 0.42) / 0.58);
  float ang = atan(aRing.x, -aRing.y) / 6.28318 + 0.5;
  float r = ease((uRing - (seed * 0.22 + ang * 0.2)) / 0.58);
  // dust drifts and turns slowly
  float da = uT * (0.05 + seed * 0.07);
  vec3 d = vec3(aDust.x * cos(da) - aDust.z * sin(da), aDust.y + 0.05 * sin(uT * 0.8 + seed * 40.0), aDust.x * sin(da) + aDust.z * cos(da));
  float cs = cos(uSpin), sn = sin(uSpin);
  vec3 f = vec3(aPlate.x * cs - aPlate.z * sn, aPlate.y - 0.05, aPlate.x * sn + aPlate.z * cs);
  f.y += 0.006 * sin(uT * 3.0 + seed * 60.0);
  // dust winds in along a spiral
  float w = (1.0 - g) * 2.4 * g;
  vec3 p = mix(d, f, g);
  p = vec3(p.x * cos(w) - p.z * sin(w), p.y + 0.35 * sin(3.14159 * g) * (seed - 0.3), p.x * sin(w) + p.z * cos(w));
  // food lifts off the plate as it turns to light
  p.y += sin(3.14159 * r) * (0.5 + seed * 0.9);
  float cp = cos(uPitch), sp = sin(uPitch);
  vec3 q = vec3(p.x, p.y * cp + p.z * -sp, p.z * cp + p.y * sp);
  float z = uCam - q.z;
  float persp = uF / max(z, 0.05);
  vec2 a = uC + vec2(q.x, -q.y) * persp;
  float sw = (1.0 - r) * 2.6;
  vec2 rg = aRing * uR * (1.0 + sin(3.14159 * r) * (0.5 * seed + 0.12));
  rg = vec2(rg.x * cos(sw) - rg.y * sin(sw), rg.x * sin(sw) + rg.y * cos(sw));
  vec2 s = mix(a, uC + rg, r);
  vec2 away = s - uPtr.xy;
  float near2 = exp(-dot(away, away) / 5200.0) * uPtr.z;
  s += normalize(away + 0.001) * near2 * (26.0 + 60.0 * seed) + vec2(-away.y, away.x) * near2 * 0.35;
  gl_Position = vec4(s.x / uView.x * 2.0 - 1.0, 1.0 - s.y / uView.y * 2.0, 0.0, 1.0);
  float near = smoothstep(0.12, 0.6, z);
  float size = mix(clamp(aS.y * persp * mix(0.0105, 0.0145, g), 1.0, 11.0), aS.y * max(uR / 130.0, 0.5) * 2.1, r);
  gl_PointSize = size * uDpr * (1.0 + 1.1 * sin(3.14159 * r)) * mix(1.0, 7.0, uBloom);
  vec3 dust = mix(vec3(0.55, 0.95, 0.9), aCb, 0.45);
  vec3 c = mix(mix(dust, aCa, g), aCb, smoothstep(0.1, 0.7, r));
  c += vec3(0.7) * sin(3.14159 * r) * step(0.7, seed);
  float tw = 0.75 + 0.25 * sin(uT * (2.0 + seed * 4.0) + seed * 80.0);
  // particles facing away from the light are dimmer, which gives the food its shape
  float shade = mix(1.0, 0.55 + 0.45 * smoothstep(-0.7, 0.6, q.z + aPlate.y * 1.5), g * (1.0 - r));
  vA = uAlpha * mix(mix(0.5 * tw, 0.85, g) * near, 0.7, r) * mix(1.0, 0.075 * max(g, r), uBloom);
  vCol = c * shade;
}`
const FRAG = `
precision mediump float;
varying vec3 vCol; varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = smoothstep(1.0, 0.1, d) * vA;
  gl_FragColor = vec4(vCol * a, a * 0.55);
}`

/** The title's own light: streams off the ring, writes the letters, and is pulled back in as the ring leaves. */
const TITLE_VERT = `
attribute vec2 aFrom; attribute vec2 aTo; attribute vec3 aC; attribute vec2 aS;
uniform vec2 uView; uniform vec2 uC; uniform float uR; uniform float uT; uniform float uW; uniform float uDpr; uniform float uHeat; uniform vec3 uPtr;
varying vec3 vCol; varying float vA;
void main() {
  float order = clamp(aTo.x / uView.x, 0.0, 1.0);
  float k = clamp((uW - order * 0.35 - aS.x * 0.2) / 0.45, 0.0, 1.0);
  k = k * k * (3.0 - 2.0 * k);
  vec2 from = uC + aFrom * uR;
  float arc = sin(3.14159 * k);
  vec2 s = mix(from, aTo, k) + vec2(sin(aS.x * 40.0 + uT * 3.0), cos(aS.x * 31.0 + uT * 2.0)) * arc * (18.0 + 46.0 * aS.x);
  s.x += arc * (aS.x - 0.5) * 150.0;
  s += vec2(sin(uT * 5.0 + aS.x * 90.0), cos(uT * 4.0 + aS.x * 70.0)) * 0.7 * k;
  vec2 away = s - uPtr.xy;
  float n = exp(-dot(away, away) / 2600.0) * uPtr.z;
  s += normalize(away + 0.001) * n * (20.0 + 70.0 * aS.x);
  gl_Position = vec4(s.x / uView.x * 2.0 - 1.0, 1.0 - s.y / uView.y * 2.0, 0.0, 1.0);
  gl_PointSize = aS.y * uDpr * (1.5 + 2.4 * arc);
  vCol = mix(aC, vec3(1.0), 0.25 + 0.55 * arc);
  vA = smoothstep(0.0, 0.08, k) * mix(0.9, uHeat, smoothstep(0.85, 1.0, k));
}`

/** Seconds. `short` is every opening after the first. */
const FULL = { gather: [0.7, 2.5], dive: [3.3, 4.7], ring: [3.7, 5.2], word: 4.8, write: 1.25, chime: 5.3, smile: 6.3, fly: [7.8, 8.7], end: 8.9 } as const
const SHORT = { gather: [99, 100], dive: [99, 100], ring: [0.1, 1.1], word: 0.8, write: 0.9, chime: 0.9, smile: 1.85, fly: [2.9, 3.6], end: 3.8 } as const

const LETTERS = [['N', '#00e5a0'], ['U', '#00d4c4'], ['T', '#10d8ff'], ['R', '#8b5cf6'], ['Y', '#c040ff'], ['O', '#00e5a0'], ['S', '#ffb800']] as const

const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
const span = (t: number, [a, b]: readonly [number, number]) => clamp01((t - a) / (b - a))
const smooth = (x: number) => x * x * (3 - 2 * x)
const inOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)

function greetingPeriod(): string {
  const h = new Date().getHours()
  return h >= 5 && h < 12 ? 'morning' : h >= 12 && h < 17 ? 'afternoon' : 'evening'
}

/** Where the real Today ring is, or null when another screen (such as setup) is underneath. */
function landingSpot(): { x: number; y: number; r: number } | null {
  const b = document.querySelector('[data-tour="ring"]')?.getBoundingClientRect()
  return b && b.width > 0 && b.top < window.innerHeight && b.bottom > 0 ? { x: b.left + b.width / 2, y: b.top + b.height / 2, r: b.width / 2 } : null
}

type Attr = readonly (readonly [string, number])[]
function program(gl: WebGLRenderingContext, vert: string, attrs: Attr, data: Float32Array) {
  const prog = gl.createProgram()
  for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const sh = gl.createShader(type)
    if (!sh) return null
    gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(prog, sh); gl.deleteShader(sh)
  }
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null
  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
  const stride = attrs.reduce((n, [, k]) => n + k, 0)
  const at = attrs.map(([name, n]) => [gl.getAttribLocation(prog, name), n] as const)
  const known = new Map<string, WebGLUniformLocation | null>()
  const loc = (n: string) => { if (!known.has(n)) known.set(n, gl.getUniformLocation(prog, n)); return known.get(n)! }
  return {
    use() {
      gl.useProgram(prog)
      gl.bindBuffer(gl.ARRAY_BUFFER, buf)
      for (let k = 0; k < 8; k++) gl.disableVertexAttribArray(k)
      let off = 0
      for (const [l, n] of at) { if (l >= 0) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, stride * 4, off * 4) } off += n }
    },
    set(values: Record<string, number | readonly number[]>) {
      for (const [n, v] of Object.entries(values)) {
        if (typeof v === 'number') gl.uniform1f(loc(n), v)
        else if (v.length === 2) gl.uniform2f(loc(n), v[0], v[1])
        else gl.uniform3f(loc(n), v[0], v[1], v[2])
      }
    },
    free() { gl.deleteBuffer(buf); gl.deleteProgram(prog) },
  }
}
const FILM_ATTRS: Attr = [['aDust', 3], ['aPlate', 3], ['aRing', 2], ['aCa', 3], ['aCb', 3], ['aS', 2]]
const TITLE_ATTRS: Attr = [['aFrom', 2], ['aTo', 2], ['aC', 3], ['aS', 2]]

/** Draws the O for this instant: `grin` 0 is the closed ring, 1 is the smile (it may overshoot a little), `wink` closes one eye. */
function face(el: HTMLElement | null, grin: number, wink: number, wave: number, t: number) {
  if (!el) return
  const [arc, glint, core, left, right, ripple] = el.querySelectorAll<SVGElement>('.ni-part')
  const g = clamp01(grin), len = 100 - 64 * grin
  arc.setAttribute('stroke-dasharray', `${len} ${100 - len}`)
  arc.setAttribute('stroke-dashoffset', String(len / 2))
  // a bright point runs round the ring, then to and fro along the smile
  const at = g < 0.5 ? (t * 55) % 100 : 50 + Math.sin(t * 3.2) * (len / 2 - 5) - 50
  glint.setAttribute('stroke-dashoffset', String(-at))
  core.setAttribute('opacity', String(1 - g))
  core.setAttribute('r', String(16 * (1 - g * 0.8)))
  const eye = clamp01(grin * 1.6 - 0.5)
  left.setAttribute('transform', `translate(33 36) scale(${eye} ${eye})`)
  right.setAttribute('transform', `translate(67 36) scale(${eye * (1 + wink * 0.35)} ${eye * (1 - wink * 0.86)})`)
  ripple.setAttribute('r', String(46 + 150 * (1 - Math.pow(1 - wave, 3))))
  ripple.setAttribute('opacity', String(wave > 0 ? 0.75 * (1 - wave) : 0))
  el.style.transform = `rotate(${(wink * 9 - g * 2).toFixed(2)}deg) scale(${(1 + 0.42 * grin).toFixed(3)})`
}

/** Points sampled from the title's real letters, so the light settles exactly on the type in any font or size. */
function sampleTitle(letters: (HTMLElement | null)[], count: number): Float32Array | null {
  const c = document.createElement('canvas'), ctx = c.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  const spots: number[][] = []
  letters.forEach((el, i) => {
    if (!el) return
    const b = el.getBoundingClientRect(), w = Math.ceil(b.width), h = Math.ceil(b.height)
    if (!w || !h) return
    c.width = w; c.height = h
    if (LETTERS[i][0] === 'O') { ctx.lineWidth = w * 0.15; ctx.beginPath(); ctx.arc(w / 2, h / 2, w * 0.41, 0, Math.PI * 2); ctx.stroke() }
    else { const st = getComputedStyle(el); ctx.font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`; ctx.textBaseline = 'middle'; ctx.fillText(LETTERS[i][0], 0, h / 2 + parseFloat(st.fontSize) * 0.03) }
    const px = ctx.getImageData(0, 0, w, h).data
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 120) spots.push([b.left + x + 0.5, b.top + y + 0.5, i])
  })
  if (!spots.length) return null
  const out = new Float32Array(count * 9)
  for (let n = 0; n < count; n++) {
    const [x, y, i] = spots[Math.floor(Math.random() * spots.length)], a = Math.random() * Math.PI * 2, g = 0.93 + Math.random() * 0.05
    out.set([Math.cos(a) * g, Math.sin(a) * g, x, y, ...hexToRgb(LETTERS[i][1]), Math.random(), 0.7 + Math.random()], n * 9)
  }
  return out
}

export function CinematicIntro({ full, onDone, onFail }: { full: boolean; onDone: () => void; onFail: () => void }) {
  const rootRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const helloRef = useRef<HTMLParagraphElement>(null)
  const lineRef = useRef<HTMLParagraphElement>(null)
  const wordRef = useRef<HTMLDivElement>(null)
  const letterRefs = useRef<(HTMLSpanElement | null)[]>([])
  const mirrorRefs = useRef<(HTMLSpanElement | null)[]>([])
  const skipRef = useRef<HTMLButtonElement>(null)
  const doneRef = useRef(false)
  const [name] = useState(getCachedDisplayName)
  const [period] = useState(greetingPeriod)

  function finish() {
    if (doneRef.current) return
    doneRef.current = true
    onDone()
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const T = full ? FULL : SHORT
    let count = (navigator.hardwareConcurrency || 4) <= 4 ? 14000 : 26000
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false })
    const film = gl && program(gl, VERT, FILM_ATTRS, buildParticles(count))
    if (!gl || !film) { onFail(); return }
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    let title: ReturnType<typeof program> = null, titleTried = false
    const titleCount = Math.round(count * 0.32)
    // touch, mouse and (where the phone allows it without asking) tilt
    const hand = { x: -999, y: -999, on: 0, want: 0, spin: 0, vel: 0, lastX: 0, tiltX: 0, tiltY: 0 }
    const move = (e: PointerEvent) => {
      if (hand.want && (e.buttons || e.pointerType === 'mouse')) hand.vel += (e.clientX - hand.lastX) * (e.buttons ? 0.00045 : 0.00012)
      hand.x = hand.lastX = e.clientX; hand.y = e.clientY; hand.want = 1
    }
    const up = (e: PointerEvent) => { if (e.pointerType !== 'mouse') hand.want = 0 }
    const leave = () => { hand.want = 0 }
    const tilt = (e: DeviceOrientationEvent) => { if (e.gamma !== null && e.beta !== null) { hand.tiltX = Math.max(-1, Math.min(1, e.gamma / 35)); hand.tiltY = Math.max(-1, Math.min(1, (e.beta - 50) / 35)) } }
    const root = rootRef.current!
    root.addEventListener('pointerdown', move); root.addEventListener('pointermove', move)
    root.addEventListener('pointerup', up); root.addEventListener('pointercancel', leave); root.addEventListener('pointerleave', leave)
    window.addEventListener('deviceorientation', tilt)
    let dpr = Math.min(window.devicePixelRatio || 1, 2)
    let raf = 0, last = 0, t = 0, frames = 0, busy = 0, chimed = false
    let target: ReturnType<typeof landingSpot> = null
    // the film can never trap anyone behind it
    const watchdog = setTimeout(finish, T.end * 1000 + 3000)

    const show = (el: HTMLElement | null, o: number, y = 0) => {
      if (el) { el.style.opacity = String(o); el.style.transform = `translateY(${y.toFixed(1)}px)` }
    }
    function frame(now: number) {
      raf = requestAnimationFrame(frame)
      if (document.hidden) { last = now; return }
      // a stalled frame slows the film slightly instead of skipping part of it
      const dt = last ? (now - last) / 1000 : 0
      last = now
      t += Math.min(dt, 0.5) // keeps real time even at 2 frames a second, so a slow phone still reaches the smile before the safety timer
      // slower phones: fewer particles and a softer canvas after a fair sample
      if (++frames <= 24) { busy += dt; if (frames === 24 && busy / 23 > 0.028) { count = Math.round(count * (busy / 23 > 0.07 ? 0.2 : 0.5)); dpr = 1 } }

      const W = window.innerWidth, H = window.innerHeight
      const cw = Math.round(W * dpr), ch = Math.round(H * dpr)
      if (canvas!.width !== cw || canvas!.height !== ch) { canvas!.width = cw; canvas!.height = ch; gl!.viewport(0, 0, cw, ch) }

      const dive = inOut(span(t, T.dive)), fly = inOut(span(t, T.fly))
      if (t < T.fly[0] + 0.1) target = landingSpot()
      const cx = W / 2, cy = H * 0.42, base = Math.min(W * 0.36, H * 0.2, 190)
      const to = target ?? { x: cx, y: cy, r: Math.hypot(W, H) } // nothing to land on: fly through the ring
      const x = cx + (to.x - cx) * fly, y = cy + (to.y - cy) * fly, r = (base + (to.r - base) * fly) * (1 + 0.05 * Math.sin(Math.PI * span(t, [T.smile + 0.1, T.smile + 0.6])))
      const fade = 1 - smooth(span(t, [T.fly[1] - (target ? 0.12 : 0.5), T.end]))

      gl!.clearColor(0, 0, 0, 0)
      gl!.clear(gl!.COLOR_BUFFER_BIT)
      hand.on += (hand.want - hand.on) * Math.min(1, dt * 7)
      hand.vel *= Math.pow(0.05, dt); hand.spin += hand.vel * Math.min(dt * 60, 3)
      const ptr = [hand.x, hand.y, hand.on * (1 - fly)], alpha = smooth(clamp01(t / 0.5)) * fade
      film!.use()
      film!.set({
        uView: [W, H], uC: [x, y], uT: t, uGather: span(t, T.gather), uRing: span(t, T.ring),
        uCam: 3.35 - 0.45 * smooth(span(t, [0, 3.5])) - 1.6 * dive,
        uPitch: 0.42 + 0.3 * smooth(span(t, [0.8, 3.6])) + 0.45 * dive + hand.tiltY * 0.15,
        uSpin: -0.75 + t * 0.26 + dive * 0.7 + hand.spin + hand.tiltX * 0.35,
        uR: r, uF: Math.min(W * 1.24, H * 0.82), uDpr: dpr, uAlpha: alpha, uPtr: ptr, uBloom: 1,
      })
      // a wide, faint pass first gives the food and rings their glow; then the sharp points
      gl!.drawArrays(gl!.POINTS, 0, Math.round(count * 0.3))
      film!.set({ uBloom: 0 })
      gl!.drawArrays(gl!.POINTS, 0, count)

      // the ring's light writes the title, and is drawn back in when the ring leaves
      if (!titleTried && t >= T.word - 0.1) {
        titleTried = true
        const pts = sampleTitle(letterRefs.current, titleCount)
        title = pts && program(gl!, TITLE_VERT, TITLE_ATTRS, pts)
      }
      const back = smooth(span(t, [T.fly[0] - 0.1, T.fly[0] + 0.65]))
      if (title && t >= T.word && back < 1) {
        title.use()
        title.set({ uView: [W, H], uC: [x, y], uR: r, uT: t, uW: span(t, [T.word, T.word + T.write]) * (1 - back), uDpr: dpr, uHeat: 0.9 * (1 - span(t, [T.word + T.write * 0.72, T.smile + 0.05])) + back, uPtr: ptr })
        gl!.drawArrays(gl!.POINTS, 0, titleCount)
      }

      if (stageRef.current) stageRef.current.style.opacity = String(1 - smooth(span(t, [T.fly[0] + 0.15, T.fly[1]])))
      if (full) {
        show(helloRef.current, smooth(span(t, [0.15, 0.7])) * (1 - smooth(span(t, [1.7, 2.1]))), 10 * (1 - smooth(span(t, [0.15, 0.7]))))
        show(lineRef.current, smooth(span(t, [2.3, 2.8])) * (1 - smooth(span(t, [3.7, 4.1]))), 10 * (1 - smooth(span(t, [2.3, 2.8]))))
      } else show(helloRef.current, smooth(span(t, [0.1, 0.5])) * (1 - smooth(span(t, [T.fly[0], T.fly[0] + 0.3]))), 0)
      const out = 1 - smooth(span(t, [T.fly[0], T.fly[0] + 0.35]))
      if (wordRef.current) {
        const w = wordRef.current
        w.style.opacity = t >= T.word ? '1' : '0'
        // a band of light crosses the letters once by itself, then follows the hand or the tilt
        const own = span(t, [T.word + T.write * 0.8, T.word + T.write * 1.6])
        const lit = own < 1 || !hand.on ? own * 1.5 - 0.25 + hand.tiltX * 0.3 * own : (own * 1.5 - 0.25) * (1 - hand.on) + (hand.x / W) * hand.on
        w.style.setProperty('--lit', lit.toFixed(3))
      }
      letterRefs.current.forEach((el, i) => {
        const at = T.word + T.write * (0.4 + i * 0.06), k = smooth(span(t, [at, at + 0.35])), hot = 1 - smooth(span(t, [at + 0.1, at + 0.75]))
        const mirror = mirrorRefs.current[i], o = String(k * (1 - smooth(span(t, [T.fly[0] - 0.1, T.fly[0] + 0.2]))))
        if (el) { el.style.opacity = o; el.style.setProperty('--hot', (hot * k).toFixed(2)) }
        if (mirror) mirror.style.opacity = o
      })
      // the O opens into a smile, looks up, and winks
      const open = span(t, [T.smile, T.smile + 0.42]), grin = open === 0 ? 0 : 1 - Math.pow(1 - open, 3) * Math.cos(open * 5)
      const wink = Math.sin(Math.PI * span(t, [T.smile + 0.62, T.smile + 0.92]))
      for (const el of [letterRefs.current[5], mirrorRefs.current[5]]) face(el, grin, wink, span(t, [T.smile + 0.08, T.smile + 0.95]), t)
      // its neighbours make room
      for (const row of [letterRefs.current, mirrorRefs.current]) row.forEach((el, i) => { if (el && i !== 5) el.style.transform = `translateX(${((i < 5 ? -0.09 : 0.09) * grin).toFixed(3)}em)` })
      if (!chimed && t >= T.chime) { chimed = true; playBrandChime() }
      if (t >= T.fly[0]) {
        if (rootRef.current) rootRef.current.style.pointerEvents = 'none'
        if (skipRef.current) skipRef.current.style.opacity = String(out)
      }
      if (t >= T.end) finish()
    }
    raf = requestAnimationFrame(frame)
    return () => {
      clearTimeout(watchdog); cancelAnimationFrame(raf)
      window.removeEventListener('deviceorientation', tilt)
      for (const n of ['pointerdown', 'pointermove'] as const) root.removeEventListener(n, move)
      root.removeEventListener('pointerup', up); root.removeEventListener('pointercancel', leave); root.removeEventListener('pointerleave', leave)
      film.free(); title?.free()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one film per mount
  }, [])

  return (
    <div ref={rootRef} data-testid="cinematic-intro" className="fixed inset-0 z-[100] touch-none select-none overflow-hidden">
      <div ref={stageRef} className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 80% 55% at 50% 42%, #0a1a1c 0%, #07090f 60%, #05060a 100%)' }}>
        <div className="absolute inset-0 opacity-60"><SplashAurora /></div>
      </div>
      <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />
      <div className="pointer-events-none absolute inset-x-0 top-[68%] px-6 text-center" style={{ fontFamily: 'var(--font-display)', color: '#f2fffb' }}>
        <p ref={helloRef} data-testid="splash-greeting" className="absolute inset-x-6 font-semibold" style={{ opacity: 0, top: full ? 0 : '-54vh', fontSize: 'clamp(24px, 7vw, 38px)', letterSpacing: '0.01em' }}>
          Good {period}{name && <>, <span style={{ color: '#6ef3c8' }}>{name}</span></>}
        </p>
        <p ref={lineRef} aria-hidden="true" className="absolute inset-x-6 top-0 font-semibold" style={{ opacity: 0, fontSize: 'clamp(22px, 6.4vw, 36px)', letterSpacing: '0.01em' }}>Every meal becomes light.</p>
        <div ref={wordRef} aria-hidden="true" className="absolute inset-x-0 top-0" style={{ opacity: 0 }}>
          <Title refs={letterRefs} />
          <div className="ni-mirror"><Title refs={mirrorRefs} /></div>
        </div>
      </div>
      <button ref={skipRef} onClick={finish} className="absolute bottom-[calc(env(safe-area-inset-bottom,0px)+20px)] right-5 z-10 min-h-11 rounded-full border px-5 py-2 text-caption font-semibold"
        style={{ color: '#d9fff4', borderColor: 'rgb(217 255 244 / 0.35)', backgroundColor: 'rgb(5 10 14 / 0.55)' }}>
        Skip
      </button>
    </div>
  )
}

/** NUTRYOS in polished glass. The O is the app's own ring, which opens into a smile. */
function Title({ refs }: { refs: React.RefObject<(HTMLSpanElement | null)[]> }) {
  return (
    <div className="ni-title">
      {LETTERS.map(([ch, color], i) => (
        <span key={i} ref={(el) => { refs.current[i] = el }} className={ch === 'O' ? 'ni-ring' : 'ni-letter'} style={{ ['--c' as string]: color, ['--i' as string]: i / (LETTERS.length - 1), opacity: 0 }}>
          {ch !== 'O' ? ch : (
            <svg viewBox="0 0 100 100" fill="none" strokeLinecap="round">
              <defs><linearGradient id="ni-o" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#d9fff4" /><stop offset="0.35" stopColor="#00e5a0" /><stop offset="0.62" stopColor="#06976f" /><stop offset="1" stopColor="#10d8ff" /></linearGradient></defs>
              {/* both start at the bottom, so the ring opens evenly from the top */}
              <circle className="ni-part" cx="50" cy="50" r="41" pathLength={100} stroke="url(#ni-o)" strokeWidth="15" strokeDasharray="100 100" transform="rotate(90 50 50)" />
              <circle className="ni-part" cx="50" cy="50" r="41" pathLength={100} stroke="#fff" strokeWidth="6" strokeDasharray="0.5 99.5" transform="rotate(90 50 50)" />
              <circle className="ni-part" cx="50" cy="50" r="16" stroke="#6ef3c8" strokeWidth="5" />
              <circle className="ni-part" r="8.5" fill="#eafff8" transform="scale(0)" />
              <circle className="ni-part" r="8.5" fill="#eafff8" transform="scale(0)" />
              <circle className="ni-part" cx="50" cy="50" r="46" stroke="#6ef3c8" strokeWidth="2.5" opacity="0" />
            </svg>
          )}
        </span>
      ))}
    </div>
  )
}
