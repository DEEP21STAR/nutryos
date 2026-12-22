import { useEffect, useState } from 'react'
import { Flame } from 'lucide-react'
import { hapticTap } from '@/lib/haptics'
import { MyAvatar } from '@/components/AvatarArt'
import { getCachedDisplayName } from '@/lib/displayNameCache'
import { cycleDay, loadWeekGoal, loadWeekPlan, nextRoutine, saveWeekGoal, saveWeekPlan, sessionsThisWeek, STARTER_SPLITS, todaysRoutine, weekdayIndex, weekStreak } from '@/lib/gymStats'
import { gymSyncStatus, GYM_SYNC_STATUS_EVENT, type GymSyncStatus } from '@/lib/gymSync'
import { newSession, upsertRoutine, type Routine, type StrengthSession } from '@/lib/strength'

const GYM = '#34d399'

/**
 * "My gym" on Today: the week goal ring and streak, the weekly plan and one-tap starter splits. Volume trends, personal bests and
 * weight live on the Training tab; the figure, Mimi's notes and the how-to link are inside the session screen. Nothing leaves the device.
 */
export function GymHub({ sessions, routines, onRoutines, onStart }: {
  sessions: StrengthSession[]
  routines: Routine[]
  onRoutines: (r: Routine[]) => void
  onStart: (s: StrengthSession) => void
}) {
  const [goal, setGoal] = useState(loadWeekGoal)
  const [plan, setPlan] = useState(loadWeekPlan)
  const calm = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const done = sessionsThisWeek(sessions)
  const streak = weekStreak(sessions)
  const pct = Math.min(1, done / goal)
  const R = 26, C = 2 * Math.PI * R
  const haveNames = new Set(routines.map((r) => r.name.toLowerCase()))
  const next = nextRoutine(sessions, routines)
  const today = todaysRoutine(plan, routines, new Date())
  const lead = today ?? next // a planned day wins; otherwise the rotation suggests the next routine
  const todayIdx = weekdayIndex(new Date())
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const cycle = (d: number) => { const p = cycleDay(plan, d, routines); setPlan(p); saveWeekPlan(p) }
  const name = (getCachedDisplayName() ?? '').trim().slice(0, 30)
  const splits = STARTER_SPLITS.filter((s) => !haveNames.has(s.name.toLowerCase()))
  const [sync, setSync] = useState<GymSyncStatus>(gymSyncStatus())
  useEffect(() => {
    const on = () => setSync(gymSyncStatus())
    window.addEventListener(GYM_SYNC_STATUS_EVENT, on)
    return () => window.removeEventListener(GYM_SYNC_STATUS_EVENT, on)
  }, [])
  const setG = (n: number) => { const g = Math.min(7, Math.max(1, n)); setGoal(g); saveWeekGoal(g) }

  return (
    <section aria-label="My gym" className="glass-card card-tone card-tone-violet mx-4 mt-3 flex w-[calc(100%-2rem)] flex-col gap-4 p-4" data-testid="gym-hub">
      <div className="flex items-center gap-4">
        <svg width="64" height="64" viewBox="0 0 64 64" role="img" aria-label={`${done} of ${goal} sessions this week`}>
          <circle cx="32" cy="32" r={R} fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="6" />
          <circle cx="32" cy="32" r={R} fill="none" stroke={GYM} strokeWidth="6" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - pct)} transform="rotate(-90 32 32)" style={{ transition: calm ? 'none' : 'stroke-dashoffset .8s cubic-bezier(.16,1,.3,1)', filter: `drop-shadow(0 0 4px ${GYM})` }} />
          <text x="32" y="37" textAnchor="middle" fontSize="15" fontWeight="700" fill="currentColor">{done}/{goal}</text>
        </svg>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-body font-semibold"><MyAvatar size={26} />My gym</div>
          {(name || next) && <div className="text-caption text-text-secondary" data-testid="gym-greeting">{name ? `Kia ora, ${name}.` : 'Kia ora.'}{today ? ` Today: ${today.name}.` : next ? ` Next up: ${next.name}.` : ''}</div>}
          <div className="text-caption text-text-secondary">{done >= goal ? 'Week goal hit. Nice work.' : `${goal - done} to go this week`}</div>
          <div className="mt-1 flex items-start gap-1 text-caption text-text-tertiary"><Flame size={14} aria-hidden="true" className="mt-0.5 shrink-0" style={{ color: streak ? '#fb923c' : undefined }} />{streak ? `${streak}-week streak` : 'Start a streak'}</div>
        </div>
        <div className="flex items-center rounded-full border border-white/10" role="group" aria-label="Sessions per week goal">
          <button type="button" aria-label="Fewer sessions per week" className="min-h-11 min-w-11 text-text-secondary" onClick={() => setG(goal - 1)}>−</button>
          <button type="button" aria-label="More sessions per week" className="min-h-11 min-w-11 text-text-secondary" onClick={() => setG(goal + 1)}>+</button>
        </div>
      </div>

      {(sync === 'local-only' || sync === 'error') && (
        <p className="text-xs text-text-tertiary" data-testid="gym-sync-note" role="status">
          {sync === 'local-only'
            ? 'Gym data is saved on this device only. Cloud backup needs a one-time setup.'
            : "Couldn't reach cloud backup. Your gym data is safe on this device and will retry."}
        </p>
      )}

      {routines.length > 0 && (
        <div data-testid="gym-plan">
          <div className="mb-1 text-caption text-text-tertiary">Your week. Tap a day to choose its routine.</div>
          <div className="grid grid-cols-7 gap-1" role="group" aria-label="Weekly plan">
            {DAYS.map((d, i) => {
              const r = plan[i] ? routines.find((x) => x.id === plan[i]) : null
              return (
                <button key={d} type="button" onClick={() => { hapticTap(); cycle(i) }} data-testid={`plan-day-${i}`}
                  aria-label={`${d}: ${r ? r.name : 'rest'}${i === todayIdx ? ', today' : ''}. Tap to change`}
                  className="flex min-h-14 flex-col items-center justify-center rounded-xl px-0.5 py-1 text-center ring-1 transition active:scale-95"
                  style={{ background: r ? GYM + '26' : 'rgba(255,255,255,.04)', boxShadow: i === todayIdx ? `inset 0 0 0 1.5px ${GYM}` : undefined, borderColor: 'transparent', ['--tw-ring-color' as string]: r ? GYM + '66' : 'rgba(255,255,255,.1)' }}>
                  <span className="text-[11px] text-text-tertiary">{d}</span>
                  <span className="w-full truncate text-[11px] font-semibold">{r ? r.name : 'Rest'}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {splits.length > 0 && (
        <div>
          <div className="mb-1 text-caption text-text-tertiary">Add a starter split</div>
          <div className="flex flex-wrap gap-1.5">
            {splits.map((s) => (
              <button key={s.name} type="button" className="min-h-11 rounded-full border border-white/10 bg-bg-secondary px-3 text-caption text-text-secondary"
                onClick={() => { hapticTap(); onRoutines(upsertRoutine(routines, { id: `s${s.name.toLowerCase().replace(/\W/g, '')}`, name: s.name, exercises: s.exercises, createdAt: new Date().toISOString() })) }}>
                + {s.name}
              </button>
            ))}
          </div>
        </div>
      )}
      {routines.length > 0 && (
        <div className="flex flex-wrap gap-1.5" aria-label="Start a routine now">
          {routines.map((r) => (
            <button key={r.id} type="button" className="min-h-11 rounded-xl px-3 py-2 text-caption font-semibold" style={{ border: `1px solid ${lead?.id === r.id ? GYM : GYM + '66'}`, background: lead?.id === r.id ? `${GYM}33` : `${GYM}1a`, color: 'var(--color-gym-text)' }}
              onClick={() => { hapticTap(); onStart(newSession(new Date(), r.exercises)) }}>
              {lead?.id === r.id ? (today ? 'Today: ' : 'Up next: ') : 'Start '}{r.name}{lead?.id === r.id ? '' : ' now'}
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
