import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { estimateDepth, prepareDepth } from '@/lib/depth/depthClient'
import { buildMesh, clampAngle, MAX_PITCH, MAX_YAW, normaliseDepth } from '@/lib/depth/depthMesh'

type Phase = 'image' | 'model' | 'depth' | 'ready' | 'failed'

const VS = `
attribute vec2 aUV;
uniform sampler2D uDepth;
uniform mat4 uMVP;
uniform vec2 uScale;
uniform float uRelief;
uniform float uFlat;
varying vec2 vUV;
void main() {
  float z = texture2D(uDepth, aUV).r;
  float zz = mix((z - 0.5) * uRelief, -0.62 * uRelief, uFlat);
  vec3 p = vec3((aUV.x * 2.0 - 1.0) * uScale.x, (1.0 - aUV.y * 2.0) * uScale.y, zz);
  vUV = aUV;
  gl_Position = uMVP * vec4(p, 1.0);
}`
const FS = `
precision mediump float;
uniform sampler2D uColor;
uniform float uDim;
varying vec2 vUV;
void main() { gl_FragColor = vec4(texture2D(uColor, vUV).rgb * uDim, 1.0); }`

type M4 = number[]
const mul = (a: M4, b: M4): M4 => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o }
const persp = (fov: number, asp: number, n: number, f: number): M4 => { const t = 1 / Math.tan(fov / 2); return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0] }
const trans = (x: number, y: number, z: number): M4 => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]
const rotY = (a: number): M4 => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1] }
const rotX = (a: number): M4 => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1] }

/**
 * A progress photo you can turn. The depth is estimated on this device from the single photo, so it is a believable
 * estimate and not a scan: the turn is limited to about 29 degrees and edges are approximate. The photo is never uploaded.
 */
