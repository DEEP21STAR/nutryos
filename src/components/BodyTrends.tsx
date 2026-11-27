import { useCallback, useMemo, useState } from 'react'
import { Ruler, Trash2 } from 'lucide-react'
import { hapticTap } from '@/lib/haptics'
import {
  SITES, addMeasurement, loadMeasurements, removeMeasurement, saveMeasurements, seriesFor, siteSummary, sparkPoints,
  validCm, validDate, weightSummary, type Measurement, type Site, type WeightPoint,
} from '@/lib/bodyTrends'

const BODY_COLOR = '#34d399'

const signed = (n: number, unit: string) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1)} ${unit}`
const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Plain numbers over the weight log: this week's average, the change from last week, the change over about a month. */
export function WeightSummaryTiles({ logs }: { logs: WeightPoint[] }) {
  const s = useMemo(() => weightSummary(logs), [logs])
  if (!s) return null
  const tile = (label: string, value: string, note?: string) => (
    <div className="rounded-xl border border-white/10 bg-bg-secondary p-2 text-center">
      <p className="text-body font-semibold">{value}</p>
      <p className="text-caption text-text-tertiary">{label}</p>
      {note && <p className="text-caption text-text-tertiary">{note}</p>}
    </div>
  )
  return (
    <div className="mb-2 grid grid-cols-3 gap-2" aria-label="Weight summary">
      {tile('This week avg', s.weekAvgKg === null ? 'No logs' : `${s.weekAvgKg.toFixed(1)} kg`)}
      {tile('vs last week', s.weekChangeKg === null ? '–' : signed(s.weekChangeKg, 'kg'), s.weekChangeKg === null ? 'needs 2 weeks of logs' : 'average to average')}
      {tile('Over ~30 days', s.monthChangeKg === null ? '–' : signed(s.monthChangeKg, 'kg'), s.monthChangeKg === null ? 'needs a log 25+ days back' : undefined)}
    </div>
  )
}

/**
 * Tape measurements: waist, chest, hips, upper arm, thigh, with the change since the previous
 * entry and a small line. Stored only on this device (lib/bodyTrends.ts) and included in the backup.
 */
export function BodyMeasurements({ userId }: { userId: string | null }) {
  if (!userId) return null
  return <BodyMeasurementsInner key={userId} userId={userId} />
}

function BodyMeasurementsInner({ userId }: { userId: string }) {
  const [list, setList] = useState<Measurement[]>(() => loadMeasurements(userId))
  const [site, setSite] = useState<Site>('Waist')
  const [cm, setCm] = useState('')
  const [date, setDate] = useState(today())
  const [saveFailed, setSaveFailed] = useState(false)
  const [showAll, setShowAll] = useState(false)

  const commit = useCallback(
    (next: Measurement[]) => {
      setList(next)
      setSaveFailed(!saveMeasurements(userId, next))
    },
    [userId],
  )

  const cmNum = parseFloat(cm)
  const canAdd = validCm(cmNum) && validDate(date)
  const recent = useMemo(() => [...list].sort((a, b) => b.date.localeCompare(a.date)).slice(0, showAll ? 50 : 5), [list, showAll])

  return (
    <div className="glass-card mt-3 p-3">
      <div className="mb-2 flex items-center gap-2">
        <Ruler size={15} style={{ color: BODY_COLOR }} />
        <p className="text-caption uppercase tracking-wide text-text-tertiary">Body measurements</p>
      </div>
      {saveFailed && (
        <p role="alert" className="mb-2 rounded-lg border border-red-400/40 bg-red-400/10 p-2 text-caption text-red-300">
          Not saved: browser storage is full or blocked.
        </p>
      )}

      <div className="flex flex-col gap-1">
        {SITES.map((st) => {
          const sum = siteSummary(list, st)
          const pts = sparkPoints(seriesFor(list, st).map((m) => m.cm), 60, 20)
          return (
            <div key={st} className="flex items-center justify-between text-caption">
              <span className="w-24 text-text-secondary">{st}</span>
              <span className="w-16 text-right font-semibold">{sum.latestCm === null ? '–' : `${sum.latestCm.toFixed(1)} cm`}</span>
              <span className="w-20 text-right text-text-tertiary" title={sum.since ? `since ${sum.since}` : undefined}>
                {sum.changeCm === null ? '' : signed(sum.changeCm, 'cm')}
              </span>
              <svg width="60" height="20" viewBox="0 0 60 20" aria-hidden="true">
                {pts && <polyline points={pts} fill="none" stroke={BODY_COLOR} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />}
              </svg>
            </div>
          )
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-end gap-2">
        <div>
          <label htmlFor="bm-site" className="mb-1 block text-caption text-text-tertiary">Where</label>
          <select id="bm-site" value={site} onChange={(e) => setSite(e.target.value as Site)} className="min-h-11 rounded-lg border border-white/10 bg-bg-secondary px-2 py-2 text-body">
            {SITES.map((st) => <option key={st}>{st}</option>)}
          </select>
        </div>
        <div className="w-24">
          <label htmlFor="bm-cm" className="mb-1 block text-caption text-text-tertiary">Size (cm)</label>
          <input id="bm-cm" type="number" inputMode="decimal" min={10} max={300} step="0.1" value={cm} onChange={(e) => setCm(e.target.value)}
            className="min-h-11 w-full rounded-lg border border-white/10 bg-bg-secondary px-2 py-2 text-body" />
        </div>
        <div>
          <label htmlFor="bm-date" className="mb-1 block text-caption text-text-tertiary">Date</label>
          <input id="bm-date" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)}
            className="min-h-11 rounded-lg border border-white/10 bg-bg-secondary px-2 py-2 text-body" />
        </div>
        <button
          disabled={!canAdd}
          onClick={() => { hapticTap(); commit(addMeasurement(list, site, cmNum, date)); setCm('') }}
          className="min-h-11 rounded-lg px-4 py-2 text-body font-semibold disabled:opacity-40"
          style={{ backgroundColor: `${BODY_COLOR}33`, color: BODY_COLOR }}
        >
          Add
        </button>
      </div>
      {!canAdd && cm !== '' && <p className="mt-1 text-caption text-text-tertiary">Between 10 and 300 cm, and not a future date.</p>}

      {recent.length > 0 && (
        <div className="mt-3 border-t border-white/10 pt-2">
          {recent.map((m) => (
            <div key={m.id} className="flex items-center justify-between text-caption text-text-secondary">
              <span>{m.date} · {m.site} · {m.cm.toFixed(1)} cm</span>
              <button aria-label={`Delete ${m.site} ${m.date}`} onClick={() => commit(removeMeasurement(list, m.id))} className="p-1 text-text-tertiary"><Trash2 size={13} /></button>
            </div>
          ))}
          {list.length > 5 && (
            <button onClick={() => setShowAll((v) => !v)} className="mt-1 text-caption text-text-tertiary underline">{showAll ? 'Show fewer' : 'Show more'}</button>
          )}
        </div>
      )}
      <p className="mt-2 text-caption text-text-tertiary">Kept on this device only. Included in Export my data.</p>
    </div>
  )
}
