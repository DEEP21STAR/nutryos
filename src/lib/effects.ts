import { useSyncExternalStore } from 'react'

/** "magic": liquid water, light that flies into the ring. "classic": the original look. Kept on this device. */
export type Effects = 'magic' | 'classic'
const KEY = 'nutryos.effects.v1'
const EVENT = 'nutryos-effects'

export function loadEffects(): Effects {
  try { return localStorage.getItem(KEY) === 'classic' ? 'classic' : 'magic' } catch { return 'magic' }
}
export function saveEffects(e: Effects) {
  try { localStorage.setItem(KEY, e) } catch { /* storage blocked: the default stays */ }
  window.dispatchEvent(new Event(EVENT))
}
export function useEffects(): Effects {
  return useSyncExternalStore((cb) => { window.addEventListener(EVENT, cb); return () => window.removeEventListener(EVENT, cb) }, loadEffects)
}

let landsAt = 0
/** Light is on its way to the ring: number and ring changes wait for it. */
export function expectLanding(seconds: number) { landsAt = performance.now() + seconds * 1000 }
/** Seconds until the light lands, 0 when none is flying. */
export function landingDelay(): number { return Math.max(0, landsAt - performance.now()) / 1000 }
