import { useEffect, useRef, useState } from 'react'
import { Camera } from 'lucide-react'
import { AvatarArt } from '@/components/AvatarArt'
import { AVATAR_PRESETS, BUILDS, loadAvatarId, loadBuild, loadSelfie, saveAvatarId, saveBuild, saveSelfie, LOOK_CHANGE_EVENT } from '@/lib/profileLook'
import { FigureSexPick, useFigureSex } from '@/components/LiftFigure'
import type { FigureSex } from '@/lib/profileSex'

/** Downsizes a chosen photo to a small centred square so it is cheap to keep on the device. */
async function toSquareDataUrl(file: File, px = 256): Promise<string | null> {
  try {
    const bmp = await createImageBitmap(file)
    const side = Math.min(bmp.width, bmp.height)
    const c = document.createElement('canvas'); c.width = px; c.height = px
    const ctx = c.getContext('2d'); if (!ctx) return null
    ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, px, px)
    bmp.close?.()
    return c.toDataURL('image/jpeg', 0.82)
  } catch { return null }
}

/**
 * "Your look": build, avatar and an optional selfie. Used in setup and in Settings. The build only shapes the lift figure;
 * nothing here changes calorie targets, and nothing is uploaded: the selfie stays on this device.
 */
export function LookPicker({ sex, accent }: { sex: FigureSex; accent: string }) {
  const read = () => ({ build: loadBuild(), avatar: loadAvatarId(), selfie: loadSelfie() })
  const [st, setSt] = useState(read)
  const [note, setNote] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const on = () => setSt(read())
    window.addEventListener(LOOK_CHANGE_EVENT, on)
    return () => window.removeEventListener(LOOK_CHANGE_EVENT, on)
  }, [])

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    const url = await toSquareDataUrl(f)
    if (!url) { setNote("Couldn't read that photo. Pick an avatar instead."); return }
    setNote(null); saveSelfie(url)
  }

  return (
    <div className="flex flex-col gap-5" data-testid="look-picker">
      <div>
        <p className="mb-2 text-sm font-semibold text-text-primary">Build</p>
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Build">
          {BUILDS.map((b) => (
            <button key={b.id} type="button" aria-pressed={st.build === b.id} onClick={() => saveBuild(st.build === b.id ? null : b.id)}
              className="rounded-xl border px-3 py-2 text-left"
              style={{ borderColor: st.build === b.id ? accent : 'color-mix(in oklab, var(--color-text-primary) 14%, transparent)', background: st.build === b.id ? `color-mix(in oklab, ${accent} 18%, transparent)` : 'transparent' }}>
              <span className="block font-semibold text-text-primary">{b.label}</span>
              <span className="block text-[11px] text-text-tertiary">{b.hint}</span>
            </button>
          ))}
        </div>
        <p className="mt-1 text-[11px] text-text-tertiary">Only shapes your workout figure. It never changes your calorie targets.</p>
      </div>

      <div>
        <p className="mb-2 text-sm font-semibold text-text-primary">Avatar</p>
        <div className="grid grid-cols-6 gap-2" role="group" aria-label="Avatar">
          {AVATAR_PRESETS[sex].map((p) => (
            <button key={p.id} type="button" aria-label={`Avatar ${p.id}`} aria-pressed={!st.selfie && st.avatar === p.id}
              onClick={() => { saveSelfie(null); saveAvatarId(st.avatar === p.id ? null : p.id) }} className="rounded-full p-0.5">
              <AvatarArt spec={p.spec} size={48} ring={!st.selfie && st.avatar === p.id ? accent : undefined} />
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-2 text-sm font-semibold text-text-primary">Selfie <span className="font-normal text-text-tertiary">(optional)</span></p>
        <div className="flex items-center gap-3">
          {st.selfie && <img src={st.selfie} alt="Your selfie" width={48} height={48} className="h-12 w-12 rounded-full object-cover" style={{ boxShadow: `0 0 0 2px ${accent}` }} />}
          <button type="button" onClick={() => fileRef.current?.click()} className="flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold"
            style={{ borderColor: `color-mix(in oklab, ${accent} 55%, transparent)`, color: accent }}>
            <Camera size={16} aria-hidden="true" />{st.selfie ? 'Retake' : 'Take or choose a selfie'}
          </button>
          {st.selfie && <button type="button" onClick={() => saveSelfie(null)} className="text-sm text-text-tertiary underline">Remove</button>}
        </div>
        <input ref={fileRef} type="file" accept="image/*" capture="user" className="hidden" onChange={onFile} data-testid="selfie-input" />
        <p className="mt-1 text-[11px] text-text-tertiary">Stays on this device. It is never uploaded.</p>
        {note && <p className="mt-1 text-xs text-text-secondary" role="status">{note}</p>}
      </div>
    </div>
  )
}

/** The Settings version: asks male/female first for people who set up before this existed, then shows the picker. */
export function LookSettings({ accent }: { accent: string }) {
  const sex = useFigureSex()
  return (
    <div className="flex flex-col gap-3" data-testid="look-settings">
      <h4 className="text-body font-semibold">Your look</h4>
      <FigureSexPick />
      {sex ? <LookPicker sex={sex} accent={accent} /> : <p className="text-xs text-text-tertiary">Choose Male or Female above to see avatars.</p>}
    </div>
  )
}
