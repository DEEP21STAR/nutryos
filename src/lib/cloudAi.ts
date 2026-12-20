import { supabase } from '@/lib/supabase'

/**
 * Cloud AI opt-in (NUTRYOS addendum rule 6: private by default). `cloudAiOptIn` is false until the
 * user taps "Always" on the consent sheet or turns it on in Settings. "Allow once" sends a single
 * request without changing this flag. Stored per device in localStorage.
 */
const OPT_IN_KEY = 'nutryos.cloudAiOptIn.v1'

export function getCloudAiOptIn(): boolean {
  if (isPrivateMode()) return false
  try {
    return localStorage.getItem(OPT_IN_KEY) === 'true'
  } catch {
    return false
  }
}

export function setCloudAiOptIn(value: boolean): void {
  try {
    localStorage.setItem(OPT_IN_KEY, value ? 'true' : 'false')
  } catch {
    /* storage blocked: the opt-in simply doesn't persist */
  }
}

const PRIVATE_MODE_KEY = 'nutryos.privateMode.v1'
const AI_USAGE_KEY = 'nutryos.aiUsage.v1'
/** Cloud AI calls allowed per device per local day (the Gemini free tier is shared, so a cap protects everyone's quota). */
export const AI_DAILY_CAP = 40

/** Private mode: no cloud AI at all, even "Allow once". On-device voice, tables and My Foods keep working. */
export function isPrivateMode(): boolean {
  try {
    return localStorage.getItem(PRIVATE_MODE_KEY) === 'true'
  } catch {
    return false
  }
}

export function setPrivateMode(value: boolean): void {
  try {
    localStorage.setItem(PRIVATE_MODE_KEY, value ? 'true' : 'false')
  } catch {
    /* storage blocked: private mode simply doesn't persist */
  }
}

const todayKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`

export function aiCallsToday(): number {
  try {
    const raw = JSON.parse(localStorage.getItem(AI_USAGE_KEY) ?? 'null') as { day?: string; n?: number } | null
    return raw?.day === todayKey() ? Math.max(0, Number(raw.n) || 0) : 0
  } catch {
    return 0
  }
}

function countAiCall(): void {
  try {
    localStorage.setItem(AI_USAGE_KEY, JSON.stringify({ day: todayKey(), n: aiCallsToday() + 1 }))
  } catch {
    /* storage blocked: the cap just can't count on this device */
  }
}

/** Thrown instead of calling the cloud; the message is written for the user. */
export class AiBlockedError extends Error {
  reason: 'private' | 'cap' | 'body'
  constructor(reason: 'private' | 'cap' | 'body', message: string) {
    super(message)
    this.reason = reason
  }
}


/** Thrown when the deployed cloud function is older than the app and does not know this request type. */
export class AiServiceOutdatedError extends Error {
  constructor() { super('The cloud AI helper needs an update, so this estimate is not available yet.') }
}

/** Reads the function's own error text from a failed call, if there is one (supabase-js hides it behind a generic message). */
async function functionErrorText(error: unknown): Promise<string> {
  try {
    const ctx = (error as { context?: Response }).context
    if (ctx && typeof ctx.json === 'function') {
      const body = (await ctx.clone().json()) as { error?: unknown }
      if (typeof body?.error === 'string') return body.error
    }
  } catch { /* no readable body */ }
  return ''
}

/** The sentence to show for any cloud AI failure: the real cause, in plain words, never a vague "unavailable". */
export function describeAiFailure(e: unknown): string {
  if (e instanceof AiBlockedError) return e.message
  if (e instanceof AiServiceOutdatedError) return `${e.message} Please type the numbers in.`
  const m = e instanceof Error ? e.message : ''
  if (/unreachable|Failed to fetch|NetworkError|network/i.test(m)) return "Couldn't reach the AI service. Check your connection, or type the numbers in."
  return "The AI couldn't make an estimate right now. Please type the numbers in."
}

/** The only fields the app may send to the edge function: food text, a photo, and portion words. Nothing about the person. */
const ALLOWED_BODY_KEYS = new Set(['imageBase64', 'mimeType', 'split', 'note', 'conversation', 'estimate', 'label', 'fix', 'exercise'])

/**
 * Every cloud AI request goes through here (photo, text, estimate, label, fix). It refuses in
 * private mode, refuses past the daily cap, and refuses any body carrying a field outside the
 * allow-list, so email/weight/DOB/goals cannot be attached by accident.
 */
export async function invokeIdentifyFood<T>(body: Record<string, unknown>) {
  if (isPrivateMode()) throw new AiBlockedError('private', 'Private mode is on, so nothing is sent to the cloud. Turn it off in Settings to use AI, or enter the numbers yourself.')
  const extra = Object.keys(body).filter((k) => !ALLOWED_BODY_KEYS.has(k))
  if (extra.length > 0) throw new AiBlockedError('body', `Blocked: request carried a field NUTRYOS does not send (${extra.join(', ')}).`)
  if (aiCallsToday() >= AI_DAILY_CAP)
    throw new AiBlockedError('cap', `You've used today's ${AI_DAILY_CAP} cloud AI estimates. Logging still works from your foods and the NZ/AU table, and AI comes back at midnight.`)
  countAiCall()
  return supabase.functions.invoke<T>('identify-food', { body })
}

export interface AiEstimate {
  name: string
  calories: number
  proteinG: number
  fatG: number
  carbsG: number
  confidence: 'low' | 'medium'
}

interface RawEstimate {
  name?: string
  kcal?: number
  protein_g?: number
  fat_g?: number
  carbs_g?: number
  confidence?: string
}

/**
 * Step 4: asks the identify-food edge function (Gemini key held server-side, never in the app) to
 * estimate macros for the given portions. Sends ONLY the food names and grams. Returns one entry
 * per input item, or null for an item the AI couldn't estimate (an estimate of 0 kcal counts as
 * "couldn't", so it can't sneak a silent zero back in).
 */
export async function estimateMacrosViaCloud(items: Array<{ name: string; grams: number }>): Promise<Array<AiEstimate | null>> {
  const { data, error } = await invokeIdentifyFood<{ items?: RawEstimate[]; error?: string }>({
    estimate: items.map((i) => ({ name: i.name, grams: i.grams })),
  })
  if (error) {
    const body = await functionErrorText(error)
    if (/imageBase64 and mimeType are required/i.test(body)) throw new AiServiceOutdatedError()
    throw new Error(`AI estimate service unreachable: ${error.message}`)
  }
  if (data?.error) {
    if (/imageBase64 and mimeType are required/i.test(data.error)) throw new AiServiceOutdatedError()
    throw new Error(`AI estimate service error: ${data.error}`)
  }
  const raw = data?.items ?? []
  return items.map((it, i) => {
    const r = raw[i]
    const kcal = Number(r?.kcal)
    if (!r || !(kcal > 0)) return null
    const n = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.round(Number(v) * 10) / 10 : 0)
    return {
      name: it.name,
      calories: Math.round(kcal),
      proteinG: n(r.protein_g),
      fatG: n(r.fat_g),
      carbsG: n(r.carbs_g),
      // An AI estimate is never 'high', whatever the model claims about itself.
      confidence: r.confidence === 'medium' || r.confidence === 'high' ? 'medium' : 'low',
    }
  })
}

/** Per-100 g numbers read off a nutrition panel. */
export interface LabelReading {
  name: string
  per100g: { kcal: number; proteinG: number; fatG: number; carbsG: number }
  servingG?: number
}

interface RawLabel {
  name?: unknown
  serving_g?: unknown
  per_100g?: { kcal?: unknown; protein_g?: unknown; fat_g?: unknown; carbs_g?: unknown }
  per_serving?: { kcal?: unknown; protein_g?: unknown; fat_g?: unknown; carbs_g?: unknown }
}

const pos = (v: unknown): number | undefined => {
  const n = typeof v === 'string' ? Number(v) : v
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : undefined
}

/**
 * Validates what the label-reading service says (pure, unit-tested). Prefers the printed per-100 g
 * column; otherwise scales the per-serving column by 100 / serving_g. Returns null unless kcal > 0
 * and the numbers are physically possible, so a bad read can never become a silent 0.
 */
export function parseLabelReading(raw: RawLabel | null | undefined): LabelReading | null {
  if (!raw) return null
  const servingG = pos(raw.serving_g)
  let src = raw.per_100g
  let factor = 1
  if (!(pos(src?.kcal)! > 0)) {
    src = raw.per_serving
    if (!servingG || !(servingG > 0)) return null
    factor = 100 / servingG
  }
  const kcal = pos(src?.kcal)
  if (kcal === undefined || !(kcal > 0)) return null
  const r1 = (v: number) => Math.round(v * factor * 10) / 10
  const per100g = {
    kcal: Math.round(kcal * factor),
    proteinG: r1(pos(src?.protein_g) ?? 0),
    fatG: r1(pos(src?.fat_g) ?? 0),
    carbsG: r1(pos(src?.carbs_g) ?? 0),
  }
  if (per100g.kcal > 950 || per100g.proteinG + per100g.fatG + per100g.carbsG > 105) return null
  return {
    name: typeof raw.name === 'string' ? raw.name.trim().slice(0, 80) : '',
    per100g,
    servingG: servingG && servingG > 0 && servingG <= 3000 ? servingG : undefined,
  }
}

/**
 * Reads a nutrition-label photo through the identify-food edge function (the Gemini key stays
 * server-side). Callers MUST have the user's cloud-AI consent first (CloudAiConsentSheet). The
 * function must support `{label:{imageBase64,mimeType}}`; the version deployed before Phase 3 does
 * not and answers 400, which surfaces here as a thrown error so the UI shows the manual path.
 * Returns null when the service answered but could not read usable numbers.
 */
export async function readLabelViaCloud(photo: Blob): Promise<LabelReading | null> {
  const imageBase64 = await new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '')
    r.onerror = () => reject(r.error)
    r.readAsDataURL(photo)
  })
  const { data, error } = await invokeIdentifyFood<{ label?: RawLabel; error?: string }>({
    label: { imageBase64, mimeType: photo.type || 'image/jpeg' },
  })
  if (error) throw new Error(`Label reading unavailable: ${error.message}`)
  if (data?.error) throw new Error(`Label reading unavailable: ${data.error}`)
  return parseLabelReading(data?.label)
}

export interface ExerciseGuess { exercise: string; confidence: 'high' | 'medium' | 'low'; equipment: string }

/** Asks the cloud helper what exercise or machine a photo shows, choosing from `candidates`. Returns null when it cannot tell. */
export async function identifyExerciseViaCloud(imageBase64: string, mimeType: string, candidates: string[]): Promise<ExerciseGuess | null> {
  const { data, error } = await invokeIdentifyFood<{ exercise?: Partial<ExerciseGuess>; error?: string }>({ exercise: { imageBase64, mimeType, candidates } })
  if (error) {
    const body = await functionErrorText(error)
    if (/imageBase64 and mimeType are required/i.test(body)) throw new AiServiceOutdatedError()
    throw new Error(`Exercise photo service unreachable: ${error.message}`)
  }
  if (data?.error) throw new Error(`Exercise photo service error: ${data.error}`)
  const name = String(data?.exercise?.exercise ?? '').trim()
  if (!name) return null
  const c = data?.exercise?.confidence
  return { exercise: name.slice(0, 60), confidence: c === 'high' || c === 'medium' ? c : 'low', equipment: String(data?.exercise?.equipment ?? '').slice(0, 40) }
}
