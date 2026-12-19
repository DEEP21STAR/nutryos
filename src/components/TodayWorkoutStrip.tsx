import { useEffect, useState } from 'react'
import { Dumbbell, Check } from 'lucide-react'
import { hapticTap } from '@/lib/haptics'
import { loadWeekPlan, todaysRoutine } from '@/lib/gymStats'
import { GYM_CHANGE_EVENT, loadRoutines, loadSessions } from '@/lib/strength'

const GYM = '#34d399'

/**
 * One line near the top of Today: the routine planned for today (from the weekly plan in My gym), or "done" once a
 * session has been finished today. Shows nothing on rest days or when no plan is set, so it never nags. Tapping it
 * scrolls to My gym, where the session is started. Reads this device's data only and re-reads when it changes.
 */
export function TodayWorkoutStrip({ userId }: { userId: string }) {
  const read = () => {
    const routine = todaysRoutine(loadWeekPlan(), loadRoutines(userId), new Date())
    const t0 = new Date(); t0.setHours(0, 0, 0, 0)
    const doneToday = loadSessions(userId).some((s) => s.endedAt && Date.parse(s.endedAt) >= t0.getTime())
    return { routine, doneToday }
  }
  const [state, setState] = useState(read)
  useEffect(() => {
    const on = () => setState(read())
    window.addEventListener(GYM_CHANGE_EVENT, on)
    return () => window.removeEventListener(GYM_CHANGE_EVENT, on)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId])
  if (!state.routine) return null
  const { routine, doneToday } = state
  return (
    <button
      type="button"
      data-testid="today-workout-strip"
      onClick={() => { hapticTap(); document.querySelector('[data-testid="gym-hub"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }}
      className="mx-4 mt-3 flex min-h-12 w-[calc(100%-2rem)] items-center gap-3 rounded-2xl px-4 py-2 text-left ring-1 transition active:scale-[0.98]"
      style={{ background: GYM + '1f', ['--tw-ring-color' as string]: GYM + '55' }}
    >
      {doneToday ? <Check size={18} aria-hidden="true" style={{ color: GYM }} /> : <Dumbbell size={18} aria-hidden="true" style={{ color: GYM }} />}
      <span className="min-w-0 flex-1">
        <span className="block text-caption text-text-tertiary">{doneToday ? 'Workout done today' : "Today's workout"}</span>
        <span className="block truncate text-body font-semibold">{routine.name}<span className="font-normal text-text-secondary"> · {routine.exercises.length} exercises</span></span>
      </span>
      <span className="shrink-0 text-caption font-semibold" style={{ color: GYM }}>{doneToday ? 'View' : 'Start'}</span>
    </button>
  )
}
