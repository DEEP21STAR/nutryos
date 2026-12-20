import { findMimiExercise, mimiLabel } from '@/lib/mimiNotes'
import { useFigureSex } from '@/components/LiftFigure'

/** Mimi's coaching notes for a lift, when we have them. Shows nothing for lifts it does not know. */
export default function MimiNotes({ name }: { name: string }) {
  const sex = useFigureSex()
  const ex = findMimiExercise(name)
  if (!ex) return null
  const prog = mimiLabel(ex.progression), reg = mimiLabel(ex.regression)
  return (
    <details className="rounded-xl px-3 py-2 text-sm" style={{ background: 'color-mix(in oklab, var(--color-text-primary) 6%, transparent)' }} data-testid="mimi-notes">
      <summary className="cursor-pointer font-semibold text-text-primary">Mimi's coaching notes</summary>
      <div className="mt-2 flex flex-col gap-2 text-text-secondary">
        <div className="text-[11px] text-text-tertiary">
          {ex.name}{ex.equipment ? `, ${ex.equipment}` : ''}{ex.difficulty ? `, difficulty ${ex.difficulty} of 5` : ''}
          {ex.muscles.length > 0 ? `. Works ${ex.muscles.slice(0, 4).join(', ')}.` : ''}
        </div>
        <ul className="list-disc pl-5">{ex.cues.map((c) => <li key={c}>{c}</li>)}</ul>
        {ex.mistake && <p><b className="text-text-primary">Common mistake:</b> {ex.mistake}</p>}
        {(prog || reg) && (
          <p>
            {prog && <><b className="text-text-primary">Next step up:</b> {prog}. </>}
            {reg && <><b className="text-text-primary">Easier version:</b> {reg}.</>}
          </p>
        )}
        {ex.setsReps && (
          <p data-testid="mimi-sets-reps"><b className="text-text-primary">Typical sets × reps:</b>{' '}
            {[['size', ex.setsReps.hypertrophy], ['strength', ex.setsReps.strength], ['endurance', ex.setsReps.endurance]].filter(([, v]) => v).map(([k, v]) => `${k} ${v}`).join(', ')}.</p>
        )}
        {ex.safety && <p><b className="text-text-primary">Safety:</b> {ex.safety}</p>}
        {sex === 'female' && ex.womenNote && <p data-testid="mimi-women-note"><b className="text-text-primary">Note for women:</b> {ex.womenNote}</p>}
        <p className="text-[11px] text-text-tertiary">General coaching notes, not medical advice.</p>
      </div>
    </details>
  )
}