export function DepthViewer({ src, onClose }: { src: string; onClose: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [phase, setPhase] = useState<Phase>('image')
  const [fraction, setFraction] = useState(0)

  useEffect(() => {
    let alive = true, raf = 0
    let cleanup: (() => void) | null = null

    async function run() {
      try {
        const blob = await (await fetch(src)).blob()
        const bmp = await createImageBitmap(blob)
        if (!alive) return
        setPhase('model')
        await prepareDepth((f) => alive && setFraction(f))
        if (!alive) return
        setPhase('depth')
        const dr = await estimateDepth(bmp)
        if (!alive) return
        const depth = normaliseDepth(dr.depth, dr.w, dr.h)
        // Finer where the picture allows (indices are 16-bit, so keep under 65k vertices), plus a full mesh for the dimmed backdrop.
        const cols = Math.min(176, Math.floor(Math.sqrt((60000 * dr.w) / dr.h)) - 1)
        const mesh = buildMesh(depth, dr.w, dr.h, cols, 0.2)
        const backdrop = buildMesh(depth, dr.w, dr.h, cols, 99)
        const canvas = canvasRef.current
        if (!canvas) return
        const gl = canvas.getContext('webgl', { antialias: true, alpha: false })
        if (!gl || gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS) < 1) { setPhase('failed'); return }

        const sh = (type: number, srcText: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, srcText); gl.compileShader(s); return s }
        const prog = gl.createProgram()!
        gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog)
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { setPhase('failed'); return }
        gl.useProgram(prog)

        const uvBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf); gl.bufferData(gl.ARRAY_BUFFER, mesh.uv, gl.STATIC_DRAW)
        const aUV = gl.getAttribLocation(prog, 'aUV'); gl.enableVertexAttribArray(aUV); gl.vertexAttribPointer(aUV, 2, gl.FLOAT, false, 0, 0)
        const idxBuf = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, Uint16Array.from(mesh.index), gl.STATIC_DRAW)
        const bgBuf = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bgBuf); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, Uint16Array.from(backdrop.index), gl.STATIC_DRAW)

        const tex = (unit: number, setup: () => void) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); setup()
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE) }
        tex(0, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp))
        const rgba = new Uint8Array(dr.w * dr.h * 4)
        for (let i = 0; i < depth.length; i++) { const v = Math.round(depth[i] * 255); rgba[i * 4] = v; rgba[i * 4 + 1] = v; rgba[i * 4 + 2] = v; rgba[i * 4 + 3] = 255 }
        tex(1, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, dr.w, dr.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, rgba))
        gl.uniform1i(gl.getUniformLocation(prog, 'uColor'), 0); gl.uniform1i(gl.getUniformLocation(prog, 'uDepth'), 1)
        const uMVP = gl.getUniformLocation(prog, 'uMVP'), uScale = gl.getUniformLocation(prog, 'uScale'), uRelief = gl.getUniformLocation(prog, 'uRelief'), uFlat = gl.getUniformLocation(prog, 'uFlat'), uDim = gl.getUniformLocation(prog, 'uDim')

        const dpr = Math.min(2, window.devicePixelRatio || 1)
        const resize = () => { canvas.width = Math.round(canvas.clientWidth * dpr); canvas.height = Math.round(canvas.clientHeight * dpr); gl.viewport(0, 0, canvas.width, canvas.height) }
        resize()
        const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        let yaw = 0, pitch = 0, ty = 0, tp = 0, lastTouch = -1e9, down = false, px = 0, py = 0
        const onDown = (e: PointerEvent) => { down = true; px = e.clientX; py = e.clientY; canvas.setPointerCapture(e.pointerId) }
        const onMove = (e: PointerEvent) => { if (!down) return; ty = clampAngle(ty + (e.clientX - px) * 0.008, MAX_YAW); tp = clampAngle(tp + (e.clientY - py) * 0.005, MAX_PITCH); px = e.clientX; py = e.clientY; lastTouch = performance.now() }
        const onUp = () => { down = false }
        canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove); canvas.addEventListener('pointerup', onUp); canvas.addEventListener('pointercancel', onUp)
        gl.enable(gl.DEPTH_TEST); gl.clearColor(0.03, 0.04, 0.06, 1)
        setPhase('ready')

        const frame = (now: number) => {
          if (!alive) return
          if (canvas.clientWidth * dpr !== canvas.width || canvas.clientHeight * dpr !== canvas.height) resize()
          if (!calm && now - lastTouch > 2500) { ty = Math.sin(now / 1100) * 0.3; tp = Math.sin(now / 1700) * 0.08 }
          yaw += (ty - yaw) * 0.12; pitch += (tp - pitch) * 0.12
          const ca = canvas.width / canvas.height, a = dr.w / dr.h
          const k = Math.min(0.9, (0.94 * ca) / a)
          const mvp = mul(persp((40 * Math.PI) / 180, ca, 0.1, 20), mul(trans(0, 0, -2.6), mul(rotX(pitch), rotY(yaw))))
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
          gl.uniformMatrix4fv(uMVP, false, new Float32Array(mvp)); gl.uniform2f(uScale, a * k, k); gl.uniform1f(uRelief, 0.5 * k)
          // Backdrop first: a flat, dimmed copy of the photo further back, so a gap at a depth edge shows a soft ghost, not black.
          gl.uniform1f(uFlat, 1); gl.uniform1f(uDim, 0.32)
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bgBuf); gl.drawElements(gl.TRIANGLES, backdrop.index.length, gl.UNSIGNED_SHORT, 0)
          gl.uniform1f(uFlat, 0); gl.uniform1f(uDim, 1)
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf); gl.drawElements(gl.TRIANGLES, mesh.index.length, gl.UNSIGNED_SHORT, 0)
          raf = requestAnimationFrame(frame)
        }
        raf = requestAnimationFrame(frame)
        cleanup = () => { canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove); canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('pointercancel', onUp); gl.getExtension('WEBGL_lose_context')?.loseContext() }
      } catch {
        if (alive) setPhase('failed')
      }
    }
    void run()
    return () => { alive = false; cancelAnimationFrame(raf); cleanup?.() }
  }, [src])

  const status =
    phase === 'image' ? 'Opening your photo...'
    : phase === 'model' ? `Loading the on-device 3D model (27 MB, first time only) ${Math.round(fraction * 100)}%`
    : phase === 'depth' ? 'Working out the depth on your phone...'
    : phase === 'failed' ? "Couldn't build a 3D view on this device. The normal photo is unchanged."
    : 'Drag to turn your photo.'
  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-black text-white" role="dialog" aria-label="3D photo" data-testid="depth-viewer">
      <div className="flex items-center justify-between px-4 pb-2 pt-[calc(env(safe-area-inset-top,0px)+12px)]">
        <p className="font-semibold">3D view</p>
        <button type="button" onClick={onClose} aria-label="Close 3D view" className="grid h-11 w-11 place-items-center rounded-full bg-white/10"><X size={20} /></button>
      </div>
      <div className="relative flex-1">
        <canvas ref={canvasRef} className="h-full w-full touch-none" style={{ visibility: phase === 'ready' ? 'visible' : 'hidden' }} data-testid="depth-canvas" />
        {phase !== 'ready' && <p className="absolute inset-0 grid place-items-center px-8 text-center text-white/80" role="status" data-testid="depth-status">{status}</p>}
      </div>
      <p className="px-6 pb-[calc(env(safe-area-inset-bottom,0px)+16px)] pt-2 text-center text-xs text-white/60" data-testid="depth-note">
        {phase === 'ready' ? 'Depth is estimated from one photo on this device, so edges are approximate. The photo is never uploaded.' : 'Made on this device. Your photo is never uploaded.'}
      </p>
    </div>
  )
}
