import { ink } from '@/lib/ink'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Dumbbell, Pencil, Trash2 } from 'lucide-react'
import { loadWeekPlan, progressionHint, todaysRoutine } from '@/lib/gymStats'
import { GymHub } from '@/components/GymHub'
import { SetVoiceButton } from '@/components/SetVoiceButton'
import { loadExerciseLibrary, searchExerciseLibrary, type LibraryExercise } from '@/lib/exerciseLibrary'
import { ExercisePhotoButton } from '@/components/ExercisePhotoButton'
import { countPatternFor } from '@/lib/repCounter'
import { RestBreath } from '@/components/RestBreath'
import { loadEffects, useEffects } from '@/lib/effects'
import { play } from '@/lib/sounds'
import { FigureSexPick, LiftFigure } from '@/components/LiftFigure'
import { howToUrl } from '@/lib/gymStats'
const MimiNotes = lazy(() => import('@/components/MimiNotes')) // large exercise data: loads only when a lift is shown
const RepCamera = lazy(() => import('@/components/RepCamera').then((m) => ({ default: m.RepCamera }))) // pose library + model load only when the camera is opened
import { parseSetPhrase } from '@/lib/setPhrase'
import { prefersReducedMotion } from '@/lib/utils'
import { hapticCelebrate, hapticSuccess, hapticTap } from '@/lib/haptics'
import { fireConfetti } from '@/lib/confetti'
import { WORKOUT_TYPES, estimateCaloriesBurned } from '@/lib/workouts'
import { insertWorkout, WorkoutTableMissingError } from '@/lib/workoutsRepo'
import { listWeightLogsSince } from '@/lib/weightRepo'
import { loadLocalWeights, mergeWeights, validWeightKg } from '@/lib/weightLocal'
import {
  addSet, canonicalName, detectPRs, finishSession, lastTimeSets, loadSessions, newSession, normName, removeSet, touchSession, updateSet,
  saveSessions, sessionMinutes, sessionSetCount, sessionVolume, suggestExercises, validSet, upNext,
  loadRoutines, saveRoutines, routineFromSession, upsertRoutine, GYM_CHANGE_EVENT, START_WORKOUT_EVENT,
  type Routine, type StrengthSession,
} from '@/lib/strength'

const STRENGTH_COLOR = '#a78bfa'
const REST_PRESETS = [60, 90, 120, 180]

function kg(n: number): string {
  return String(Math.round(n * 100) / 100) // 21.25 kg plates are real: one decimal would log 21.3
}

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
}

function fmtClock(sec: number): string {
  const m = Math.floor(sec / 60)
  return `${m}:${String(sec % 60).padStart(2, '0')}`
}

/**
 * Strength log: sets x reps x weight, "last time" numbers while you train, personal records, a
 * rest timer. Local-first (see lib/strength.ts): nothing is sent anywhere and no database change
 * is needed. The in-progress session is saved after every change, so closing the app never loses it.
 */
export function StrengthLog({ userId }: { userId: string | null }) {
  if (!userId) return null
  // keyed by user so another account on the same device never inherits this one's sessions
  return <StrengthLogInner key={userId} userId={userId} />
}

