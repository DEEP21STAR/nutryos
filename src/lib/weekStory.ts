import { groupMealsByDay, lastNDaysCalorieTotals, localDateKey, type DayVsGoal } from '@/lib/stats'
import { sessionMinutes, sessionVolume, type StrengthSession } from '@/lib/strength'
import type { Goals, Meal } from '@/lib/types'

/** The last seven days as plain facts. Anything with no data is null, and its page is left out of the story. */
export interface WeekStoryData {
  days: DayVsGoal[]
  loggedDays: number
  meals: number
  avgKcal: number
  closest: DayVsGoal | null
  avgProtein: number
  proteinDays: number
  topFood: { name: string; times: number } | null
  water: { days: number; avgMl: number } | null
  training: { sessions: number; minutes: number; volumeKg: number } | null
}

export function weekStory(meals: Meal[], goals: Goals, sessions: StrengthSession[], water: Record<string, number>, now = new Date()): WeekStoryData | null {
  const days = lastNDaysCalorieTotals(meals, goals, 7, now), logged = days.filter((d) => d.hasData)
  if (logged.length === 0) return null
  const keys = new Set(days.map((d) => d.date)), today = days[6].date
  const week = meals.filter((m) => keys.has(localDateKey(m.loggedAt)))
  const protein = [...groupMealsByDay(week).values()].map((d) => d.proteinG)
  const count = new Map<string, { name: string; times: number }>()
  for (const m of week) for (const name of new Set(m.items.map((i) => i.name.trim()).filter(Boolean))) {
    const k = name.toLowerCase(), c = count.get(k)
    if (c) c.times++; else count.set(k, { name, times: 1 })
  }
  const top = [...count.values()].sort((a, b) => b.times - a.times)[0]
  // today is still being eaten, so it cannot be the closest day
  const closest = logged.filter((d) => d.date !== today).sort((a, b) => Math.abs(a.calories - a.goal) - Math.abs(b.calories - b.goal))[0] ?? null
  const sips = days.map((d) => water[d.date] ?? 0).filter((ml) => ml > 0)
  const done = sessions.filter((s) => s.endedAt && keys.has(localDateKey(s.startedAt)))
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length
  return {
    days, loggedDays: logged.length, meals: week.length, avgKcal: Math.round(mean(logged.map((d) => d.calories))), closest,
    avgProtein: Math.round(mean(protein)), proteinDays: protein.filter((p) => p >= goals.proteinGoalG).length,
    topFood: top && top.times >= 2 ? top : null,
    water: sips.length ? { days: sips.length, avgMl: Math.round(mean(sips) / 10) * 10 } : null,
    training: done.length ? { sessions: done.length, minutes: done.reduce((n, s) => n + sessionMinutes(s), 0), volumeKg: Math.round(done.reduce((n, s) => n + sessionVolume(s), 0)) } : null,
  }
}
