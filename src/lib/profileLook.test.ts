import { beforeEach, describe, expect, it } from 'vitest'
import { AVATAR_PRESETS, BUILDS, figureBuild, findPreset, loadAvatarId, loadBuild, loadSelfie, saveAvatarId, saveBuild, saveSelfie } from '@/lib/profileLook'

describe('profileLook', () => {
  beforeEach(() => localStorage.clear())
  it('has avatar presets for both sexes with unique ids', () => {
    const ids = [...AVATAR_PRESETS.male, ...AVATAR_PRESETS.female].map((p) => p.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(AVATAR_PRESETS.male.length).toBeGreaterThanOrEqual(6)
    expect(AVATAR_PRESETS.female.length).toBeGreaterThanOrEqual(6)
    expect(findPreset('f3')?.spec.hair).toBe('pony')
    expect(findPreset('nope')).toBeNull()
  })
  it('round-trips build, avatar and selfie, and ignores junk', () => {
    expect(loadBuild()).toBeNull()
    saveBuild('strong'); expect(loadBuild()).toBe('strong')
    saveAvatarId('m2'); expect(loadAvatarId()).toBe('m2')
    saveSelfie('data:image/jpeg;base64,AAAA'); expect(loadSelfie()).toBe('data:image/jpeg;base64,AAAA')
    localStorage.setItem('nutryos.build.v1', 'enormous'); expect(loadBuild()).toBeNull()
    localStorage.setItem('nutryos.selfie.v1', 'http://elsewhere/x.png'); expect(loadSelfie()).toBeNull()
    saveSelfie(null); saveBuild(null); expect(loadSelfie()).toBeNull(); expect(loadBuild()).toBeNull()
  })
  it('figure size grows with build and the default is unchanged', () => {
    expect(figureBuild(null)).toEqual({ stroke: 5, head: 8 })
    expect(figureBuild('lean').stroke).toBeLessThan(figureBuild('athletic').stroke)
    expect(figureBuild('strong').stroke).toBeGreaterThan(figureBuild('athletic').stroke)
    expect(BUILDS).toHaveLength(4)
  })
})