function StrengthLogInner({ userId }: { userId: string }) {
  const [sessions, setSessions] = useState<StrengthSession[]>(() => loadSessions(userId))
  const [routines, setRoutines] = useState<Routine[]>(() => loadRoutines(userId))
  const [open, setOpen] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  // A cloud merge (or a plan/routine change elsewhere) writes to storage: re-read it so the next save here cannot overwrite it with a stale list.
  useEffect(() => {
    const reload = () => { setSessions(loadSessions(userId)); setRoutines(loadRoutines(userId)) }
    window.addEventListener(GYM_CHANGE_EVENT, reload)
    return () => window.removeEventListener(GYM_CHANGE_EVENT, reload)
  }, [userId])

  const commit = useCallback(
    (next: StrengthSession[]) => {
      setSessions(next)
      setSaveFailed(!saveSessions(userId, next))
    },
    [userId],
  )

  // "Start" on the Today card: resume the open session, else start today's planned routine, else a blank session.
  useEffect(() => {
    const go = () => {
      const cur = loadSessions(userId)
      if (!cur.some((x) => !x.endedAt)) {
        const routine = todaysRoutine(loadWeekPlan(), loadRoutines(userId), new Date())
        commit([...cur, newSession(new Date(), routine?.exercises)])
      }
      setOpen(true)
    }
    window.addEventListener(START_WORKOUT_EVENT, go)
    return () => window.removeEventListener(START_WORKOUT_EVENT, go)
  }, [userId, commit])

  const commitRoutines = (next: Routine[]) => {
    setRoutines(next)
    setSaveFailed(!saveRoutines(userId, next))
  }
  const active = sessions.find((s) => !s.endedAt) ?? null
  const finished = sessions.filter((s) => s.endedAt).sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))
  const last = finished[0]

  return (
    <>
      <div className="glass-card card-tone card-tone-violet mx-4 mt-3 flex w-[calc(100%-2rem)] flex-col gap-2 p-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Dumbbell size={18} style={{ color: ink(STRENGTH_COLOR), filter: `drop-shadow(0 0 5px ${STRENGTH_COLOR})` }} />
            <span className="text-body font-semibold">Strength</span>
          </div>
          <span className="text-caption text-text-tertiary">
            {last ? `${fmtDate(last.startedAt)} · ${sessionSetCount(last)} ${sessionSetCount(last) === 1 ? 'set' : 'sets'} · ${Math.round(sessionVolume(last)).toLocaleString()} kg` : 'No sessions yet'}
          </span>
        </div>
        {!active && routines.length > 0 && (
          <div className="flex flex-wrap gap-1.5" aria-label="Routines">
            {routines.map((r) => (
              <span key={r.id} className="flex items-center rounded-full border border-white/10 bg-bg-secondary">
                <button
                  onClick={() => {
                    hapticTap()
                    commit([...sessions, newSession(new Date(), r.exercises)])
                    setOpen(true)
                  }}
                  className="px-2.5 py-1 text-caption text-text-secondary"
                >
                  Start: {r.name}
                </button>
                <button aria-label={`Delete routine ${r.name}`} onClick={() => commitRoutines(routines.filter((x) => x.id !== r.id))} className="pr-2 text-caption text-text-tertiary">×</button>
              </span>
            ))}
          </div>
        )}
        <button
          onClick={() => {
            hapticTap()
            if (!active) commit([...sessions, newSession()])
            setOpen(true)
          }}
          className="min-h-11 rounded-xl border py-2.5 text-caption font-semibold transition active:scale-95"
          style={{ borderColor: `${STRENGTH_COLOR}66`, backgroundColor: `${STRENGTH_COLOR}1a`, color: ink(STRENGTH_COLOR) }}
        >
          {active ? 'Resume session' : '+ Start a strength session'}
        </button>
      </div>

      {!active && <GymHub sessions={sessions} routines={routines} onRoutines={commitRoutines} onStart={(s) => { commit([...sessions, s]); setOpen(true) }} />}

      {open && (
        <SessionSheet
          sessions={sessions}
          userId={userId}
          saveFailed={saveFailed}
          onChange={commit}
          onSaveRoutine={(r) => commitRoutines(upsertRoutine(routines, r))}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}

function SessionSheet({
  userId, sessions, saveFailed, onChange, onSaveRoutine, onClose,
}: {
  userId: string
  sessions: StrengthSession[]
  saveFailed: boolean
  onChange: (next: StrengthSession[]) => void
  onSaveRoutine: (r: Routine) => void
  onClose: () => void
}) {
  const [routineName, setRoutineName] = useState('')
  const [routineSaved, setRoutineSaved] = useState(false)
  const session = sessions.find((s) => !s.endedAt)
  const [exercise, setExercise] = useState('')
  const [weight, setWeight] = useState('')
  const [reps, setReps] = useState('')
  const [restLen, setRestLen] = useState(90)
  const [autoRest, setAutoRest] = useState(true)
  const [restLeft, setRestLeft] = useState(0)
  const magic = useEffects() === 'magic'
  const [, setTick] = useState(0)
  const [summary, setSummary] = useState<StrengthSession | null>(null)
  const restTimer = useRef<number | null>(null)

  // elapsed-time label refreshes every 30 s
  useEffect(() => {
    const t = window.setInterval(() => setTick((n) => n + 1), 30000)
    return () => window.clearInterval(t)
  }, [])

  const stopRest = useCallback(() => {
    if (restTimer.current !== null) window.clearInterval(restTimer.current)
    restTimer.current = null
    setRestLeft(0)
  }, [])

  const startRest = useCallback((seconds: number) => {
    if (restTimer.current !== null) window.clearInterval(restTimer.current)
    setRestLeft(seconds)
    restTimer.current = window.setInterval(() => {
      setRestLeft((left) => {
        if (left <= 1) {
          if (restTimer.current !== null) window.clearInterval(restTimer.current)
          restTimer.current = null
          hapticSuccess()
          if (loadEffects() === 'magic') play('rest')
          return 0
        }
        return left - 1
      })
    }, 1000)
  }, [])

  useEffect(() => () => { if (restTimer.current !== null) window.clearInterval(restTimer.current) }, [])

  const current = session?.exercises.find((e) => e.name.toLowerCase() === normName(exercise).toLowerCase())
  const hint = useMemo(() => progressionHint(exercise.trim() ? lastTimeSets(sessions, exercise, session?.id) : null), [sessions, exercise, session?.id])
  const lastTime = useMemo(
    () => (exercise.trim() ? lastTimeSets(sessions, exercise, session?.id) : null),
    [sessions, exercise, session?.id],
  )
  // The big open exercise library loads the first time the exercise box is used; until then (or if it fails) the short list still works.
  const [library, setLibrary] = useState<LibraryExercise[] | null>(null)
  useEffect(() => { void loadExerciseLibrary().then(setLibrary).catch(() => setLibrary(null)) }, [])
  const suggestions = useMemo(() => {
    const own = suggestExercises(exercise, sessions, 8)
    const more = searchExerciseLibrary(library, exercise, 14).filter((n) => !own.some((o) => o.toLowerCase() === n.toLowerCase()))
    return [...own, ...more].slice(0, 14)
  }, [exercise, sessions, library])

  const pickExercise = (name: string) => {
    setExercise(name)
    const prior = session?.exercises.find((e) => e.name.toLowerCase() === name.toLowerCase())?.sets.at(-1) ?? lastTimeSets(sessions, name, session?.id)?.at(-1)
    setWeight(prior ? kg(prior.weightKg) : '')
    setReps(prior ? String(prior.reps) : '')
  }

  const w = parseFloat(weight)
  const r = parseInt(reps, 10)
  const canAdd = !!session && normName(exercise) !== '' && validSet(w, r)

  const announced = useRef(new Set<string>())
  const [pr, setPr] = useState<string | null>(null)
  const prTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(prTimer.current), [])
  /** A short celebration the moment a set beats an earlier record (never for the first time you log a lift). */
  const celebrate = (next: StrengthSession, all: StrengthSession[]) => {
    const fresh = detectPRs(next, all).filter((p) => !announced.current.has(`${p.exercise}|${p.kind}|${p.value}`))
    if (fresh.length === 0) return
    for (const p of fresh) announced.current.add(`${p.exercise}|${p.kind}|${p.value}`)
    const lead = fresh.find((p) => p.kind === 'estimated 1RM') ?? fresh[0]
    setPr(`New personal best: ${lead.exercise}, ${lead.kind === 'estimated 1RM' ? 'estimated 1 rep max' : 'heaviest set'} ${kg(lead.value)} kg`)
    hapticCelebrate(); fireConfetti()
    clearTimeout(prTimer.current); prTimer.current = setTimeout(() => setPr(null), 4500)
  }
  const update = (changed: StrengthSession) => {
    const next = touchSession(changed)
    const all = sessions.map((s) => (s.id === next.id ? next : s))
    onChange(all)
    celebrate(next, all)
  }

  const add = () => {
    if (!session || !canAdd) return
    hapticTap()
    const name = canonicalName(exercise, sessions)
    setExercise(name)
    update(addSet(session, name, w, r))
    if (autoRest) startRest(restLen)
  }

  const [camOpen, setCamOpen] = useState(false)
  const camPattern = exercise.trim() ? countPatternFor(exercise) : null
  const [heard, setHeard] = useState<{ text: string; undo: StrengthSession } | { text: string; undo: null } | null>(null)
  /** A spoken set: apply it, say what was understood, and keep the previous session so it can be undone. */
  const onSpoken = (said: string) => {
    if (!session) return
    const known = suggestExercises('', sessions, 400)
    const p = parseSetPhrase(said, known)
    const name = canonicalName(p?.exercise ?? exercise, sessions)
    if (!p || !name || p.weightKg === undefined || p.reps === undefined || !validSet(p.weightKg, p.reps)) {
      setHeard({ text: `Heard "${said}", but I need an exercise, a weight and the reps. Try "bench press, sixty kilos, eight reps".`, undo: null })
      return
    }
    hapticTap()
    let next = session
    for (let i = 0; i < p.sets; i++) next = addSet(next, name, p.weightKg, p.reps)
    setExercise(name); setWeight(kg(p.weightKg)); setReps(String(p.reps))
    update(next)
    setHeard({ text: `Added ${name}: ${kg(p.weightKg)} kg × ${p.reps}${p.sets > 1 ? `, ${p.sets} sets` : ''}.`, undo: session })
    if (autoRest) startRest(restLen)
  }
  const undoSpoken = () => { if (heard?.undo) { update(heard.undo); setHeard(null) } }

  const finish = () => {
    if (!session) return
    if (sessionSetCount(session) === 0) {
      onChange(sessions.filter((s) => s.id !== session.id))
      onClose()
      return
    }
    stopRest()
    const done = touchSession(finishSession(session))
    onChange(sessions.map((s) => (s.id === done.id ? done : s)))
    setSummary(done)
  }

  const discard = () => {
    if (!session) return
    stopRest()
    onChange(sessions.filter((s) => s.id !== session.id))
    onClose()
  }

  if (summary) {
    const prs = detectPRs(summary, sessions.map((s) => (s.id === summary.id ? summary : s)))
    return (
      <div className="fixed inset-0 z-50 flex flex-col bg-bg-primary" role="dialog" aria-label="Session summary">
        <div className="glass flex items-center justify-center px-4 pt-[calc(env(safe-area-inset-top,0px)+12px)] pb-3">
          <h2 className="text-caption uppercase tracking-wide text-text-secondary">Session saved</h2>
        </div>
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-5">
          <div className="grid grid-cols-3 gap-2 text-center">
            <Stat label="Minutes" value={String(sessionMinutes(summary))} />
            <Stat label="Sets" value={String(sessionSetCount(summary))} />
            <Stat label="Volume kg" value={Math.round(sessionVolume(summary)).toLocaleString()} />
          </div>
          {prs.length > 0 ? (
            <div className="rounded-xl border p-3" style={{ borderColor: `${STRENGTH_COLOR}66` }}>
              <p className="mb-1 text-caption font-semibold" style={{ color: ink(STRENGTH_COLOR) }}>New personal records</p>
              {prs.map((p, i) => (
                <p key={i} className="text-caption text-text-secondary">{p.exercise}: {p.kind} {kg(p.value)} kg</p>
              ))}
              <p className="mt-1 text-caption text-text-tertiary">Estimated 1RM uses the Epley formula, so it is an estimate.</p>
            </div>
          ) : (
            <p className="text-caption text-text-tertiary">No new records this time. Records need an earlier session of the same exercise to beat.</p>
          )}
          <CountAsWorkout userId={userId} minutes={sessionMinutes(summary)} />
          <div className="rounded-xl border border-white/10 p-3">
            <label htmlFor="sl-rn" className="mb-1 block text-caption text-text-tertiary">Save this session's exercises as a routine</label>
            <div className="flex gap-2">
              <input id="sl-rn" value={routineName} maxLength={40} onChange={(e) => { setRoutineName(e.target.value); setRoutineSaved(false) }} placeholder="e.g. Push day"
                className="flex-1 rounded-lg border border-white/10 bg-bg-primary px-3 py-2 text-body" />
              <button
                disabled={!routineFromSession(summary, routineName)}
                onClick={() => { const r = routineFromSession(summary, routineName); if (r) { onSaveRoutine(r); setRoutineSaved(true) } }}
                className="rounded-lg px-3 py-2 text-body font-semibold disabled:opacity-40" style={{ backgroundColor: `${STRENGTH_COLOR}33`, color: ink(STRENGTH_COLOR) }}>
                Save
              </button>
            </div>
            {routineSaved && <p role="status" className="mt-1 text-caption text-text-tertiary">Routine saved. Start it from the Strength card next time.</p>}
          </div>
          <button onClick={onClose} className="rounded-xl border py-3 text-body font-semibold" style={{ borderColor: `${STRENGTH_COLOR}66`, color: ink(STRENGTH_COLOR) }}>
            Done
          </button>
        </div>
      </div>
    )
  }

  if (!session) return null

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-bg-primary" role="dialog" aria-label="Strength session">
      {camOpen && camPattern && (
        <Suspense fallback={null}>
          <RepCamera
            pattern={camPattern}
            exercise={exercise}
            onClose={() => setCamOpen(false)}
            onUse={(n) => {
              setReps(String(n)); setCamOpen(false)
              setHeard({ text: `Camera counted ${n} ${n === 1 ? 'rep' : 'reps'}. Add the weight and tap Add set.`, undo: null })
            }}
          />
        </Suspense>
      )}
      <div className="glass flex items-center justify-between px-4 pt-[calc(env(safe-area-inset-top,0px)+12px)] pb-3">
        <button onClick={onClose} className="text-caption text-text-tertiary">Close</button>
        <h2 className="text-caption uppercase tracking-wide text-text-secondary">Strength · {sessionMinutes(session)} min</h2>
        <button onClick={finish} className="text-caption font-semibold" style={{ color: ink(STRENGTH_COLOR) }}>Finish</button>
      </div>

      <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4">
        {saveFailed && (
          <p role="alert" className="rounded-lg border border-red-400/40 bg-red-400/10 p-2 text-caption text-red-300">
            This session could not be saved: browser storage is full or blocked. Finishing may lose it.
          </p>
        )}

        <div>
          {pr && (
            <div role="status" data-testid="pr-banner" className="mb-3 flex items-center gap-2 rounded-2xl px-4 py-3 text-body font-semibold" style={{ background: 'linear-gradient(135deg, color-mix(in oklab, #ffb800 28%, transparent), color-mix(in oklab, #34d399 22%, transparent))', border: '1px solid color-mix(in oklab, #ffb800 55%, transparent)', boxShadow: '0 0 24px color-mix(in oklab, #ffb800 30%, transparent)' }}>
              <span aria-hidden="true">🏆</span><span>{pr}</span>
            </div>
          )}
          <div className="mb-3">
            <SetVoiceButton onText={onSpoken} accent={STRENGTH_COLOR} />
            <div className="mt-2"><ExercisePhotoButton accent={STRENGTH_COLOR} onPick={(n) => pickExercise(canonicalName(n, sessions))} /></div>
            {camPattern && (
              <button type="button" onClick={() => setCamOpen(true)} data-testid="open-rep-camera"
                className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border px-4 py-2.5 text-body font-semibold"
                style={{ borderColor: `${STRENGTH_COLOR}66`, color: ink(STRENGTH_COLOR), background: `${STRENGTH_COLOR}12` }}>
                Count reps with the camera
              </button>
            )}
            {heard && (
              <p className="mt-2 rounded-xl px-3 py-2 text-sm" style={{ background: 'color-mix(in oklab, var(--color-text-primary) 7%, transparent)' }} role="status" data-testid="set-voice-result">
                {heard.text}{' '}
                {heard.undo && <button type="button" onClick={undoSpoken} className="font-semibold underline" data-testid="set-voice-undo">Undo</button>}
              </p>
            )}
          </div>
          <label htmlFor="sl-ex" className="mb-1 block text-caption text-text-tertiary">Exercise</label>
          <input
            id="sl-ex"
            value={exercise}
            onChange={(e) => setExercise(e.target.value)}
            placeholder="e.g. Bench press"
            autoComplete="off"
            className="w-full rounded-xl border border-white/10 bg-bg-secondary px-3 py-2.5 text-body"
          />
          {upNext(session).length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5" aria-label="Up next">
              <span className="text-caption text-text-tertiary">Up next:</span>
              {upNext(session).map((n) => (
                <button key={n} onClick={() => pickExercise(n)} className="rounded-full border px-2.5 py-1 text-caption" style={{ borderColor: `${STRENGTH_COLOR}66`, color: ink(STRENGTH_COLOR) }}>
                  {n}
                </button>
              ))}
            </div>
          )}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {suggestions.map((n) => (
              <button key={n} onClick={() => pickExercise(n)} className="rounded-full border border-white/10 bg-bg-secondary px-2.5 py-1 text-caption text-text-secondary">
                {n}
              </button>
            ))}
          </div>
        </div>

        {normName(exercise) !== '' && (
          <div className="flex flex-col gap-2 rounded-xl p-3" style={{ background: 'color-mix(in oklab, var(--color-text-primary) 5%, transparent)' }} data-testid="session-figure">
            <LiftFigure name={exercise} calm={prefersReducedMotion()} sets={current?.sets.length ?? 0} />
            <div className="flex items-center justify-between gap-2">
              <FigureSexPick />
              <a href={howToUrl(exercise)} target="_blank" rel="noopener noreferrer" aria-label={`How to do ${exercise} (opens in a new tab)`} className="text-caption underline text-text-secondary">How to do it</a>
            </div>
            <Suspense fallback={null}><MimiNotes name={exercise} /></Suspense>
          </div>
        )}

        {normName(exercise) !== '' && (
          <div className="rounded-xl border border-white/10 bg-bg-secondary p-3">
            <p className="mb-2 text-caption text-text-tertiary">
              {lastTime ? `Last time: ${lastTime.map((s) => `${kg(s.weightKg)}×${s.reps}`).join(', ')}` : 'First time logging this exercise'}
            </p>
            {hint && <p data-testid="progression-hint" className="-mt-1 mb-2 text-caption text-accent-health">{hint.text} <span className="text-text-tertiary">A rule of thumb, your call.</span></p>}
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-[9.5rem] flex-1">
                <label htmlFor="sl-w" className="mb-1 block text-caption text-text-tertiary">Weight (kg)</label>
                <div className="flex items-center gap-1">
                  <button type="button" aria-label="Weight down 2.5 kg" onClick={() => setWeight(kg(Math.max(0, (parseFloat(weight) || lastTime?.at(-1)?.weightKg || 0) - 2.5)))} className="h-10 w-10 shrink-0 rounded-lg border border-white/10 text-lg">−</button>
                  <input id="sl-w" type="number" inputMode="decimal" min={0} step="0.5" value={weight} onChange={(e) => setWeight(e.target.value)}
                    className="w-full min-w-0 rounded-lg border border-white/10 bg-bg-primary px-2 py-2 text-center text-body" />
                  <button type="button" aria-label="Weight up 2.5 kg" onClick={() => setWeight(kg((parseFloat(weight) || lastTime?.at(-1)?.weightKg || 0) + 2.5))} className="h-10 w-10 shrink-0 rounded-lg border border-white/10 text-lg">+</button>
                </div>
              </div>
              <div className="min-w-[9.5rem] flex-1">
                <label htmlFor="sl-r" className="mb-1 block text-caption text-text-tertiary">Reps</label>
                <div className="flex items-center gap-1">
                  <button type="button" aria-label="Reps down 1" onClick={() => setReps(String(Math.max(1, (parseInt(reps, 10) || lastTime?.at(-1)?.reps || 1) - 1)))} className="h-10 w-10 shrink-0 rounded-lg border border-white/10 text-lg">−</button>
                  <input id="sl-r" type="number" inputMode="numeric" min={1} step="1" value={reps} onChange={(e) => setReps(e.target.value)}
                    className="w-full min-w-0 rounded-lg border border-white/10 bg-bg-primary px-2 py-2 text-center text-body" />
                  <button type="button" aria-label="Reps up 1" onClick={() => setReps(String(Math.min(100, (parseInt(reps, 10) || lastTime?.at(-1)?.reps || 0) + 1)))} className="h-10 w-10 shrink-0 rounded-lg border border-white/10 text-lg">+</button>
                </div>
              </div>
              <button onClick={add} disabled={!canAdd} className="w-full rounded-lg px-4 py-3 text-body font-semibold disabled:opacity-40"
                style={{ backgroundColor: `${STRENGTH_COLOR}33`, color: ink(STRENGTH_COLOR) }}>
                Add set
              </button>
            </div>
            {!canAdd && (weight !== '' || reps !== '') && (
              <p className="mt-1 text-caption text-text-tertiary">Weight 0 to 1000 kg (0 = bodyweight) and whole reps from 1 to 100.</p>
            )}
          </div>
        )}

        {session.exercises.map((e) => (
          <div key={e.name} className="rounded-xl border border-white/10 p-3" data-testid="logged-exercise">
            <button className="mb-1 text-left text-body font-semibold" onClick={() => pickExercise(e.name)}>{e.name}</button>
            {e.sets.map((s, i) => (
              <SetRow
                key={`${i}-${s.weightKg}-${s.reps}`}
                index={i}
                weightKg={s.weightKg}
                reps={s.reps}
                onSave={(w, r) => { update(updateSet(session, e.name, i, w, r)); setHeard({ text: `Changed set ${i + 1} of ${e.name} to ${kg(w)} kg × ${r}.`, undo: session }) }}
                onDelete={() => { update(removeSet(session, e.name, i)); setHeard({ text: `Deleted set ${i + 1} of ${e.name} (${kg(s.weightKg)} kg × ${s.reps}).`, undo: session }) }}
              />
            ))}
            {e.sets.length > 0 && (
              <button type="button" data-testid="same-again" onClick={() => { const last = e.sets[e.sets.length - 1]; update(addSet(session, e.name, last.weightKg, last.reps)); hapticTap(); if (autoRest) startRest(restLen) }}
                className="mt-2 min-h-11 w-full rounded-xl border border-white/10 text-caption font-semibold text-text-secondary">
                + Same again ({kg(e.sets[e.sets.length - 1].weightKg)} kg × {e.sets[e.sets.length - 1].reps})
              </button>
            )}
          </div>
        ))}
        {current === undefined && session.exercises.length === 0 && normName(exercise) === '' && (
          <p className="text-caption text-text-tertiary">Pick or type an exercise to log your first set.</p>
        )}

        <div className="rounded-xl border border-white/10 p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-caption text-text-tertiary">Rest timer</span>
            <span aria-live="off" className="text-body font-semibold" style={{ color: restLeft > 0 ? STRENGTH_COLOR : undefined }}>{restLeft > 0 ? fmtClock(restLeft) : 'Ready'}</span>
          </div>
          {magic && restLeft > 0 && !prefersReducedMotion() && <RestBreath color={STRENGTH_COLOR} />}
          <div className="flex flex-wrap items-center gap-1.5">
            {REST_PRESETS.map((n) => (
              <button key={n} onClick={() => { setRestLen(n); startRest(n) }}
                className={`rounded-full border px-2.5 py-1 text-caption ${restLen === n ? 'border-white/40 text-text-primary' : 'border-white/10 text-text-secondary'}`}>
                {n < 120 ? `${n}s` : `${n / 60} min`}
              </button>
            ))}
            {restLeft > 0 && <button onClick={stopRest} className="rounded-full border border-white/10 px-2.5 py-1 text-caption text-text-secondary">Stop</button>}
            <label className="ml-auto flex items-center gap-1.5 text-caption text-text-tertiary">
              <input type="checkbox" checked={autoRest} onChange={(e) => setAutoRest(e.target.checked)} /> Start after each set
            </label>
          </div>
        </div>

        <button onClick={discard} className="self-center py-2 text-caption text-text-tertiary underline">Discard this session</button>
      </div>
    </div>
  )
}

