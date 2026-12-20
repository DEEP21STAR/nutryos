import { beforeEach, describe, expect, it, vi } from 'vitest'

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn(async () => ({ data: { items: [] }, error: null })) }))
vi.mock('@/lib/supabase', () => ({ supabase: { functions: { invoke } } }))

import { AI_DAILY_CAP, AiBlockedError, aiCallsToday, getCloudAiOptIn, invokeIdentifyFood, setCloudAiOptIn, setPrivateMode } from '@/lib/cloudAi'

beforeEach(() => {
  localStorage.clear()
  invoke.mockClear()
})

describe('Phase 6 AI guard', () => {
  it('private mode makes 0 cloud calls and turns the opt-in off', async () => {
    setCloudAiOptIn(true)
    setPrivateMode(true)
    expect(getCloudAiOptIn()).toBe(false)
    for (let i = 0; i < 15; i++) await expect(invokeIdentifyFood({ conversation: [{ role: 'user', content: 'banana' }] })).rejects.toMatchObject({ reason: 'private' })
    expect(invoke).not.toHaveBeenCalled()
  })
  it('refuses a body carrying anything outside the allow-list (email, weight, DOB)', async () => {
    for (const k of ['email', 'weightKg', 'dob', 'goals', 'userId']) {
      await expect(invokeIdentifyFood({ conversation: [], [k]: 'x' })).rejects.toBeInstanceOf(AiBlockedError)
    }
    expect(invoke).not.toHaveBeenCalled()
  })
  it('allows the real request shapes', async () => {
    await invokeIdentifyFood({ estimate: [{ name: 'banana', grams: 100 }] })
    await invokeIdentifyFood({ imageBase64: 'x', mimeType: 'image/jpeg', split: true, note: 'no milk' })
    await invokeIdentifyFood({ label: { imageBase64: 'x', mimeType: 'image/jpeg' } })
    await invokeIdentifyFood({ fix: { text: 'two scoops', items: [] } })
    expect(invoke).toHaveBeenCalledTimes(4)
  })
  it('stops at the daily cap with a clear message, then logging by tables is unaffected', async () => {
    for (let i = 0; i < AI_DAILY_CAP; i++) await invokeIdentifyFood({ estimate: [] })
    expect(aiCallsToday()).toBe(AI_DAILY_CAP)
    await expect(invokeIdentifyFood({ estimate: [] })).rejects.toThrow(/today's 40 cloud AI estimates.*still works/)
    expect(invoke).toHaveBeenCalledTimes(AI_DAILY_CAP)
  })
})

import { AiServiceOutdatedError, describeAiFailure } from '@/lib/cloudAi'
describe('describeAiFailure', () => {
  it('tells the real cause, never a vague "unavailable"', () => {
    expect(describeAiFailure(new AiBlockedError('cap', "You've used today's 40 cloud AI estimates."))).toContain("today's 40")
    expect(describeAiFailure(new AiServiceOutdatedError())).toMatch(/needs an update/)
    expect(describeAiFailure(new Error('AI estimate service unreachable: Failed to fetch'))).toMatch(/connection/)
    expect(describeAiFailure(new Error('boom'))).toMatch(/type the numbers in/)
  })
})
