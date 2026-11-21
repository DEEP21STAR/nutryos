/**
 * Avatar look for progress photos: turns a real photo into a flat, illustrated version ON THE
 * DEVICE (canvas pixel maths, no network, no AI service) that keeps the body's shape and
 * proportions but not the face or skin detail. Two styles: 'toon' (flattened colours + dark
 * outlines) and 'pixel' (chunky blocks). The pixel functions work on plain RGBA arrays so they are
 * unit-testable; stylizeBlob() is the thin browser wrapper around them. Original code.
 */

export type AvatarStyle = 'toon' | 'pixel'

export interface Rgba {
  data: Uint8ClampedArray
  width: number
  height: number
}

const clamp = (n: number) => (n < 0 ? 0 : n > 255 ? 255 : n)

function luma(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b
}

/** Snap each colour channel to `levels` evenly spaced values (alpha untouched). levels >= 2. */
export function posterize(img: Rgba, levels: number): Rgba {
  const n = Math.max(2, Math.round(levels))
  const step = 255 / (n - 1)
  const out = new Uint8ClampedArray(img.data)
  for (let i = 0; i < out.length; i += 4) {
    for (let c = 0; c < 3; c++) out[i + c] = clamp(Math.round(Math.round(out[i + c] / step) * step))
  }
  return { data: out, width: img.width, height: img.height }
}

/** 3x3 box blur, applied `passes` times (flattens skin texture and small detail). */
export function boxBlur(img: Rgba, passes = 1): Rgba {
  let cur = img.data
  const { width: w, height: h } = img
  for (let p = 0; p < passes; p++) {
    const next = new Uint8ClampedArray(cur.length)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let r = 0, g = 0, b = 0, a = 0, cnt = 0
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx, yy = y + dy
            if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
            const j = (yy * w + xx) * 4
            r += cur[j]; g += cur[j + 1]; b += cur[j + 2]; a += cur[j + 3]; cnt++
          }
        }
        const i = (y * w + x) * 4
        next[i] = r / cnt; next[i + 1] = g / cnt; next[i + 2] = b / cnt; next[i + 3] = a / cnt
      }
    }
    cur = next
  }
  return { data: new Uint8ClampedArray(cur), width: w, height: h }
}

/** Sobel edge strength per pixel, 0..255 (from brightness). Border pixels are 0. */
export function sobelEdges(img: Rgba): Uint8Array {
  const { width: w, height: h, data } = img
  const g = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) g[i] = luma(data[i * 4], data[i * 4 + 1], data[i * 4 + 2])
  const out = new Uint8Array(w * h)
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      const gx = -g[i - w - 1] - 2 * g[i - 1] - g[i + w - 1] + g[i - w + 1] + 2 * g[i + 1] + g[i + w + 1]
      const gy = -g[i - w - 1] - 2 * g[i - w] - g[i - w + 1] + g[i + w - 1] + 2 * g[i + w] + g[i + w + 1]
      out[i] = clamp(Math.round(Math.hypot(gx, gy) / 4))
    }
  }
  return out
}

/** Flattened colours with dark outlines where the edge strength is at least `edgeThreshold`. */
export function toon(img: Rgba, opts: { levels?: number; blurPasses?: number; edgeThreshold?: number } = {}): Rgba {
  const { levels = 5, blurPasses = 2, edgeThreshold = 40 } = opts
  const smooth = boxBlur(img, blurPasses)
  const edges = sobelEdges(smooth)
  const flat = posterize(smooth, levels)
  const out = flat.data
  for (let i = 0; i < edges.length; i++) {
    if (edges[i] >= edgeThreshold) {
      out[i * 4] = 20; out[i * 4 + 1] = 20; out[i * 4 + 2] = 30; out[i * 4 + 3] = 255
    }
  }
  return flat
}

/** Average colour per `block` x `block` square, then a small palette. block >= 1. */
export function pixelate(img: Rgba, block: number, levels = 6): Rgba {
  const b = Math.max(1, Math.round(block))
  const { width: w, height: h, data } = img
  const out = new Uint8ClampedArray(data.length)
  for (let by = 0; by < h; by += b) {
    for (let bx = 0; bx < w; bx += b) {
      let r = 0, g = 0, bl = 0, cnt = 0
      for (let y = by; y < Math.min(h, by + b); y++) {
        for (let x = bx; x < Math.min(w, bx + b); x++) {
          const j = (y * w + x) * 4
          r += data[j]; g += data[j + 1]; bl += data[j + 2]; cnt++
        }
      }
      const ar = r / cnt, ag = g / cnt, ab = bl / cnt
      for (let y = by; y < Math.min(h, by + b); y++) {
        for (let x = bx; x < Math.min(w, bx + b); x++) {
          const j = (y * w + x) * 4
          out[j] = ar; out[j + 1] = ag; out[j + 2] = ab; out[j + 3] = 255
        }
      }
    }
  }
  return posterize({ data: out, width: w, height: h }, levels)
}

export function applyStyle(img: Rgba, style: AvatarStyle): Rgba {
  return style === 'pixel' ? pixelate(img, Math.max(6, Math.round(Math.max(img.width, img.height) / 56))) : toon(img)
}

// ---------------------------------------------------------------- browser wrapper

/** A real photo in, a stylised PNG out. Longest side is capped (default 720 px) so it is quick on a phone. */
export async function stylizeBlob(photo: Blob, style: AvatarStyle, maxSide = 720): Promise<Blob> {
  const bmp = await createImageBitmap(photo)
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height))
  const w = Math.max(1, Math.round(bmp.width * scale))
  const h = Math.max(1, Math.round(bmp.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas is not available in this browser.')
  ctx.drawImage(bmp, 0, 0, w, h)
  bmp.close?.()
  const src = ctx.getImageData(0, 0, w, h)
  const styled = applyStyle({ data: src.data, width: w, height: h }, style)
  ctx.putImageData(new ImageData(new Uint8ClampedArray(styled.data), w, h), 0, 0)
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not make the avatar image.'))), 'image/png'))
}
