/** Which opening plays: the particle film ("cinematic") or the original icon tour ("classic"). Kept on this device. */
export type IntroStyle = 'cinematic' | 'classic'
const KEY = 'nutryos.introStyle.v1'
export const PLAY_INTRO_EVENT = 'nutryos-play-intro'

export function loadIntroStyle(): IntroStyle {
  try { return localStorage.getItem(KEY) === 'classic' ? 'classic' : 'cinematic' } catch { return 'cinematic' }
}
export function saveIntroStyle(style: IntroStyle) {
  try { localStorage.setItem(KEY, style) } catch { /* storage blocked: the default plays next time */ }
}

let playFull = false
/** Settings' "Play it now": the full-length version, whatever has been seen before. */
export function requestIntro() {
  playFull = true
  window.dispatchEvent(new Event(PLAY_INTRO_EVENT))
}
export function fullIntroRequested(): boolean { return playFull }
export function clearIntroRequest() { playFull = false }
