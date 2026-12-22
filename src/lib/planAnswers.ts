import type { ActivityLevel, Sex } from '@/lib/bmr'

/** The setup answers behind the current goal, kept on this device only, so the plan can be changed without typing everything again. */
export interface PlanAnswers { sex: Sex; age: number; heightCm: number; weightKg: number; targetWeightKg: number; activityLevel: ActivityLevel; goalRate: number; savedOn: string }
const KEY = 'nutryos.plan.v1'
const num = (n: unknown, lo: number, hi: number) => typeof n === 'number' && Number.isFinite(n) && n > lo && n < hi

export function loadPlan(): Partial<PlanAnswers> {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? {}, out: Partial<PlanAnswers> = {}
    if (r.sex === 'male' || r.sex === 'female') out.sex = r.sex
    if (['sedentary', 'light', 'moderate', 'very_active'].includes(r.activityLevel)) out.activityLevel = r.activityLevel
    if (num(r.age, 0, 120)) out.age = r.age
    if (num(r.heightCm, 50, 260)) out.heightCm = r.heightCm
    if (num(r.weightKg, 20, 400)) out.weightKg = r.weightKg
    if (num(r.targetWeightKg, 20, 400)) out.targetWeightKg = r.targetWeightKg
    if (num(r.goalRate, 0.04, 1.01)) out.goalRate = r.goalRate
    // someone can use the app for years: age moves on by itself
    if (out.age && typeof r.savedOn === 'string') { const y = Math.floor((Date.now() - Date.parse(r.savedOn)) / 31_557_600_000); if (y > 0 && y < 80) out.age += y }
    return out
  } catch { return {} }
}
export function savePlan(p: PlanAnswers): void {
  try { localStorage.setItem(KEY, JSON.stringify(p)) } catch { /* blocked: changing the plan just asks again */ }
}
