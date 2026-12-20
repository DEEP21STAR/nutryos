export interface DepthResult { depth: Uint8ClampedArray; w: number; h: number }
type Progress = (fraction: number) => void

let worker: Worker | null = null
let ready: Promise<void> | null = null
let nextId = 1
const pending = new Map<number, { resolve: (r: DepthResult) => void; reject: (e: Error) => void }>()
const listeners = new Set<Progress>()

function ensureWorker(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('./depthWorker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (e: MessageEvent) => {
    const m = e.data as { type: string; fraction?: number; id?: number; depth?: Uint8ClampedArray; w?: number; h?: number; message?: string }
    if (m.type === 'progress') listeners.forEach((l) => l(m.fraction ?? 0))
    else if (m.type === 'result' && m.id != null) { pending.get(m.id)?.resolve({ depth: m.depth!, w: m.w!, h: m.h! }); pending.delete(m.id) }
    else if (m.type === 'error' && m.id != null) { pending.get(m.id)?.reject(new Error(m.message)); pending.delete(m.id) }
  }
  return worker
}

/** Loads the on-device depth model (27 MB the first time, then cached by the browser). */
export function prepareDepth(onProgress?: Progress): Promise<void> {
  if (onProgress) listeners.add(onProgress)
  if (ready) return ready
  const w = ensureWorker()
  ready = new Promise<void>((resolve, reject) => {
    const handler = (e: MessageEvent) => {
      const m = e.data as { type: string; id?: number; message?: string }
      if (m.type === 'ready') { w.removeEventListener('message', handler); resolve() }
      else if (m.type === 'error' && m.id == null) { w.removeEventListener('message', handler); ready = null; worker?.terminate(); worker = null; reject(new Error(m.message || 'depth model failed to load')) }
    }
    w.addEventListener('message', handler)
    w.postMessage({ type: 'init', baseUrl: new URL(import.meta.env.BASE_URL, location.href).href })
  })
  ready.catch(() => {})
  return ready
}

/** Depth map for an image, computed in the worker. The picture is shrunk to at most 518 px first, the size the model works at. */
export async function estimateDepth(img: ImageBitmap): Promise<DepthResult> {
  await prepareDepth()
  const k = Math.min(1, 518 / Math.max(img.width, img.height))
  const w = Math.max(14, Math.round(img.width * k)), h = Math.max(14, Math.round(img.height * k))
  const c = new OffscreenCanvas(w, h)
  const g = c.getContext('2d'); if (!g) throw new Error('no 2d canvas')
  g.drawImage(img, 0, 0, w, h)
  const rgba = g.getImageData(0, 0, w, h).data
  const id = nextId++
  return new Promise<DepthResult>((resolve, reject) => {
    pending.set(id, { resolve, reject })
    ensureWorker().postMessage({ type: 'depth', id, rgba, w, h }, [rgba.buffer])
  })
}
