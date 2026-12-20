/// <reference lib="webworker" />
/**
 * On-device depth estimation for the 3D progress photo. Depth Anything (small, q8, Apache-2.0) runs in this worker through
 * transformers.js and ONNX Runtime WASM. The model files come from the app's own origin (<base>models/depth-anything-small-hf/),
 * so the photo and the download never touch a third party.
 */
import { env, pipeline, RawImage } from '@huggingface/transformers'
import wasmUrl from '../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url'
import mjsUrl from '../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url'

type In = { type: 'init'; baseUrl: string } | { type: 'depth'; id: number; rgba: Uint8ClampedArray; w: number; h: number }
const ctx = self as unknown as DedicatedWorkerGlobalScope

// Static hosts answer a missing optional file with index.html and status 200; turn that into a real 404.
const realFetch = ctx.fetch.bind(ctx)
env.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const res = await realFetch(input, init)
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  if (res.ok && /\/models\/[^?]*\.(json|txt|jinja)$/.test(url) && (res.headers.get('content-type') ?? '').includes('text/html')) return new Response(null, { status: 404, statusText: 'Not Found' })
  return res
}

const post = (m: unknown) => ctx.postMessage(m)
const perFile = new Map<string, number>()
let totalGuess = 27_600_000
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let estimator: any = null
let initPromise: Promise<void> | null = null

async function init(baseUrl: string) {
  const abs = (u: string) => new URL(u, ctx.location.href).href
  const [wasmBinary, mjsText] = await Promise.all([fetch(abs(wasmUrl)).then((r) => r.arrayBuffer()), fetch(abs(mjsUrl)).then((r) => r.text())])
  const mjsBlob = URL.createObjectURL(new Blob([mjsText], { type: 'text/javascript' }))
  env.allowRemoteModels = false
  env.allowLocalModels = true
  env.localModelPath = new URL('models/', baseUrl).pathname
  env.useBrowserCache = true
  env.useWasmCache = false
  const onnx = env.backends.onnx as unknown as { wasm: { wasmPaths: unknown; wasmBinary?: ArrayBuffer; numThreads?: number } }
  onnx.wasm.wasmPaths = { mjs: mjsBlob, wasm: abs(wasmUrl) }
  onnx.wasm.wasmBinary = wasmBinary
  onnx.wasm.numThreads = 1 // GitHub Pages cannot send COOP/COEP, so no SharedArrayBuffer threads
  estimator = await pipeline('depth-estimation', 'depth-anything-small-hf', {
    dtype: 'q8',
    device: 'wasm',
    progress_callback: (p: { status: string; file?: string; loaded?: number; total?: number }) => {
      if (p.status === 'progress' && p.file && typeof p.loaded === 'number') {
        perFile.set(p.file, p.loaded)
        if (typeof p.total === 'number' && p.file.endsWith('.onnx')) totalGuess = p.total
        const loaded = [...perFile.values()].reduce((a, b) => a + b, 0)
        post({ type: 'progress', fraction: Math.min(1, loaded / totalGuess) })
      }
    },
  })
}

ctx.onmessage = async (e: MessageEvent<In>) => {
  const m = e.data
  if (m.type === 'init') {
    initPromise ??= init(m.baseUrl)
    try { await initPromise; post({ type: 'ready' }) } catch (err) { initPromise = null; post({ type: 'error', message: err instanceof Error ? err.message : String(err) }) }
  } else if (m.type === 'depth') {
    try {
      await initPromise
      const out = await estimator(new RawImage(m.rgba, m.w, m.h, 4))
      const d = out.depth as { data: Uint8ClampedArray; width: number; height: number }
      const copy = new Uint8ClampedArray(d.data)
      ctx.postMessage({ type: 'result', id: m.id, depth: copy, w: d.width, h: d.height }, [copy.buffer])
    } catch (err) {
      post({ type: 'error', id: m.id, message: err instanceof Error ? err.message : String(err) })
    }
  }
}
