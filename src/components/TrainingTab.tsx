import { useEffect, useMemo, useState } from 'react'
import { Trophy } from 'lucide-react'
import { TrainingDashboard } from '@/components/TrainingDashboard'
import { BodyCard } from '@/components/BodyFigure'
import { WeightSummaryTiles } from '@/components/BodyTrends'
import { personalBests } from '@/lib/gymStats'
import { GYM_CHANGE_EVENT, loadSessions } from '@/lib/strength'
import { listWeightLogsSince } from '@/lib/weightRepo'
import { localWeightsSince, mergeWeights } from '@/lib/weightLocal'
import type { WeightLog } from '@/lib/weightRepo'

const GYM = '#34d399'
const fmtDay = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

function PersonalBests({ userId }: { userId: string }) {
  const [sessions, setSessions] = useState(() => loadSessions(userId))
  useEffect(() => {
    const on = () => setSessions(loadSessions(userId))
    window.addEventListener(GYM_CHANGE_EVENT, on)
    return () => window.removeEventListener(GYM_CHANGE_EVENT, on)
  }, [userId])
  const rows = useMemo(() => personalBests(sessions).slice(0, 10), [sessions])
  return (
    <section aria-label="Personal bests" className="glass-card card-tone card-tone-violet mx-4 mt-3 flex w-[calc(100%-2rem)] flex-col gap-2 p-4" data-testid="personal-bests">
      <header className="flex items-center gap-2">
        <Trophy size={18} style={{ color: '#ffb800' }} aria-hidden="true" />
        <h2 className="text-base font-semibold text-text-primary">Personal bests</h2>
      </header>
      {rows.length === 0 ? (
        <p className="text-sm text-text-secondary" data-testid="pb-empty">Finish a session and your best lifts show here with the day you hit them.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((r) => (
            <li key={r.name} className="flex items-center gap-3 rounded-xl px-3 py-2" style={{ background: 'color-mix(in oklab, var(--color-text-primary) 6%, transparent)' }}>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-text-primary">{r.name.charAt(0).toUpperCase() + r.name.slice(1)}</p>
                <p className="text-[11px] text-text-tertiary">Heaviest {r.heaviestKg} kg · {fmtDay(r.heaviestAt)} · {r.sessions} {r.sessions === 1 ? 'session' : 'sessions'}</p>
              </div>
              <div className="text-right">
                <p className="text-base font-bold tabular-nums" style={{ color: 'var(--color-gym-text)' }}>{Math.round(r.best1RM)} kg</p>
                <p className="text-[11px] text-text-tertiary">est. 1 rep max · {fmtDay(r.best1RMAt)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {rows.length > 0 && <p className="text-[11px] text-text-tertiary">Estimated one-rep max uses the Epley formula, so it is an estimate, not a tested max.</p>}
    </section>
  )
}

function WeightLine({ points }: { points: WeightLog[] }) {
  if (points.length < 2) return null
  const W = 320, H = 72, ys = points.map((p) => p.weightKg), lo = Math.min(...ys), hi = Math.max(...ys), span = hi - lo || 1
  const t0 = Date.parse(points[0].loggedAt), t1 = Date.parse(points[points.length - 1].loggedAt) || t0 + 1
  const x = (p: WeightLog) => 6 + ((Date.parse(p.loggedAt) - t0) / Math.max(1, t1 - t0)) * (W - 12)
  const y = (p: WeightLog) => H - 8 - ((p.weightKg - lo) / span) * (H - 16)
  const d = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p).toFixed(1)},${y(p).toFixed(1)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Weight from ${points[0].weightKg} to ${points[points.length - 1].weightKg} kilograms`}>
      <path d={d} fill="none" stroke={GYM} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x(points[points.length - 1])} cy={y(points[points.length - 1])} r="3.5" fill={GYM} />
    </svg>
  )
}

function useWeights(userId: string): WeightLog[] | null {
  const [logs, setLogs] = useState<WeightLog[] | null>(null)
  useEffect(() => {
    const since = new Date(Date.now() - 180 * 864e5).toISOString()
    const local = localWeightsSince(userId, since)
    let alive = true
    listWeightLogsSince(userId, since).then((r) => { if (alive) setLogs(mergeWeights(r, local)) }).catch(() => { if (alive) setLogs(local) })
    return () => { alive = false }
  }, [userId])
  return logs
}

function WeightCard({ logs, onLogWeight }: { logs: WeightLog[] | null; onLogWeight: () => void }) {
  const sorted = useMemo(() => [...(logs ?? [])].sort((a, b) => Date.parse(a.loggedAt) - Date.parse(b.loggedAt)), [logs])
  return (
    <section aria-label="Weight" className="glass-card card-tone card-tone-violet mx-4 mt-3 flex w-[calc(100%-2rem)] flex-col gap-2 p-4" data-testid="training-weight">
      <h2 className="text-base font-semibold text-text-primary">Your weight</h2>
      {logs === null ? <p className="text-sm text-text-tertiary">Loading...</p>
        : sorted.length === 0 ? <p className="text-sm text-text-secondary">No weight logged yet. Log it once and the trend builds here.</p>
        : (<>
          <p className="text-3xl font-bold tabular-nums text-text-primary">{sorted[sorted.length - 1].weightKg} <span className="text-base font-medium text-text-tertiary">kg now</span></p>
          <WeightSummaryTiles logs={sorted} />
          <WeightLine points={sorted} />
        </>)}
      <button type="button" onClick={onLogWeight} className="min-h-11 rounded-xl border px-3 py-2 text-caption font-semibold" style={{ borderColor: `${GYM}66`, color: 'var(--color-gym-text)', backgroundColor: `${GYM}14` }}>
        Log weight or measurements
      </button>
    </section>
  )
}

/** The Training tab: lifting trends, personal bests and weight in one place. */
export function TrainingTab({ userId, onLogWeight }: { userId: string; onLogWeight: () => void }) {
  const logs = useWeights(userId)
  const latest = logs && logs.length ? [...logs].sort((a, b) => Date.parse(a.loggedAt) - Date.parse(b.loggedAt))[logs.length - 1].weightKg : null
  return (
    <div className="flex min-w-0 flex-col pb-4 lg:grid lg:grid-cols-2 lg:items-start">
      <div className="contents lg:flex lg:min-w-0 lg:flex-col">
        <BodyCard latestWeightKg={latest} />
        <PersonalBests userId={userId} />
        <WeightCard logs={logs} onLogWeight={onLogWeight} />
      </div>
      <TrainingDashboard userId={userId} />
    </div>
  )
}
