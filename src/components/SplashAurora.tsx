import { useEffect, useRef } from 'react'

/**
 * GPU backdrop for the splash (2026-12-19, Deep: "cinematic intro ... needs to look spectacular").
 *
 * Raw WebGL1, one full-screen fragment shader, no dependency: aurora ribbons in NUTRYOS emerald and
 * violet, emerald shockwave rings that fire with the greeting, slow-drifting star dust, a soft core
 * glow, vignette and film grain. It sits BEHIND the existing GSAP timeline (first child of the
 * splash root), so none of the splash's logic changes.
 *
 * Safety: it renders nothing (stays transparent) when reduced-motion is on, when WebGL is
 * unavailable, or when the shader fails to compile. It renders at a fraction of the screen
 * resolution (the aurora is soft, so the upscale is invisible) and skips frames while the tab is
 * hidden. The splash can never be blocked by this component.
 */

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform float uTime;
uniform float uIn;
uniform vec2 uC; // shockwave origin in canvas pixels (the logo ring's centre), y up

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.02 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);
  float t = uTime;
  float r = length(uv);
  float rc = length((gl_FragCoord.xy - uC) / min(uRes.x, uRes.y));
  vec3 col = vec3(0.0);

  // Aurora ribbons: three warped bands drifting slowly, emerald blending to violet.
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    float y = uv.y + 0.55 * (fbm(vec2(uv.x * 1.3 + fk * 3.1, t * 0.06 + fk)) - 0.5) - (fk - 1.0) * 0.30;
    float band = exp(-(y * 3.2) * (y * 3.2));
    float flick = 0.6 + 0.4 * noise(vec2(uv.x * 6.0 + fk * 7.0, t * 0.35 + fk));
    vec3 c = mix(vec3(0.0, 0.90, 0.63), vec3(0.55, 0.36, 0.96), clamp(fk * 0.5 + 0.25 * sin(t * 0.2 + fk), 0.0, 1.0));
    col += c * band * flick * 0.22;
  }

  // Shockwave rings, the first one landing with the greeting's entrance.
  float tp = t - 0.30;
  float pulse = 0.0;
  for (int j = 0; j < 3; j++) {
    float tt = tp - float(j) * 0.95;
    if (tt > 0.0) {
      float rad = tt * 0.58;
      float wid = 0.008 + 0.028 * tt;
      float d = (rc - rad) / wid;
      pulse += exp(-d * d) * exp(-tt * 1.3);
    }
  }
  col += vec3(0.0, 0.90, 0.63) * pulse * 0.85;

  // Star dust: a sparse grid of twinkling points drifting upward.
  vec2 g = uv * 26.0 + vec2(0.0, t * 0.15);
  vec2 id = floor(g);
  vec2 fr = fract(g) - 0.5;
  float h = hash(id);
  vec2 jit = 0.3 * (vec2(hash(id + 1.0), hash(id + 2.0)) - 0.5);
  float star = step(0.93, h) * smoothstep(0.12, 0.0, length(fr - jit)) * (0.5 + 0.5 * sin(t * 2.0 + h * 40.0));
  col += vec3(0.70, 0.95, 1.00) * star * 0.8;

  // Core glow behind the ring mark.
  col += vec3(0.0, 0.90, 0.63) * exp(-rc * rc * 9.0) * 0.10;

  // Vignette and film grain.
  col *= smoothstep(1.35, 0.25, r);
  col += (hash(gl_FragCoord.xy + t) - 0.5) * 0.012;
  col = max(col, vec3(0.0)) * uIn;

  float a = clamp(max(col.r, max(col.g, col.b)), 0.0, 1.0);
  gl_FragColor = vec4(col, a);
}
`

function compile(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type)
  if (!s) return null
  gl.shaderSource(s, src)
  gl.compileShader(s)
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s)
    return null
  }
  return s
}

export function SplashAurora() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const gl = canvas.getContext('webgl', {
      antialias: false,
      alpha: true,
      premultipliedAlpha: true,
      powerPreference: 'low-power',
    })
    if (!gl) return

    const vs = compile(gl, gl.VERTEX_SHADER, VERT)
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG)
    const prog = gl.createProgram()
    if (!vs || !fs || !prog) return
    gl.attachShader(prog, vs)
    gl.attachShader(prog, fs)
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return
    gl.useProgram(prog)

    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, 'aPos')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)

    const uRes = gl.getUniformLocation(prog, 'uRes')
    const uTime = gl.getUniformLocation(prog, 'uTime')
    const uIn = gl.getUniformLocation(prog, 'uIn')
    const uC = gl.getUniformLocation(prog, 'uC')

    function resize() {
      if (!canvas || !gl) return
      const scale = Math.min(window.devicePixelRatio || 1, 1.5) * 0.6
      const w = Math.max(2, Math.round(canvas.clientWidth * scale))
      const h = Math.max(2, Math.round(canvas.clientHeight * scale))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
        gl.viewport(0, 0, w, h)
      }
    }

    const start = performance.now()
    let raf = 0
    let cx = 0
    let cy = 0
    function frame(now: number) {
      raf = requestAnimationFrame(frame)
      if (document.hidden || !gl) return
      resize()
      const t = (now - start) / 1000
      const fadeIn = Math.min(1, t / 0.7)
      gl.uniform2f(uRes, canvas!.width, canvas!.height)
      gl.uniform1f(uTime, t)
      gl.uniform1f(uIn, fadeIn * fadeIn * (3 - 2 * fadeIn))
      // Shockwave origin = the logo ring's centre, so the waves visibly leave the mark. Tracked for the
      // first 2.5 s (the greeting stamp is positioned/animated at the start), then held. Falls back to
      // the screen centre when no anchor exists.
      if (t < 2.5) {
        const anchor = canvas!.parentElement?.querySelector('[data-splash-anchor]')
        const cr = canvas!.getBoundingClientRect()
        const ar = anchor?.getBoundingClientRect()
        if (ar && cr.width > 0 && ar.width > 0) {
          const k = canvas!.width / cr.width
          cx = (ar.left + ar.width / 2 - cr.left) * k
          cy = (cr.bottom - (ar.top + ar.height / 2)) * k
        } else {
          cx = canvas!.width / 2
          cy = canvas!.height / 2
        }
      }
      gl.uniform2f(uC, cx, cy)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    raf = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(raf)
      gl.deleteBuffer(buf)
      gl.deleteProgram(prog)
      gl.deleteShader(vs)
      gl.deleteShader(fs)
      // Deliberately NOT calling loseContext(): React StrictMode (dev) mounts, unmounts and
      // re-mounts this effect on the SAME canvas, and a context that was force-lost comes back
      // dead on the second mount. The browser frees the context when the canvas leaves the DOM.
    }
  }, [])

  return (
    <canvas
      ref={ref}
      data-testid="splash-aurora"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  )
}
