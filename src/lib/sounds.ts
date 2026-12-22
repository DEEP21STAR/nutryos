import { useSyncExternalStore } from 'react'

/** The app's own small sounds, made in the browser (no audio files). One switch in Settings silences all of them, chimes included. */
const KEY = 'nutryos.sounds.v1'
const EVENT = 'nutryos-sounds'

export function soundsOn(): boolean {
  try { return localStorage.getItem(KEY) !== 'off' } catch { return true }
}
export function saveSounds(on: boolean) {
  try { localStorage.setItem(KEY, on ? 'on' : 'off') } catch { /* storage blocked: the default stays */ }
  window.dispatchEvent(new Event(EVENT))
}
export function useSounds(): boolean {
  return useSyncExternalStore((cb) => { window.addEventListener(EVENT, cb); return () => window.removeEventListener(EVENT, cb) }, soundsOn)
}

let shared: AudioContext | null = null
function audio(): AudioContext | null {
  if (!soundsOn()) return null
  try {
    shared ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
    if (shared.state === 'suspended') shared.resume().catch(() => {})
    return shared
  } catch { return null }
}

function tone(c: AudioContext, freq: number, at: number, length: number, loud: number, to = freq) {
  const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at
  o.frequency.setValueAtTime(freq, t); if (to !== freq) o.frequency.exponentialRampToValueAtTime(to, t + length * 0.6)
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(loud, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + length)
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + length + 0.05)
}
function noise(c: AudioContext): AudioBufferSourceNode {
  const b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  const s = c.createBufferSource(); s.buffer = b; s.loop = true
  return s
}

/** Five notes that sound good in any order, so a replay is always in tune. */
const SCALE = [523.25, 587.33, 659.25, 783.99, 880]
export const noteFor = (i: number): number => SCALE[((i % 5) + 5) % 5] * 2 ** Math.min(1, Math.max(0, Math.floor(i / 5)))

export type Sound = 'seal' | 'land' | 'unwrap' | 'rest'
export function play(sound: Sound, delay = 0) {
  const c = audio()
  if (!c) return
  const t = delay
  if (sound === 'seal') { tone(c, 170, t, 0.26, 0.26, 58); tone(c, 392, t + 0.02, 0.5, 0.06); tone(c, 587.33, t + 0.05, 0.6, 0.06) }
  if (sound === 'land') [659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(c, f, t + i * 0.055, 0.55, 0.05))
  if (sound === 'unwrap') {
    const s = noise(c), f = c.createBiquadFilter(), g = c.createGain(), at = c.currentTime + t
    f.type = 'bandpass'; f.Q.value = 0.8; f.frequency.setValueAtTime(1400, at); f.frequency.exponentialRampToValueAtTime(5200, at + 0.22)
    g.gain.setValueAtTime(0.07, at); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.26)
    s.connect(f).connect(g).connect(c.destination); s.start(at); s.stop(at + 0.3)
    ;[523.25, 659.25, 783.99, 1046.5].forEach((n, i) => tone(c, n, t + 0.16 + i * 0.08, 0.7, 0.09))
  }
  if (sound === 'rest') { tone(c, 659.25, t, 1.1, 0.16); tone(c, 987.77, t + 0.18, 1.3, 0.12) }
}
export function playNote(i: number) { const c = audio(); if (c) tone(c, noteFor(i), 0, 0.45, 0.08) }

/** Water running into the glass; the pitch climbs as it fills, like a real one. Call the result with the level (0 to 1), or with null to stop. */
export function startPour(): (level: number | null) => void {
  const c = audio()
  if (!c) return () => {}
  const s = noise(c), f = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), wob = c.createGain()
  f.type = 'bandpass'; f.Q.value = 2.6; f.frequency.value = 520; lfo.frequency.value = 9; wob.gain.value = 90
  g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.linearRampToValueAtTime(0.13, c.currentTime + 0.12)
  lfo.connect(wob).connect(f.frequency); s.connect(f).connect(g).connect(c.destination); s.start(); lfo.start()
  let done = false
  return (level) => {
    if (done) return
    if (level !== null) { f.frequency.setTargetAtTime(480 + Math.min(1, level) * 900, c.currentTime, 0.1); return }
    done = true
    g.gain.cancelScheduledValues(c.currentTime); g.gain.setTargetAtTime(0.0001, c.currentTime, 0.05)
    s.stop(c.currentTime + 0.4); lfo.stop(c.currentTime + 0.4)
  }
}
