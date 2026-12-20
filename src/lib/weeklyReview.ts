/**
 * The weekly review: this week's numbers turned into one plain sentence per area and ONE suggestion.
 * Pure and deliberately cautious: it states what the numbers show, never diagnoses, and says when there is too little data.
 */
export interface WeekNumbers {
  loggedDays: number          // days in the last 7 with at least one meal logged
  avgKcal: number | null      // average calories on the logged days
  goalKcal: number
  weightChangeKg: number | null // newest minus oldest weight within the last 14 days, null if fewer than 2 logs
  sessions: number            // finished strength sessions in the last 7 days
  sessionGoal: number
}
export interface WeekReview { headline: string; lines: string[]; suggestion: string; tone: 'good' | 'neutral' | 'nudge' }

const kcal = (n: number) => `${Math.round(n).toLocaleString()} kcal`
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1)} kg`

export function weeklyReview(w: WeekNumbers): WeekReview {
  const lines: string[] = []
  if (w.loggedDays < 4) {
    lines.push(`You logged food on ${w.loggedDays} of the last 7 days.`)
    if (w.sessions > 0 || w.sessionGoal > 0) lines.push(`Training: ${w.sessions} of ${w.sessionGoal} sessions.`)
    return { headline: 'Not enough logged days yet for a trend', lines, suggestion: 'Log at least 4 days a week and this review gets useful. Tap the mic and say what you ate, it takes a few seconds.', tone: 'nudge' }
  }
  const ratio = w.avgKcal !== null && w.goalKcal > 0 ? w.avgKcal / w.goalKcal : null
  let kcalState: 'on' | 'over' | 'under' = 'on'
  if (w.avgKcal !== null && ratio !== null) {
    lines.push(`Average ${kcal(w.avgKcal)} a day on ${w.loggedDays} logged days, against a goal of ${kcal(w.goalKcal)}.`)
    if (ratio > 1.1) kcalState = 'over'
    else if (ratio < 0.85) kcalState = 'under'
  }
  if (w.weightChangeKg !== null) lines.push(`Weight over the last two weeks: ${signed(w.weightChangeKg)}.`)
  lines.push(`Training: ${w.sessions} of ${w.sessionGoal} ${w.sessionGoal === 1 ? 'session' : 'sessions'} this week.`)

  const behind = w.sessionGoal > 0 && w.sessions < w.sessionGoal
  let suggestion: string, headline: string, tone: WeekReview['tone']
  if (kcalState === 'over') {
    headline = 'Calories ran above your goal'; tone = 'nudge'
    suggestion = `You averaged about ${Math.round((ratio! - 1) * 100)}% over. Pick the meal that usually runs biggest and trim one portion this week.`
  } else if (kcalState === 'under') {
    headline = 'Calories ran well under your goal'; tone = 'nudge'
    suggestion = 'Eating far under your goal for days is hard to keep up. Add a solid snack and check whether meals are being left unlogged.'
  } else if (behind) {
    headline = 'Food is on track, training is behind'; tone = 'neutral'
    suggestion = `You are ${w.sessionGoal - w.sessions} session${w.sessionGoal - w.sessions === 1 ? '' : 's'} short of this week's goal. One planned session on a day you are usually free is enough to catch up.`
  } else {
    headline = 'A solid week: food and training on track'; tone = 'good'
    suggestion = 'Keep the same routine next week. If you want a challenge, add one set to your first lift.'
  }
  return { headline, lines, suggestion, tone }
}
