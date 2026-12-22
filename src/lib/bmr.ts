import type { Goals } from '@/lib/types'

export type Sex = 'male' | 'female'
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'very_active'
export type GoalDirection = 'lose' | 'maintain' | 'gain'

export interface OnboardingAnswers {
  sex: Sex
  age: number
  heightCm: number
  weightKg: number
  activityLevel: ActivityLevel
  goalDirection: GoalDirection
  /** kg per week, only meaningful when goalDirection !== 'maintain'. Positive number regardless
   * of direction — the sign is applied by calculateGoals below. */
  goalRateKgPerWeek: number
}

/** Real activity multipliers (Mifflin-St Jeor / TDEE convention) — not invented. */
const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  very_active: 1.725,
}

/** 1kg of bodyweight change ≈ 7700 kcal, the standard real-world approximation used by
 * MyFitnessPal/MacroFactor-style calculators (not the older, less accurate 3500kcal/lb figure
 * misapplied to kg). */
const KCAL_PER_KG = 7700

/**
 * Mifflin-St Jeor equation — the NIH-recommended BMR formula, more accurate than the older
 * Harris-Benedict equation it replaced. Real, sourced formula, not approximated.
 */
export function calculateBMR(sex: Sex, weightKg: number, heightCm: number, age: number): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age
  return sex === 'male' ? base + 5 : base - 161
}

export function calculateTDEE(bmr: number, activityLevel: ActivityLevel): number {
  return bmr * ACTIVITY_FACTORS[activityLevel]
}

/** Lowest daily target the wizard will set for weight loss: the usual general-guidance minimums, not personal medical advice. */
export function minimumCalories(sex: Sex): number {
  return sex === 'male' ? 1500 : 1200
}

function rawCalorieGoal(a: OnboardingAnswers): { raw: number; tdee: number } {
  const tdee = calculateTDEE(calculateBMR(a.sex, a.weightKg, a.heightCm, a.age), a.activityLevel)
  const delta = (a.goalRateKgPerWeek * KCAL_PER_KG) / 7
  return { tdee, raw: tdee + (a.goalDirection === 'lose' ? -delta : a.goalDirection === 'gain' ? delta : 0) }
}

/** True when the chosen pace would have gone under the minimum, so the target was raised. */
export function goalWasRaised(a: OnboardingAnswers): boolean {
  const { raw, tdee } = rawCalorieGoal(a)
  return a.goalDirection === 'lose' && raw < Math.min(minimumCalories(a.sex), tdee)
}

/**
 * Full pipeline: BMR -> TDEE -> goal-adjusted calorie target -> macro split.
 * Macro split matches the research brief: protein ~2g/kg bodyweight, fat ~25% of calories,
 * carbs fill the remainder — the same convention MyFitnessPal/MacroFactor-style tools use.
 */
export function calculateGoals(answers: OnboardingAnswers): Goals {
  const { raw, tdee } = rawCalorieGoal(answers)
  // Never below the minimum for weight loss, but never above what this person burns either.
  const calorieGoal = Math.round(goalWasRaised(answers) ? Math.min(minimumCalories(answers.sex), tdee) : raw)

  const proteinGoalG = Math.round(answers.weightKg * 2)
  const fatGoalG = Math.round((calorieGoal * 0.25) / 9)
  const proteinKcal = proteinGoalG * 4
  const fatKcal = fatGoalG * 9
  const carbsGoalG = Math.max(0, Math.round((calorieGoal - proteinKcal - fatKcal) / 4))

  return { calorieGoal, proteinGoalG, fatGoalG, carbsGoalG }
}

/** kg a week this plan really moves, worked back from the calories it sets. Slower than asked when the target was raised to the minimum. */
export function realRateKgPerWeek(a: OnboardingAnswers): number {
  if (a.goalDirection === 'maintain') return 0
  const { tdee } = rawCalorieGoal(a)
  return Math.max(0, (Math.abs(tdee - calculateGoals(a).calorieGoal) * 7) / KCAL_PER_KG)
}

/** Weeks to the target at that real rate. Null when the plan would not get there. An estimate: real bodies slow down as they change. */
export function weeksToTarget(a: OnboardingAnswers, targetKg: number): number | null {
  const gap = Math.abs(a.weightKg - targetKg), rate = realRateKgPerWeek(a)
  return rate < 0.02 ? null : Math.max(1, Math.ceil(gap / rate - 0.05))
}

/** A plain caution for a plan that needs a doctor's view first, or null. General guidance for adults, not medical advice. */
export function planCaution(a: OnboardingAnswers, targetKg: number): string | null {
  if (a.goalDirection !== 'lose') return null
  if (a.age < 18) return 'You are still growing. Please talk to a doctor before trying to lose weight.'
  if (targetKg / (a.heightCm / 100) ** 2 < 18.5) return 'That target is below the healthy weight range for your height. Please talk to a doctor first.'
  return null
}
