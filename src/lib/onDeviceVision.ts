/**
 * Thin, always-loaded front for the on-device food model. The heavy part (@huggingface/transformers, about 1 MB of
 * JavaScript) lives in onDeviceVisionImpl.ts and is only downloaded when a photo is actually analysed on-device,
 * so every other NUTRYOS screen starts faster.
 */
import type { IdentifiedItem } from '@/lib/ollamaVision'

export const ON_DEVICE_MODEL_ID = 'HuggingFaceTB/SmolVLM2-500M-Video-Instruct'

export type OnDeviceProgress = {
  status: string
  file?: string
  progress?: number
  loaded?: number
  total?: number
}

/** WebGPU feature check: no download needed, so it stays here. */
export function isWebGPUAvailable(): boolean {
  return typeof navigator !== 'undefined' && 'gpu' in navigator
}

export function warmUpOnDeviceModel(onProgress?: (p: OnDeviceProgress) => void) {
  import('@/lib/onDeviceVisionImpl').then((m) => m.warmUpOnDeviceModel(onProgress)).catch(() => {})
}

export async function identifyFoodOnDevice(photo: Blob, onProgress?: (p: OnDeviceProgress) => void): Promise<IdentifiedItem[]> {
  const m = await import('@/lib/onDeviceVisionImpl')
  return m.identifyFoodOnDevice(photo, onProgress)
}