/** One logged set: tap Edit to change the weight or reps, or Delete to remove it (the banner at the top offers Undo). */
function SetRow({ index, weightKg, reps, onSave, onDelete }: { index: number; weightKg: number; reps: number; onSave: (w: number, r: number) => void; onDelete: () => void }) {
  const [editing, setEditing] = useState(false)
  const [w, setW] = useState(kg(weightKg))
  const [r, setR] = useState(String(reps))
  const wn = parseFloat(w), rn = parseInt(r, 10)
  const ok = validSet(wn, rn)
  if (!editing) {
    return (
      <div className="flex items-center justify-between gap-2 text-body text-text-secondary" data-testid="set-row">
        <span>Set {index + 1}: {kg(weightKg)} kg × {reps}</span>
        <span className="flex shrink-0">
          <button type="button" aria-label={`Edit set ${index + 1}`} onClick={() => { setW(kg(weightKg)); setR(String(reps)); setEditing(true) }} className="grid h-11 w-11 place-items-center rounded-lg text-text-secondary"><Pencil size={16} /></button>
          <button type="button" aria-label={`Delete set ${index + 1}`} onClick={onDelete} className="grid h-11 w-11 place-items-center rounded-lg text-text-secondary"><Trash2 size={16} /></button>
        </span>
      </div>
    )
  }
  return (
    <div className="my-1 flex flex-col gap-2 rounded-xl p-2" style={{ background: 'color-mix(in oklab, var(--color-text-primary) 7%, transparent)' }} data-testid="set-edit">
      <p className="text-caption text-text-tertiary">Editing set {index + 1}</p>
      <div className="flex gap-2">
        <label className="flex-1 text-caption text-text-tertiary">Weight (kg)
          <input type="number" inputMode="decimal" min={0} step="0.5" value={w} onChange={(e) => setW(e.target.value)} aria-label={`Weight for set ${index + 1}`} className="mt-1 w-full rounded-lg border border-white/10 bg-bg-primary px-3 py-2 text-body text-text-primary" />
        </label>
        <label className="flex-1 text-caption text-text-tertiary">Reps
          <input type="number" inputMode="numeric" min={1} step="1" value={r} onChange={(e) => setR(e.target.value)} aria-label={`Reps for set ${index + 1}`} className="mt-1 w-full rounded-lg border border-white/10 bg-bg-primary px-3 py-2 text-body text-text-primary" />
        </label>
      </div>
      <div className="flex gap-2">
        <button type="button" disabled={!ok} onClick={() => { onSave(wn, rn); setEditing(false) }} className="min-h-11 flex-1 rounded-xl px-3 text-body font-semibold disabled:opacity-40" style={{ background: `${STRENGTH_COLOR}33`, color: ink(STRENGTH_COLOR) }}>Save</button>
        <button type="button" onClick={() => setEditing(false)} className="min-h-11 flex-1 rounded-xl border border-white/10 px-3 text-body text-text-secondary">Cancel</button>
        <button type="button" onClick={onDelete} aria-label={`Delete set ${index + 1}`} className="min-h-11 rounded-xl border border-white/10 px-3 text-body text-text-secondary"><Trash2 size={16} /></button>
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-bg-secondary p-3">
      <p className="text-title font-semibold">{value}</p>
      <p className="text-caption text-text-tertiary">{label}</p>
    </div>
  )
}

