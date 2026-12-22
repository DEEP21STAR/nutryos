import { useEffect, useMemo, useState } from 'react'
import { Dumbbell } from 'lucide-react'
import { activityGrid, liftSeries, patternSets, prBoard, trainingTotals, weekStreak, weeklyVolume } from '@/lib/gymStats'
import { GYM_CHANGE_EVENT, loadSessions } from '@/lib/strength'
import type { LiftPattern } from '@/lib/liftPattern'

/** Training trends for the Progress tab. Everything is derived from this person's own sessions; nothing leaves the device from here. */

const GYM = '#34d399'
const PATTERNS: { key: LiftPattern; label: string }[] = [
  { key: 'squat', label: 'Legs' }, { key: 'deadlift', label: 'Hinge' }, { key: 'bench', label: 'Chest' },
  { key: 'press', label: 'Shoulders' }, { key: 'row', label: 'Pull' }, { key: 'curl', label: 'Arms' },
]
const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

const kgShort = (kg: number) => (kg >= 10000 ? `${(kg / 1000).toFixed(1)}t` : kg >= 1000 ? `${(kg / 1000).toFixed(1)}t` : `${kg}`)

function VolumeBars({ values }: { values: number[] }) {
  const W = 320, H = 120, padT = 18, padB = 18, n = values.length
  const max = Math.max(...values, 1)
  const bw = (W - 8) / n
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Weekly volume for the last ${n} weeks, this week ${values[n - 1]} kilograms`}>
      <defs>
        <linearGradient id="td-vol" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={GYM} /><stop offset="1" stopColor="#8b5cf6" />
        </linearGradient>
      </defs>
      <line x1="0" x2={W} y1={H - padB} y2={H - padB} stroke="color-mix(in oklab, var(--color-text-primary) 12%, transparent)" />
      {values.map((v, i) => {
        const h = v === 0 ? 2 : Math.max(4, ((H - padT - padB) * v) / max)
        const x = 4 + i * bw + bw * 0.14, w = bw * 0.72, y = H - padB - h
        const now = i === n - 1
        return (
          <g key={i}>
            <rect x={x} y={y} width={w} height={h} rx={4} fill={v === 0 ? 'color-mix(in oklab, var(--color-text-primary) 10%, transparent)' : 'url(#td-vol)'} opacity={now ? 1 : 0.62} />
            {v > 0 && <text x={x + w / 2} y={y - 4} textAnchor="middle" fontSize="9" fill="var(--color-text-secondary)">{kgShort(v)}</text>}
            <text x={x + w / 2} y={H - 5} textAnchor="middle" fontSize="9" fill="var(--color-text-tertiary)">{now ? 'now' : `-${n - 1 - i}w`}</text>
          </g>
        )
      })}
    </svg>
  )
}

function ConsistencyGrid({ grid }: { grid: (number | null)[][] }) {
  const cell = 15, gap = 4, labelW = 14
  const W = labelW + grid.length * (cell + gap), H = 7 * (cell + gap)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Training days over the last 12 weeks">
      {WEEKDAYS.map((d, r) => <text key={r} x={0} y={r * (cell + gap) + cell - 3} fontSize="9" fill="var(--color-text-tertiary)">{d}</text>)}
      {grid.map((week, c) => week.map((n, r) => {
        const x = labelW + c * (cell + gap), y = r * (cell + gap)
        if (n === null) return <rect key={`${c}-${r}`} x={x} y={y} width={cell} height={cell} rx={4} fill="none" stroke="color-mix(in oklab, var(--color-text-primary) 8%, transparent)" strokeDasharray="2 3" />
        const fill = n === 0 ? 'color-mix(in oklab, var(--color-text-primary) 9%, transparent)' : `color-mix(in oklab, ${GYM} ${n === 1 ? 70 : 100}%, transparent)`
        return <rect key={`${c}-${r}`} x={x} y={y} width={cell} height={cell} rx={4} fill={fill} />
      }))}
    </svg>
  )
}

function Spark({ points }: { points: number[] }) {
  if (points.length < 2) return <span className="text-xs text-text-tertiary">needs 2 sessions</span>
  const W = 92, H = 28, lo = Math.min(...points), hi = Math.max(...points), span = hi - lo || 1
  const d = points.map((v, i) => `${i === 0 ? 'M' : 'L'}${(i / (points.length - 1)) * (W - 4) + 2},${H - 3 - ((v - lo) / span) * (H - 8)}`).join(' ')
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <path d={d} fill="none" stroke={GYM} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function TrainingDashboard({ userId }: { userId: string }) {
  const [sessions, setSessions] = useState(() => loadSessions(userId))
  useEffect(() => {
    const on = () => setSessions(loadSessions(userId))
    window.addEventListener(GYM_CHANGE_EVENT, on)
    return () => window.removeEventListener(GYM_CHANGE_EVENT, on)
  }, [userId])

  const d = useMemo(() => {
    const now = new Date()
    const board = prBoard(sessions, 3)
    return {
      totals: trainingTotals(sessions, 4, now),
      vol: weeklyVolume(sessions, 8, now),
      grid: activityGrid(sessions, 12, now),
      pat: patternSets(sessions, 28, now),
      streak: weekStreak(sessions, now),
      lifts: board.map((b) => ({ ...b, series: liftSeries(sessions, b.name, 10).map((p) => p.best1RM) })),
    }
  }, [sessions])

  const done = sessions.filter((s) => s.endedAt).length
  const patMax = Math.max(...PATTERNS.map((p) => d.pat[p.key]), 1)
  const patTotal = PATTERNS.reduce((n, p) => n + d.pat[p.key], 0)
  const weak = patTotal >= 12 ? PATTERNS.filter((p) => d.pat[p.key] === 0).map((p) => p.label.toLowerCase()) : []

  return (
    <section aria-label="Training trends" className="glass-card card-tone card-tone-violet mx-4 mt-3 flex w-[calc(100%-2rem)] flex-col gap-4 p-4" data-testid="training-dashboard">
      <header className="flex items-center gap-2">
        <Dumbbell size={18} style={{ color: 'var(--color-gym-text)' }} aria-hidden="true" />
        <div>
          <div className="text-caption uppercase tracking-wider text-text-tertiary">Training</div>
          <h2 className="text-base font-semibold text-text-primary">Your lifting trends</h2>
        </div>
        {d.streak > 0 && <span className="ml-auto rounded-full px-2.5 py-1 text-xs font-semibold" style={{ background: 'color-mix(in oklab, #34d399 18%, transparent)', color: 'var(--color-text-primary)' }} data-testid="td-streak">{d.streak} week streak</span>}
      </header>

      {done === 0 ? (
        <p className="text-sm text-text-secondary" data-testid="td-empty">Finish a session in My gym on the Today tab and your trends build here: weekly volume, training days, balance and your strongest lifts.</p>
      ) : (
        <>
          <div className="grid grid-cols-4 gap-2" data-testid="td-totals">
            {[
              ['Sessions', String(d.totals.sessions)],
              ['Sets', String(d.totals.sets)],
              ['Volume', `${kgShort(d.totals.volumeKg)}${d.totals.volumeKg >= 1000 ? '' : ' kg'}`],
              ['Time', `${Math.round(d.totals.minutes / 6) / 10} h`],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl px-2 py-2 text-center" style={{ background: 'color-mix(in oklab, var(--color-text-primary) 6%, transparent)' }}>
                <div className="text-base font-bold tabular-nums text-text-primary">{v}</div>
                <div className="text-[11px] text-text-tertiary">{k}</div>
              </div>
            ))}
          </div>
          <p className="-mt-2 text-[11px] text-text-tertiary">Last 4 weeks.</p>

          <div>
            <div className="mb-1 text-sm font-semibold text-text-primary">Weekly volume</div>
            <VolumeBars values={d.vol} />
          </div>

          <div>
            <div className="mb-1 text-sm font-semibold text-text-primary">Training days, 12 weeks</div>
            <ConsistencyGrid grid={d.grid} />
          </div>

          <div data-testid="td-balance">
            <div className="mb-1 text-sm font-semibold text-text-primary">Balance, last 4 weeks</div>
            <div className="flex flex-col gap-1.5">
              {PATTERNS.map((p) => (
                <div key={p.key} className="flex items-center gap-2 text-xs">
                  <span className="w-16 shrink-0 text-text-secondary">{p.label}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full" style={{ background: 'color-mix(in oklab, var(--color-text-primary) 8%, transparent)' }}>
                    <div className="h-full rounded-full" style={{ width: `${(d.pat[p.key] / patMax) * 100}%`, background: `linear-gradient(90deg, ${GYM}, #8b5cf6)` }} />
                  </div>
                  <span className="w-8 shrink-0 text-right tabular-nums text-text-tertiary">{d.pat[p.key]}</span>
                </div>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] text-text-tertiary">
              Sets per movement, grouped from exercise names, so it is a guide only.
              {weak.length > 0 && ` Nothing logged for ${weak.join(', ')} lately.`}
            </p>
          </div>

          {d.lifts.length > 0 && (
            <div data-testid="td-lifts">
              <div className="mb-1 text-sm font-semibold text-text-primary">Strongest lifts</div>
              <ul className="flex flex-col gap-2">
                {d.lifts.map((l) => {
                  const first = l.series[0], last = l.series[l.series.length - 1]
                  const delta = l.series.length > 1 ? last - first : null
                  return (
                    <li key={l.name} className="flex items-center gap-3 text-sm">
                      <span className="min-w-0 flex-1 truncate text-text-primary">{l.name.charAt(0).toUpperCase() + l.name.slice(1)}</span>
                      <Spark points={l.series} />
                      <span className="w-24 shrink-0 text-right">
                        <b className="tabular-nums text-text-primary">{l.best1RM} kg</b>
                        {delta !== null && <span className="block text-[11px] tabular-nums text-text-tertiary">{delta >= 0 ? '+' : ''}{delta} since first</span>}
                      </span>
                    </li>
                  )
                })}
              </ul>
              <p className="mt-1 text-[11px] text-text-tertiary">Estimated one-rep max (Epley formula). An estimate, not a tested max.</p>
            </div>
          )}
        </>
      )}
    </section>
  )
}
