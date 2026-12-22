import { useEffect, useState } from 'react'
import { hapticTap } from '@/lib/haptics'
import { loadWeekGoal, loadWeekPlan, sessionsThisWeek, todaysRoutine } from '@/lib/gymStats'
import { GYM_CHANGE_EVENT, loadRoutines, loadSessions, requestStartWorkout } from '@/lib/strength'

const GYM = '#34d399'

/**
 * The workout glass on Today, the sibling of the water glass: a glass kettlebell that fills as the week's sessions
 * goal fills, with the same slow double wave. The fill is the real progress; the motion is decoration and stops under
 * reduced motion. Always visible, and the button starts (or resumes) today's workout in one tap.
 */
function KettlebellGlass({ pct }: { pct: number }) {
  const top = 36, bottom = 88 // liquid surface travels between these y values
  const y = bottom - ((bottom - top) * pct) / 100
  const body = 'M36 33a27 27 0 1 0 0.01 0z'
  return (
    <div className="h-24 w-[72px] shrink-0" data-testid="workout-glass" data-fill={Math.round(pct)}>
      <svg viewBox="0 0 72 96" className="h-full w-full overflow-visible" aria-hidden="true" focusable="false">
        <defs>
          <clipPath id="kg-clip"><path d={body} /></clipPath>
          <linearGradient id="kg-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6ee7b7" /><stop offset="1" stopColor="#8b5cf6" /></linearGradient>
          <linearGradient id="kg-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#a7f3d0" /><stop offset="1" stopColor="#a78bfa" /></linearGradient>
        </defs>
        <path d="M17 43V26Q17 15 28 15H44Q55 15 55 26V43" fill="none" stroke="url(#kg-rim)" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" opacity="0.92" />
        <path d="M26 22H46" fill="none" stroke="white" strokeWidth="1.8" strokeLinecap="round" opacity="0.4" />
        <path d={body} fill="color-mix(in oklab, #a7f3d0 10%, transparent)" />
        <g clipPath="url(#kg-clip)">
          <g className="kg-level" style={{ transform: `translateY(${y}px)` }}>
            <g className="kg-wave kg-wave-back"><path d="M-72 4q18-8 36 0t36 0 36 0 36 0V100H-72z" fill="#8b5cf6" opacity="0.55" /></g>
            <g className="kg-wave kg-wave-front"><path d="M-72 4q18 7 36 0t36 0 36 0 36 0V100H-72z" fill="url(#kg-fill)" /></g>
            {pct > 3 && (<g className="kg-bubbles" fill="#ecfdf5"><circle className="kg-b1" cx="28" cy="70" r="2" /><circle className="kg-b2" cx="44" cy="76" r="1.6" /><circle className="kg-b3" cx="36" cy="72" r="1.2" /></g>)}
          </g>
        </g>
        <path d={body} fill="none" stroke="url(#kg-rim)" strokeWidth="2.5" />
        <path d="M18 52a20 20 0 0 1 8-14" fill="none" stroke="white" strokeWidth="2.4" strokeLinecap="round" opacity="0.5" />
      </svg>
    </div>
  )
}

export function TodayWorkoutStrip({ userId }: { userId: string }) {
  const read = () => {
    const sessions = loadSessions(userId)
    const now = new Date()
    const t0 = new Date(now); t0.setHours(0, 0, 0, 0)
    return {
      routine: todaysRoutine(loadWeekPlan(), loadRoutines(userId), now),
      doneToday: sessions.some((s) => s.endedAt && Date.parse(s.endedAt) >= t0.getTime()),
      open: sessions.some((s) => !s.endedAt),
      done: sessionsThisWeek(sessions, now),
      goal: loadWeekGoal(),
    }
  }
  const [st, setSt] = useState(read)
  useEffect(() => {
    const on = () => setSt(read())
    window.addEventListener(GYM_CHANGE_EVENT, on)
    return () => window.removeEventListener(GYM_CHANGE_EVENT, on)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId])

  const pct = Math.min(100, (st.done / Math.max(1, st.goal)) * 100)
  const headline = st.open ? 'Workout in progress' : st.doneToday ? 'Done today. Nice work.' : st.routine ? `Today: ${st.routine.name}` : 'No workout planned today'
  const sub = st.routine && !st.doneToday && !st.open ? `${st.routine.exercises.length} exercises planned` : `${st.done} of ${st.goal} sessions this week`
  const label = st.open ? 'Resume workout' : st.doneToday ? 'Start another' : st.routine ? `Start ${st.routine.name}` : 'Start a workout'

  return (
    <div className="glass-card card-tone card-tone-violet mx-4 mt-3 flex w-[calc(100%-2rem)] items-center gap-4 p-4" data-testid="today-workout-strip">
      <KettlebellGlass pct={pct} />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div>
          <div className="text-caption uppercase tracking-wider text-text-tertiary">Workout</div>
          <p className="text-body font-semibold text-text-primary" aria-live="polite">{headline}</p>
          <p className="text-caption text-text-secondary">{sub}</p>
        </div>
        <button
          type="button"
          onClick={() => { hapticTap(); requestStartWorkout() }}
          className="min-h-11 rounded-xl border px-3 py-2 text-caption font-semibold transition active:scale-95"
          style={{ borderColor: `${GYM}66`, backgroundColor: `${GYM}1a`, color: 'var(--color-gym-text)' }}
        >
          {label}
        </button>
      </div>
    </div>
  )
}
