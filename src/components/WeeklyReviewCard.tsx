import { useEffect, useMemo, useState } from 'react'
import { Play, Sparkles } from 'lucide-react'
import { listMealsSince } from '@/lib/mealsRepo'
import { lastNDaysCalorieTotals } from '@/lib/stats'
import { listWeightLogsSince, type WeightLog } from '@/lib/weightRepo'
import { localWeightsSince, mergeWeights } from '@/lib/weightLocal'
import { loadWeekGoal, sessionsThisWeek } from '@/lib/gymStats'
import { loadSessions } from '@/lib/strength'
import { weeklyReview } from '@/lib/weeklyReview'
import { useEffects } from '@/lib/effects'
import { getWaterHistory } from '@/lib/waterTracking'
import { weekStory, type WeekStoryData } from '@/lib/weekStory'
import { WeekStory } from '@/components/WeekStory'
import type { Goals, Meal } from '@/lib/types'

const TONE: Record<'good' | 'neutral' | 'nudge', string> = { good: '#34d399', neutral: '#10d8ff', nudge: '#ffb800' }

/** One short review of the last week: food, weight and training, with a single suggestion. Reads this account's own data only. */
export function WeeklyReviewCard({ userId, goals, displayName }: { userId: string; goals: Goals; displayName?: string | null }) {
  const magic = useEffects() === 'magic'
  const [story, setStory] = useState<WeekStoryData | null>(null)
  const [meals, setMeals] = useState<Meal[] | null>(null)
  const [weights, setWeights] = useState<WeightLog[]>([])
  useEffect(() => {
    let alive = true
    const since7 = new Date(Date.now() - 8 * 864e5).toISOString()
    const since14 = new Date(Date.now() - 15 * 864e5).toISOString()
    listMealsSince(userId, since7).then((m) => { if (alive) setMeals(m) }).catch(() => { if (alive) setMeals([]) })
    const local = localWeightsSince(userId, since14)
    listWeightLogsSince(userId, since14).then((r) => { if (alive) setWeights(mergeWeights(r, local)) }).catch(() => { if (alive) setWeights(local) })
    return () => { alive = false }
  }, [userId])

  const review = useMemo(() => {
    if (meals === null) return null
    const days = lastNDaysCalorieTotals(meals, goals, 7).filter((d) => d.hasData)
    const sorted = [...weights].sort((a, b) => Date.parse(a.loggedAt) - Date.parse(b.loggedAt))
    return weeklyReview({
      loggedDays: days.length,
      avgKcal: days.length ? days.reduce((s, d) => s + d.calories, 0) / days.length : null,
      goalKcal: goals.calorieGoal,
      weightChangeKg: sorted.length >= 2 ? Math.round((sorted[sorted.length - 1].weightKg - sorted[0].weightKg) * 10) / 10 : null,
      sessions: sessionsThisWeek(loadSessions(userId)),
      sessionGoal: loadWeekGoal(),
    })
  }, [meals, weights, goals, userId])

  if (!review) return null
  const build = () => weekStory(meals ?? [], goals, loadSessions(userId), getWaterHistory())
  const playable = build() ? build : null
  const accent = TONE[review.tone]
  return (
    <section aria-label="Weekly review" className="glass-card mx-4 mt-3 flex w-[calc(100%-2rem)] flex-col gap-2 p-4" data-testid="weekly-review" style={{ boxShadow: `inset 3px 0 0 ${accent}` }}>
      <header className="flex items-center gap-2">
        <Sparkles size={16} style={{ color: accent }} aria-hidden="true" />
        <span className="text-caption uppercase tracking-wider text-text-tertiary">Your week</span>
      </header>
      <h2 className="text-base font-semibold text-text-primary" data-testid="weekly-review-headline">{review.headline}</h2>
      <ul className="flex flex-col gap-1 text-sm text-text-secondary">{review.lines.map((l) => <li key={l}>{l}</li>)}</ul>
      <p className="rounded-xl px-3 py-2 text-sm text-text-primary" style={{ background: `color-mix(in oklab, ${accent} 14%, transparent)` }}><b>One thing to try:</b> {review.suggestion}</p>
      {magic && playable && (
        <button type="button" onClick={() => setStory(playable())} className="flex min-h-12 items-center justify-center gap-2 rounded-full text-body font-semibold" style={{ background: accent, color: '#08080c' }}><Play size={16} fill="currentColor" aria-hidden="true" /> Play my week</button>
      )}
      {story && <WeekStory week={story} suggestion={review.suggestion} name={displayName} onClose={() => setStory(null)} />}
    </section>
  )
}
