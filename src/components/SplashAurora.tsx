import { useEffect, useRef } from 'react'

/**
 * GPU backdrop for the splash (2026-12-19, Deep: "cinematic intro ... needs to look spectacular").
 *
 * Raw WebGL1, one full-screen fragment shader, no dependency: aurora ribbons in NUTRYOS emerald and
 * violet, layered aurora curtains over a mountain skyline, two parallax star layers, light shafts, a shooting star,
 * a lens bloom and streak at the logo mark, a slow camera push-in, vignette and film grain. It sits BEHIND the existing GSAP timeline (first child of the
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
uniform vec2 uC; // the logo mark's centre in canvas pixels, y up: where the lens streak and bloom sit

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

// Skyline heights: a far ridge and a nearer, lower one.
float ridgeFar(float x) { return -0.34 + 0.09 * fbm(vec2(x * 2.2, 3.0)) + 0.04 * fbm(vec2(x * 0.7, 9.0)); }
float ridgeNear(float x) { return -0.54 + 0.07 * fbm(vec2(x * 3.1 + 4.0, 5.0)) + 0.03 * fbm(vec2(x * 1.1, 2.0)); }

// Aurora light at a point: curtains hanging above the skyline, three depths, emerald to cyan to violet.
vec3 aurora(vec2 uv, float t, float hz) {
  vec3 col = vec3(0.0);
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    float wob = 0.16 * fbm(vec2(uv.y * 1.4 + fk * 2.7, t * 0.07 + fk));
    float x = uv.x + wob;
    float rays = noise(vec2(x * (6.0 + fk * 3.5) + t * 0.04 * (1.0 + fk), fk * 5.3));
    rays = 0.35 + 0.65 * smoothstep(0.25, 0.85, rays);
    float base = hz + 0.16 + fk * 0.14;
    float up = uv.y - base;
    float body = smoothstep(-0.07, 0.03, up) * exp(-max(up, 0.0) * (2.1 - fk * 0.4));
    float flick = 0.75 + 0.25 * sin(t * (0.6 + fk * 0.2) + x * 5.0 + fk * 2.0);
    float hgt = clamp(up / 0.9, 0.0, 1.0);
    vec3 c = mix(vec3(0.0, 0.92, 0.62), vec3(0.10, 0.80, 1.00), smoothstep(0.0, 0.55, hgt));
    c = mix(c, vec3(0.58, 0.36, 0.98), smoothstep(0.35, 1.0, hgt));
    col += c * body * rays * flick * (0.34 - fk * 0.05);
  }
  return col;
}

void main() {
  float m = min(uRes.x, uRes.y);
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / m;
  float t = uTime;
  // Slow camera push-in, the way a film dolly reveals a landscape.
  uv *= 1.0 - 0.08 * smoothstep(0.0, 7.0, t);
  vec2 c0 = (uC - 0.5 * uRes) / m;
  float hf = ridgeFar(uv.x);
  float hn = ridgeNear(uv.x);
  vec3 col = vec3(0.0);

  // Sky: aurora, light shafts, two star layers, a shooting star.
  col += aurora(uv, t, -0.40);
  float shaft = pow(max(0.0, sin((uv.x * 2.6 + uv.y * 0.9) * 5.0 + t * 0.15)), 14.0) * smoothstep(-0.2, 0.9, uv.y);
  col += vec3(0.30, 1.00, 0.80) * shaft * 0.05;
  for (int s = 0; s < 2; s++) {
    float fs = float(s);
    vec2 g = uv * (24.0 + fs * 22.0) + vec2(fs * 9.0, t * (0.05 + fs * 0.04));
    vec2 id = floor(g);
    vec2 fr = fract(g) - 0.5;
    float h = hash(id + fs * 13.0);
    vec2 jit = 0.3 * (vec2(hash(id + 1.0), hash(id + 2.0)) - 0.5);
    float star = step(0.92 - fs * 0.02, h) * smoothstep(0.13 - fs * 0.04, 0.0, length(fr - jit)) * (0.55 + 0.45 * sin(t * (1.6 + fs) + h * 40.0));
    col += mix(vec3(0.70, 0.95, 1.00), vec3(1.0, 0.95, 0.85), h) * star * (0.9 - fs * 0.3);
  }
  float ts = clamp((t - 1.6) / 1.1, 0.0, 1.0);
  vec2 q = uv - vec2(-0.55 + 1.25 * ts, 0.62 - 0.52 * ts);
  float along = dot(q, vec2(-0.92, 0.38));
  float across = abs(dot(q, vec2(0.38, 0.92)));
  col += vec3(0.85, 1.0, 0.95) * exp(-across * 170.0) * step(0.0, along) * exp(-along * 8.0) * smoothstep(0.0, 0.03, along) * sin(ts * 3.14159) * 0.9;
  // Haze where sky meets land.
  col += vec3(0.0, 0.50, 0.42) * exp(-abs(uv.y - hf) * 8.0) * 0.12;

  // Land: a far ridge (cold blue-black, lit along its edge by the aurora) and a nearer, darker one.
  float farMask = smoothstep(hf + 0.004, hf - 0.004, uv.y);
  col = mix(col, vec3(0.006, 0.020, 0.030) + aurora(vec2(uv.x, hf + 0.2), t, -0.40) * 0.10, farMask);
  col += vec3(0.0, 0.75, 0.55) * exp(-abs(uv.y - hf) * 80.0) * 0.22 * step(uv.y, hf + 0.012);
  float nearMask = smoothstep(hn + 0.004, hn - 0.004, uv.y);
  col = mix(col, vec3(0.002, 0.007, 0.010), nearMask);
  col += vec3(0.0, 0.55, 0.45) * exp(-abs(uv.y - hn) * 90.0) * 0.12 * step(uv.y, hn + 0.012);

  // The lens: a soft bloom at the mark and a thin anamorphic streak across it, strongest as the greeting lands.
  float lens = smoothstep(0.3, 1.1, t) * (0.55 + 0.45 * exp(-max(t - 3.5, 0.0) * 0.5));
  float rc = length(uv - c0);
  col += vec3(0.05, 0.95, 0.70) * exp(-rc * rc * 16.0) * 0.20 * lens;
  col += vec3(0.55, 1.0, 0.90) * exp(-abs(uv.y - c0.y) * 55.0) * exp(-abs(uv.x - c0.x) * 2.0) * 0.20 * lens;

  // Vignette and film grain.
  col *= smoothstep(1.45, 0.30, length(uv));
  col += (hash(gl_FragCoord.xy + t) - 0.5) * 0.014;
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
