import type { FigureSex } from '@/lib/profileSex'

/**
 * How someone looks in the app: a body build (used only to shape their lift figure), a preset avatar, and an
 * optional selfie. Everything is kept on this device only; none of it is uploaded, and none of it changes any calorie
 * or goal calculation.
 */
export type Build = 'lean' | 'athletic' | 'strong' | 'fuller'
export const BUILDS: { id: Build; label: string; hint: string }[] = [
  { id: 'lean', label: 'Lean', hint: 'Slim and light' },
  { id: 'athletic', label: 'Athletic', hint: 'Balanced and toned' },
  { id: 'strong', label: 'Strong', hint: 'Broad and muscular' },
  { id: 'fuller', label: 'Fuller', hint: 'Soft and sturdy' },
]

export type HairStyle = 'short' | 'buzz' | 'long' | 'bun' | 'curly' | 'pony'
export interface AvatarSpec { skin: number; hair: HairStyle; hairColor: number }
export const SKIN_TONES = ['#f6d5b8', '#e9b98f', '#c98e63', '#a86a43', '#7b4a2c', '#523020']
export const HAIR_COLORS = ['#1b1b1f', '#4a3222', '#8a5a32', '#d9b25f', '#b5482a', '#cfcfd6']

export const AVATAR_PRESETS: Record<FigureSex, { id: string; spec: AvatarSpec }[]> = {
  male: [
    { id: 'm1', spec: { skin: 1, hair: 'short', hairColor: 1 } },
    { id: 'm2', spec: { skin: 3, hair: 'buzz', hairColor: 0 } },
    { id: 'm3', spec: { skin: 0, hair: 'curly', hairColor: 2 } },
    { id: 'm4', spec: { skin: 4, hair: 'short', hairColor: 0 } },
    { id: 'm5', spec: { skin: 2, hair: 'bun', hairColor: 1 } },
    { id: 'm6', spec: { skin: 1, hair: 'long', hairColor: 3 } },
  ],
  female: [
    { id: 'f1', spec: { skin: 1, hair: 'long', hairColor: 1 } },
    { id: 'f2', spec: { skin: 3, hair: 'bun', hairColor: 0 } },
    { id: 'f3', spec: { skin: 0, hair: 'pony', hairColor: 3 } },
    { id: 'f4', spec: { skin: 4, hair: 'curly', hairColor: 0 } },
    { id: 'f5', spec: { skin: 2, hair: 'short', hairColor: 4 } },
    { id: 'f6', spec: { skin: 5, hair: 'long', hairColor: 0 } },
  ],
}
export const findPreset = (id: string | null) => (id ? [...AVATAR_PRESETS.male, ...AVATAR_PRESETS.female].find((p) => p.id === id) ?? null : null)

/** Stroke and head size for the lift figure by build. Without a choice the original look is kept. */
export function figureBuild(b: Build | null): { stroke: number; head: number } {
  switch (b) {
    case 'lean': return { stroke: 4, head: 7.5 }
    case 'athletic': return { stroke: 5.5, head: 8 }
    case 'strong': return { stroke: 7.5, head: 8.5 }
    case 'fuller': return { stroke: 8, head: 9 }
    default: return { stroke: 5, head: 8 }
  }
}

export const LOOK_CHANGE_EVENT = 'nutryos-look-change'
const BUILD_KEY = 'nutryos.build.v1', AVATAR_KEY = 'nutryos.avatar.v1', SELFIE_KEY = 'nutryos.selfie.v1'
const notify = () => { try { window.dispatchEvent(new Event(LOOK_CHANGE_EVENT)) } catch { /* no window (tests) */ } }
const get = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const put = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v) } catch { /* blocked or full: the choice just does not stick */ } }

export function loadBuild(): Build | null { const v = get(BUILD_KEY); return BUILDS.some((b) => b.id === v) ? (v as Build) : null }
export function saveBuild(b: Build | null): void { put(BUILD_KEY, b); notify() }
export function loadAvatarId(): string | null { const v = get(AVATAR_KEY); return findPreset(v) ? v : null }
export function saveAvatarId(id: string | null): void { put(AVATAR_KEY, id); notify() }
export function loadSelfie(): string | null { const v = get(SELFIE_KEY); return v && v.startsWith('data:image/') ? v : null }
export function saveSelfie(dataUrl: string | null): void { put(SELFIE_KEY, dataUrl); notify() }
