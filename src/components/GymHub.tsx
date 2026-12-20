import { lazy, Suspense, useEffect, useState } from 'react'
import { Flame, Trophy } from 'lucide-react'
import { hapticTap } from '@/lib/haptics'
import { FigureSexPick, LiftFigure } from '@/components/LiftFigure'
import { MyAvatar } from '@/components/AvatarArt'
import { getCachedDisplayName } from '@/lib/displayNameCache'
import { cycleDay, howToUrl, liftSeries, loadWeekGoal, loadWeekPlan, nextRoutine, prBoard, saveWeekGoal, saveWeekPlan, sessionsThisWeek, STARTER_SPLITS, todaysRoutine, weekdayIndex, weekStreak, weeklyVolume } from '@/lib/gymStats'
import { gymSyncStatus, GYM_SYNC_STATUS_EVENT, type GymSyncStatus } from '@/lib/gymSync'
import { newSession, upsertRoutine, type Routine, type StrengthSession } from '@/lib/strength'

const MimiNotes = lazy(() => import('@/components/MimiNotes')) // the exercise data is large, so it loads only when a lift is opened
const GYM = '#34d399'

/**
 * "My gym": a personal training home built only from this device's strength log. Week goal ring, week streak,
 * 8-week volume bars, strongest lifts, one-tap starter splits and a "how to" link per lift. Nothing leaves the device.
 */
export function GymHub({ sessions, routines, onRoutines, onStart }: {
  sessions: StrengthSession[]
  routines: Routine[]
  onRoutines: (r: Routine[]) => void
  onStart: (s: StrengthSession) => void
}) {
  const [goal, setGoal] = useState(loadWeekGoal)
  const [openLift, setOpenLift] = useState<string | null>(null)
  const [plan, setPlan] = useState(loadWeekPlan)
  const calm = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const done = sessionsThisWeek(sessions)
  const streak = weekStreak(sessions)
  const vol = weeklyVolume(sessions, 8)
  const max = Math.max(1, ...vol)
  const board = prBoard(sessions, 5)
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

      <div>
        <div className="mb-1 flex items-baseline justify-between text-caption text-text-tertiary">
          <span>Weekly volume, last 8 weeks</span>
          {vol.some((v) => v > 0) && <span data-testid="gym-vol-peak">peak {Math.round(Math.max(...vol)).toLocaleString()} kg</span>}
        </div>
        <div className="relative flex h-14 items-end gap-1.5" role="img" aria-label={`Weekly volume in kilograms, oldest first: ${vol.join(', ')}`}>
          {vol.map((v, i) => (
            <div key={i} className="flex-1 rounded-t" style={{ height: `${Math.max(6, (v / max) * 100)}%`, background: i === vol.length - 1 ? GYM : 'rgba(52,211,153,.35)', opacity: v ? 1 : 0.35, transition: calm ? 'none' : 'height .8s cubic-bezier(.16,1,.3,1)' }} />
          ))}
          {!vol.some((v) => v > 0) && (
            <p data-testid="gym-vol-empty" className="pointer-events-none absolute inset-0 flex items-center justify-center text-center text-caption text-text-secondary">
              Finish a strength session to start your weekly bars
            </p>
          )}
        </div>
      </div>

      {board.length > 0 && (
        <div>
          <div className="mb-1 flex items-center gap-1 text-caption text-text-tertiary"><Trophy size={14} aria-hidden="true" style={{ color: '#fbbf24' }} />Strongest lifts (estimated 1 rep max)</div>
          <ul className="grid gap-1.5">
            {board.map((r, i) => (
              <li key={r.name} className="rounded-xl border border-white/10 bg-bg-secondary px-3 py-1.5 text-caption">
                <div className="flex items-center justify-between gap-2">
                  <button type="button" aria-expanded={openLift === r.name} aria-label={`${r.name}, ${r.best1RM} kilograms estimated one rep max. Show progress`} className="flex min-h-11 min-w-0 flex-1 items-center text-left" onClick={() => { hapticTap(); setOpenLift(openLift === r.name ? null : r.name) }}>
                    <b className="mr-2 inline-block text-text-tertiary">{i + 1}</b>{' '}<span className="truncate capitalize">{r.name}</span>
                  </button>
                  <span className="flex shrink-0 items-center gap-3"><b>{r.best1RM} kg</b>
                    <a href={howToUrl(r.name)} target="_blank" rel="noopener noreferrer" aria-label={`How to do ${r.name} (opens in a new tab)`} className="inline-flex min-h-11 items-center px-1 text-text-secondary underline">How to</a>
                  </span>
                </div>
                {openLift === r.name && <><LiftFigure name={r.name} calm={calm} /><FigureSexPick /><Suspense fallback={null}><MimiNotes name={r.name} /></Suspense><LiftChart points={liftSeries(sessions, r.name)} calm={calm} /></>}
              </li>
            ))}
          </ul>
        </div>
      )}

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
            <button key={r.id} type="button" className="min-h-11 rounded-xl px-3 py-2 text-caption font-semibold" style={{ border: `1px solid ${lead?.id === r.id ? GYM : GYM + '66'}`, background: lead?.id === r.id ? `${GYM}33` : `${GYM}1a`, color: GYM }}
              onClick={() => { hapticTap(); onStart(newSession(new Date(), r.exercises)) }}>
              {lead?.id === r.id ? (today ? 'Today: ' : 'Up next: ') : 'Start '}{r.name}{lead?.id === r.id ? '' : ' now'}
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

function LiftChart({ points, calm }: { points: { at: string; best1RM: number }[]; calm: boolean }) {
  if (points.length < 2) return <p className="pb-2 text-text-tertiary">Log this lift in one more session to see your progress.</p>
  const W = 260, H = 64, vals = points.map((p) => p.best1RM), lo = Math.min(...vals), hi = Math.max(...vals), span = Math.max(1, hi - lo)
  const xy = points.map((p, i) => [4 + (i / (points.length - 1)) * (W - 8), H - 6 - ((p.best1RM - lo) / span) * (H - 14)] as const)
  const gain = vals[vals.length - 1] - vals[0]
  return (
    <div className="pb-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-16 w-full" role="img" aria-label={`Estimated one rep max over your last ${points.length} sessions: ${vals.join(', ')} kilograms`}>
        <polyline fill="none" stroke={GYM} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" points={xy.map((q) => q.join(',')).join(' ')} style={calm ? undefined : { strokeDasharray: 600, strokeDashoffset: 0, animation: 'gymdraw .9s cubic-bezier(.16,1,.3,1)' }} />
        <circle cx={xy[xy.length - 1][0]} cy={xy[xy.length - 1][1]} r="4" fill={GYM} />
      </svg>
      <p className="text-text-tertiary">Best {Math.max(...vals)} kg, latest {vals[vals.length - 1]} kg ({gain === 0 ? 'same as your first' : `${gain > 0 ? 'up' : 'down'} ${Math.abs(gain)} kg from your first`}), over {points.length} sessions.</p>
      <style>{'@keyframes gymdraw{from{stroke-dashoffset:600}to{stroke-dashoffset:0}}'}</style>
    </div>
  )
}