/**
 * Optional: count a finished strength session toward today's calories burned. Uses the same MET
 * estimate as the Workouts card (weight training, MET 5.0: calories = MET x body weight x hours),
 * so it is labelled an estimate. Nothing is added unless you tap the button.
 */
function CountAsWorkout({ userId, minutes }: { userId: string; minutes: number }) {
  const [mins, setMins] = useState(String(Math.max(1, minutes)))
  const [weight, setWeight] = useState('')
  const [status, setStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    listWeightLogsSince(userId, new Date(0).toISOString())
      .catch(() => [])
      .then((remote) => {
        const all = mergeWeights(remote, loadLocalWeights(userId))
        if (!cancelled && all.length > 0) setWeight(String(all[all.length - 1].weightKg))
      })
    return () => { cancelled = true }
  }, [userId])

  const met = WORKOUT_TYPES.find((t) => t.id === 'weight-training')?.met ?? 5
  const m = parseFloat(mins)
  const w = parseFloat(weight)
  const ok = Number.isFinite(m) && m > 0 && m <= 600 && validWeightKg(w)
  const kcal = ok ? estimateCaloriesBurned(met, w, m) : 0

  async function add() {
    if (!ok) return
    setBusy(true)
    setStatus(null)
    try {
      await insertWorkout(userId, 'weight-training', Math.round(m), kcal)
      window.dispatchEvent(new Event('nutryos:workouts-changed'))
      setStatus({ kind: 'ok', text: `Added ${kcal} kcal to today's workouts.` })
    } catch (err) {
      setStatus({
        kind: 'error',
        text: err instanceof WorkoutTableMissingError ? "Workout logging isn't set up in the database yet, so this was not added." : err instanceof Error ? err.message : 'Could not add the workout.',
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-xl border border-white/10 p-3">
      <p className="mb-2 text-caption text-text-tertiary">Count this toward today's calories burned (an estimate)</p>
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <label htmlFor="cw-m" className="mb-1 block text-caption text-text-tertiary">Minutes</label>
          <input id="cw-m" type="number" inputMode="numeric" min={1} value={mins} onChange={(e) => setMins(e.target.value)} className="w-full rounded-lg border border-white/10 bg-bg-primary px-3 py-2 text-body" />
        </div>
        <div className="flex-1">
          <label htmlFor="cw-w" className="mb-1 block text-caption text-text-tertiary">Your weight (kg)</label>
          <input id="cw-w" type="number" inputMode="decimal" min={20} step="0.1" value={weight} onChange={(e) => setWeight(e.target.value)} className="w-full rounded-lg border border-white/10 bg-bg-primary px-3 py-2 text-body" />
        </div>
        <button disabled={!ok || busy} onClick={add} className="rounded-lg px-3 py-2 text-body font-semibold disabled:opacity-40" style={{ backgroundColor: `${STRENGTH_COLOR}33`, color: ink(STRENGTH_COLOR) }}>
          {busy ? 'Adding…' : ok ? `Add ${kcal} kcal` : 'Add'}
        </button>
      </div>
      {status && <p role="status" className={`mt-1 text-caption ${status.kind === 'error' ? 'text-red-300' : 'text-text-tertiary'}`}>{status.text}</p>}
    </div>
  )
}
