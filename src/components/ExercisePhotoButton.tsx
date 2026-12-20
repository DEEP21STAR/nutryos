import { useRef, useState } from 'react'
import { Camera } from 'lucide-react'
import { CloudAiConsentSheet, type CloudAiChoice } from '@/components/CloudAiConsentSheet'
import { describeAiFailure, getCloudAiOptIn, identifyExerciseViaCloud, setCloudAiOptIn, type ExerciseGuess } from '@/lib/cloudAi'
import { EXERCISES } from '@/lib/strength'

/** Shrinks a photo to at most 1024 px on the long side and returns it as base64 JPEG (no prefix). */
async function shrink(file: File, max = 1024): Promise<string | null> {
  try {
    const bmp = await createImageBitmap(file)
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
    c.getContext('2d')?.drawImage(bmp, 0, 0, c.width, c.height)
    bmp.close?.()
    return c.toDataURL('image/jpeg', 0.8).split(',')[1] ?? null
  } catch { return null }
}

/**
 * "Photo": take or choose a picture of the exercise or machine and the cloud helper names it from the app's own list.
 * Asks for cloud-AI consent first, sends only the photo and exercise names, and only fills in the exercise name:
 * reps come from the camera counter, your voice or typing, and weight from you.
 */
export function ExercisePhotoButton({ accent, onPick }: { accent: string; onPick: (name: string) => void }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [guess, setGuess] = useState<ExerciseGuess | null>(null)
  const [note, setNote] = useState<string | null>(null)

  async function run(file: File) {
    setBusy(true); setNote(null); setGuess(null)
    try {
      const b64 = await shrink(file)
      if (!b64) { setNote("Couldn't read that photo. Try another."); return }
      let names = [...EXERCISES]
      try { names = [...new Set([...(await import('@/data/mimiExercises')).MIMI_EXERCISES.map((m) => m.name), ...names])] } catch { /* built-in list only */ }
      const g = await identifyExerciseViaCloud(b64, 'image/jpeg', names)
      if (!g) { setNote("Couldn't tell what exercise that is. Type or say it instead."); return }
      const exact = names.find((n) => n.toLowerCase() === g.exercise.toLowerCase())
      setGuess({ ...g, exercise: exact ?? g.exercise })
    } catch (e) {
      setNote(describeAiFailure(e))
    } finally { setBusy(false) }
  }

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    if (getCloudAiOptIn()) void run(f)
    else setPending(f)
  }
  function onConsent(choice: CloudAiChoice) {
    const f = pending
    setPending(null)
    if (choice === 'private' || !f) { setNote('Nothing was sent. Type or say the exercise instead.'); return }
    if (choice === 'always') setCloudAiOptIn(true)
    void run(f)
  }

  return (
    <div data-testid="exercise-photo">
      <button type="button" onClick={() => fileRef.current?.click()} disabled={busy}
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border px-4 py-2.5 text-body font-semibold disabled:opacity-60"
        style={{ borderColor: `${accent}66`, color: accent, background: `${accent}12` }}>
        <Camera size={16} aria-hidden="true" />{busy ? 'Looking at your photo...' : 'Photo of the exercise'}
      </button>
      <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} data-testid="exercise-photo-input" />
      {guess && (
        <p className="mt-2 flex flex-wrap items-center gap-2 rounded-xl px-3 py-2 text-sm" style={{ background: 'color-mix(in oklab, var(--color-text-primary) 7%, transparent)' }} role="status" data-testid="exercise-photo-result">
          <span>Looks like <b>{guess.exercise}</b> ({guess.confidence} confidence){guess.equipment ? `, ${guess.equipment}` : ''}.</span>
          <button type="button" onClick={() => { onPick(guess.exercise); setGuess(null) }} className="font-semibold underline" data-testid="exercise-photo-use">Use it</button>
        </p>
      )}
      {note && <p className="mt-2 text-xs text-text-secondary" role="status">{note}</p>}
      {pending && <CloudAiConsentSheet kind="exercise" foodNames={[]} onChoose={onConsent} />}
    </div>
  )
}
