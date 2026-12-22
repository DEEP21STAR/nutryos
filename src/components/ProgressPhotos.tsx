import { localDateKey } from '@/lib/stats'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
const DepthViewer = lazy(() => import('@/components/DepthViewer').then((m) => ({ default: m.DepthViewer }))) // depth worker + model load only when asked
import { Lock } from 'lucide-react'
import { StyledImg, type PhotoLook } from '@/components/StyledImg'
import { stylizeBlob } from '@/lib/avatarStyle'
import { cn } from '@/lib/utils'
import { hapticSuccess, hapticTap } from '@/lib/haptics'
import { playScanSuccessPing } from '@/lib/chime'
import { isPremiumUnlocked } from '@/lib/premium'
import {
  deleteProgressPhoto,
  getProgressPhotoUrl,
  listProgressPhotos,
  uploadProgressPhoto,
  POSES,
  type Pose,
  type ProgressPhoto,
} from '@/lib/progressPhotosRepo'

const POSE_LABEL: Record<Pose, string> = { front: 'Front', side: 'Side', back: 'Back' }
const POSE_HINT: Record<Pose, string> = {
  front: 'Face the camera straight on',
  side: 'Turn to your side, arms relaxed',
  back: 'Turn your back to the camera',
}

/** Free tier sees the most recent 10 (still fully uploaded/stored either way — this only caps
 * what's shown, never what's kept, so upgrading later restores full history instantly rather
 * than needing to re-upload anything). */
const FREE_PHOTO_LIMIT = 10

const LOOK_KEY = 'nutryos_photo_look'
const SAVE_KEY = 'nutryos_photo_save_mode'
const LOOK_LABEL: Record<PhotoLook, string> = { photo: 'Photo', toon: 'Cartoon', pixel: 'Pixel' }
function readLook(key: string): PhotoLook {
  try { const v = localStorage.getItem(key); return v === 'toon' || v === 'pixel' ? v : 'photo' } catch { return 'photo' }
}

/**
 * Progress photos — the one genuinely new feature from Deep's "elevate everything" research
 * pass. Private by default (see the migration's own header comment): nothing here is visible to
 * anyone else automatically. Sharing is one explicit action per photo via the native share
 * sheet, matching how every real progress-photo app researched handles it.
 *
 * The capture screen overlays the most recent photo at low opacity as an alignment guide (real
 * pose-matching/computer-vision alignment is a much bigger lift — this is the honest, achievable
 * version of "line up your shot with last time" for this pass).
 */
export function ProgressPhotos({ userId, onOpenSettings }: { userId: string; onOpenSettings: () => void }) {
  const [photos, setPhotos] = useState<ProgressPhoto[] | null>(null)
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [selectingPose, setSelectingPose] = useState(false)
  const [capturingPose, setCapturingPose] = useState<Pose | null>(null)
  const [viewing, setViewing] = useState<ProgressPhoto | null>(null)
  const [view3d, setView3d] = useState<string | null>(null)
  const [compareMode, setCompareMode] = useState(false)
  const [compareIds, setCompareIds] = useState<string[]>([])
  // how photos are SHOWN (real photo or an on-device avatar of it) and how NEW ones are SAVED
  const [look, setLookState] = useState<PhotoLook>(() => readLook(LOOK_KEY))
  const [saveMode, setSaveModeState] = useState<PhotoLook>(() => readLook(SAVE_KEY))
  const setLook = (v: PhotoLook) => { setLookState(v); try { localStorage.setItem(LOOK_KEY, v) } catch { /* storage blocked: the choice just is not remembered */ } }
  const setSaveMode = (v: PhotoLook) => { setSaveModeState(v); try { localStorage.setItem(SAVE_KEY, v) } catch { /* same */ } }

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const list = await listProgressPhotos(userId)
        if (cancelled) return
        setPhotos(list)
        const entries = await Promise.all(list.map(async (p) => [p.id, await getProgressPhotoUrl(p.storagePath)] as const))
        if (cancelled) return
        setUrls(Object.fromEntries(entries))
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load progress photos.')
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [userId])

  const premium = isPremiumUnlocked()
  const visiblePhotos = photos === null ? [] : premium ? photos : photos.slice(0, FREE_PHOTO_LIMIT)
  const hiddenCount = photos === null || premium ? 0 : Math.max(0, photos.length - FREE_PHOTO_LIMIT)

  async function handleCaptured(blob: Blob) {
    const pose = capturingPose
    setCapturingPose(null)
    try {
      // avatar-only: restyle on the device first; if that fails the real photo is NOT uploaded instead
      const toSave = saveMode === 'photo' ? blob : await stylizeBlob(blob, saveMode)
      const saved = await uploadProgressPhoto(toSave, userId, pose ? { pose } : {})
      const url = await getProgressPhotoUrl(saved.storagePath)
      setPhotos((prev) => [saved, ...(prev ?? [])])
      setUrls((prev) => ({ ...prev, [saved.id]: url }))
      playScanSuccessPing()
      hapticSuccess()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save progress photo.')
    }
  }

  /** Most recent photo of the SAME pose, for the capture screen's alignment ghost — falls back to
   * the generic silhouette guide (no ghost image) when this is the first shot of that pose. */
  function lastPhotoUrlForPose(pose: Pose): string | undefined {
    const match = (photos ?? []).find((p) => p.pose === pose)
    return match ? urls[match.id] : undefined
  }

  async function handleDelete(photo: ProgressPhoto) {
    try {
      await deleteProgressPhoto(photo, userId)
      setPhotos((prev) => (prev ?? []).filter((p) => p.id !== photo.id))
      setViewing(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete progress photo.')
    }
  }

  async function handleShare(photo: ProgressPhoto) {
    const url = urls[photo.id]
    if (!url) return
    try {
      const blob = await fetch(url).then((r) => r.blob())
      const file = new File([blob], `nutryos-progress-${localDateKey(photo.takenAt)}.jpg`, { type: blob.type })
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'My NUTRYOS progress' })
      } else {
        // No Web Share support (most desktop browsers) — open it in a new tab so Deep can
        // still save/send it manually, rather than failing silently.
        window.open(url, '_blank')
      }
    } catch (err) {
      // AbortError is the user just cancelling the native share sheet — not a real error.
      if (err instanceof Error && err.name !== 'AbortError') {
        setError(err.message)
      }
    }
  }

  function toggleCompare(id: string) {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id)
      if (prev.length >= 2) return [prev[1], id]
      return [...prev, id]
    })
  }

  const comparePhotos = compareIds.map((id) => photos?.find((p) => p.id === id)).filter((p): p is ProgressPhoto => !!p)

  return (
    <section className="mt-6 px-4">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-subtitle text-text-primary">Progress Photos</h2>
        <div className="flex gap-2">
          {(photos?.length ?? 0) >= 2 && (
            <button
              onClick={() => {
                setCompareMode((v) => !v)
                setCompareIds([])
              }}
              className={cn(
                'rounded-full px-3 py-1 text-caption',
                compareMode ? 'bg-accent-ai text-bg-primary' : 'glass text-text-secondary',
              )}
            >
              Compare
            </button>
          )}
          <button
            onClick={() => {
              hapticTap()
              setSelectingPose(true)
            }}
            className="glass min-h-11 rounded-full px-4 py-1 text-caption text-accent-health shadow-[0_0_12px_1px_var(--glow-health)]"
          >
            + Add photo
          </button>
        </div>
      </div>

      <div className="mb-2 flex flex-col gap-1.5 rounded-xl border border-white/10 p-2">
        <div className="flex items-center gap-2 text-caption text-text-tertiary" role="group" aria-label="Show photos as">
          <span>Show as</span>
          {(['photo', 'toon', 'pixel'] as PhotoLook[]).map((l) => (
            <button key={l} onClick={() => setLook(l)} aria-pressed={look === l}
              className={cn('min-h-11 rounded-full px-3.5 py-1', look === l ? 'bg-accent-ai text-bg-primary' : 'glass text-text-secondary')}>
              {LOOK_LABEL[l]}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-caption text-text-tertiary">
          New photos are saved as
          <select value={saveMode} onChange={(e) => setSaveMode(e.target.value as PhotoLook)} className="min-h-11 rounded-lg border border-white/10 bg-bg-secondary px-2 py-1 text-text-secondary">
            <option value="photo">Real photo</option>
            <option value="toon">Cartoon avatar only</option>
            <option value="pixel">Pixel avatar only</option>
          </select>
        </label>
        {saveMode !== 'photo' && <p className="text-caption text-text-tertiary">Avatar only: the real photo is restyled on this device and never uploaded.</p>}
        {look !== 'photo' && <p className="text-caption text-text-tertiary">Avatars keep your shape, not your face or skin detail. Photos already saved are restyled on this device when shown.</p>}
      </div>

      {error && <p className="mb-2 text-caption text-accent-danger">{error}</p>}

      {compareMode && comparePhotos.length === 2 ? (
        <CompareSlider
          before={comparePhotos[1]}
          after={comparePhotos[0]}
          beforeUrl={urls[comparePhotos[1].id]}
          afterUrl={urls[comparePhotos[0].id]}
          look={look}
        />
      ) : compareMode ? (
        <p className="py-6 text-center text-caption text-text-tertiary">Pick 2 photos below to compare.</p>
      ) : null}

      {photos === null ? (
        <p className="py-4 text-center text-caption text-text-tertiary">Loading…</p>
      ) : photos.length === 0 ? (
        <p className="py-4 text-center text-caption text-text-tertiary">
          No progress photos yet — private to you until you choose to share one.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            {visiblePhotos.map((photo) => (
              <button
                key={photo.id}
                onClick={() => (compareMode ? toggleCompare(photo.id) : setViewing(photo))}
                className={cn(
                  'relative aspect-square overflow-hidden rounded-lg bg-bg-secondary',
                  compareMode && compareIds.includes(photo.id) && 'ring-2 ring-accent-ai',
                )}
              >
                {urls[photo.id] && <StyledImg src={urls[photo.id]} look={look} className="h-full w-full object-cover" />}
                {photo.pose && (
                  <span className="absolute right-1 top-1 rounded bg-accent-ai/80 px-1 py-0.5 text-[9px] font-semibold uppercase text-white">
                    {POSE_LABEL[photo.pose]}
                  </span>
                )}
                <span className="absolute inset-x-0 bottom-0 bg-black/50 px-1 py-0.5 text-xs text-white">
                  {localDateKey(photo.takenAt)}
                </span>
              </button>
            ))}
          </div>
          {hiddenCount > 0 && (
            <button
              onClick={onOpenSettings}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-accent-energy/40 bg-accent-energy/5 py-3 text-caption text-accent-energy"
            >
              <Lock size={14} /> {hiddenCount} older photo{hiddenCount === 1 ? '' : 's'} — Premium unlocks full history
            </button>
          )}
        </>
      )}

      {selectingPose && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-bg-primary/95 p-6">
          <h3 className="text-subtitle text-text-primary">Which pose?</h3>
          <p className="max-w-xs text-center text-caption text-text-tertiary">
            Naming the pose lets NUTRYOS line up this shot with your last one of the same angle.
          </p>
          <div className="flex flex-col gap-3">
            {POSES.map((pose) => (
              <button
                key={pose}
                onClick={() => {
                  hapticTap()
                  setSelectingPose(false)
                  setCapturingPose(pose)
                }}
                className="glass w-56 rounded-xl px-5 py-3 text-body font-semibold text-accent-health"
              >
                {POSE_LABEL[pose]}
                <span className="ml-2 text-caption font-normal text-text-tertiary">
                  {(photos ?? []).some((p) => p.pose === pose) ? '' : '· first shot'}
                </span>
              </button>
            ))}
          </div>
          <button onClick={() => setSelectingPose(false)} className="text-caption text-text-tertiary underline">
            Cancel
          </button>
        </div>
      )}

      {capturingPose && (
        <ProgressPhotoCapture
          pose={capturingPose}
          guideUrl={lastPhotoUrlForPose(capturingPose)}
          onCapture={handleCaptured}
          onCancel={() => setCapturingPose(null)}
        />
      )}

      {view3d && (
        <Suspense fallback={null}>
          <DepthViewer src={view3d} onClose={() => setView3d(null)} />
        </Suspense>
      )}

      {viewing && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-bg-primary/95 p-6">
          <StyledImg src={urls[viewing.id]} look={look} className="max-h-[60vh] w-full rounded-xl object-contain" />
          <p className="text-caption text-text-tertiary">{localDateKey(viewing.takenAt)}</p>
          <div className="flex gap-3">
            <button onClick={() => setView3d(urls[viewing.id])} disabled={!urls[viewing.id]} className="glass rounded-full px-5 py-2 text-caption text-accent-health" data-testid="view-3d">
              View in 3D
            </button>
            <button onClick={() => handleShare(viewing)} className="glass rounded-full px-5 py-2 text-caption text-accent-ai">
              Share
            </button>
            <button onClick={() => handleDelete(viewing)} className="glass rounded-full px-5 py-2 text-caption text-accent-danger">
              Delete
            </button>
            <button onClick={() => setViewing(null)} className="glass rounded-full px-5 py-2 text-caption text-text-secondary">
              Close
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

/** Real getUserMedia capture, same fallback discipline as CameraCapture.tsx (a hard timeout so a
 * stalled permission prompt can't strand someone with a dead shutter) — but no AI identify step,
 * this just captures and saves. */
function ProgressPhotoCapture({
  pose,
  guideUrl,
  onCapture,
  onCancel,
}: {
  pose: Pose
  guideUrl?: string
  onCapture: (blob: Blob) => void
  onCancel: () => void
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState(false)

  useEffect(() => {
    let cancelled = false
    const stallTimer = setTimeout(() => {
      if (!cancelled) setError(true)
    }, 6000)
    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(true)
        return
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 1080 }, height: { ideal: 1080 } },
          audio: false,
        })
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play()
        }
        clearTimeout(stallTimer)
        setReady(true)
      } catch {
        clearTimeout(stallTimer)
        setError(true)
      }
    }
    start()
    return () => {
      cancelled = true
      clearTimeout(stallTimer)
      streamRef.current?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  function shoot() {
    hapticTap()
    const video = videoRef.current
    if (!video) return
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(video, 0, 0)
    canvas.toBlob((blob) => blob && onCapture(blob), 'image/jpeg', 0.9)
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) onCapture(file)
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-bg-primary">
      {error ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
          <p className="text-body text-text-secondary">Live camera preview isn't available — you can still upload a photo.</p>
          <label className="glass cursor-pointer rounded-full px-6 py-3 text-subtitle font-semibold text-accent-health">
            Choose a photo
            <input type="file" accept="image/*" capture="user" className="hidden" onChange={handleFile} />
          </label>
          <button onClick={onCancel} className="text-caption text-text-tertiary underline">
            Cancel
          </button>
        </div>
      ) : (
        <>
          <video ref={videoRef} playsInline muted className="h-full w-full flex-1 object-cover" />
          {guideUrl ? (
            <img
              src={guideUrl}
              alt=""
              aria-hidden
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25 mix-blend-luminosity"
            />
          ) : (
            <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-20">
              <PoseSilhouette className="h-[70%]" />
            </div>
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-black/70" />
          <div className="absolute inset-x-0 top-0 flex flex-col items-center gap-2 p-4">
            <div className="flex w-full items-center justify-between">
              <button onClick={onCancel} className="glass rounded-full px-4 py-2 text-caption text-text-primary">
                Cancel
              </button>
              <span className="glass rounded-full px-3 py-1 text-caption text-accent-ai">
                {guideUrl ? `Ghost = your last ${POSE_LABEL[pose].toLowerCase()} shot` : `First ${POSE_LABEL[pose].toLowerCase()} shot`}
              </span>
            </div>
            <p className="glass rounded-full px-3 py-1 text-caption text-text-secondary">{POSE_HINT[pose]}</p>
          </div>
          <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 pb-10">
            <button
              onClick={shoot}
              disabled={!ready}
              className={cn(
                'h-20 w-20 rounded-full border-4 border-white/90 bg-white/10 backdrop-blur-sm transition',
                ready ? 'active:scale-90 shadow-[0_0_32px_6px_var(--glow-health)]' : 'opacity-40',
              )}
              aria-label="Take photo"
            />
          </div>
        </>
      )}
    </div>
  )
}

/** Generic full-body outline shown when there's no prior photo of this pose yet to ghost against
 * — the honest scope here (matching how ProgressPhotos.tsx's own header comment frames the
 * ghost-overlay feature): one silhouette for centering/framing, not three bespoke angle-accurate
 * poses. The spoken hint text above (POSE_HINT) carries the actual front/side/back distinction. */
function PoseSilhouette({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 220" className={className} fill="none" stroke="white" strokeWidth="2">
      <circle cx="50" cy="24" r="18" />
      <path d="M50 42 L50 130 M50 60 L20 110 M50 60 L80 110 M50 130 L28 210 M50 130 L72 210" strokeLinecap="round" />
    </svg>
  )
}

/** Draggable before/after slider — the standard technique every real progress-photo app uses:
 * two stacked images, the "after" one clipped via clip-path controlled by a range input. */
function CompareSlider({
  before,
  after,
  beforeUrl,
  afterUrl,
  look,
}: {
  before: ProgressPhoto
  after: ProgressPhoto
  beforeUrl?: string
  afterUrl?: string
  look: PhotoLook
}) {
  const [pct, setPct] = useState(50)
  return (
    <div className="mb-3">
      <div className="relative aspect-[3/4] overflow-hidden rounded-xl bg-bg-secondary">
        {beforeUrl && <StyledImg src={beforeUrl} look={look} className="absolute inset-0 h-full w-full object-cover" />}
        {afterUrl && (
          <StyledImg
            src={afterUrl}
            look={look}
            className="absolute inset-0 h-full w-full object-cover"
            style={{ clipPath: `inset(0 ${100 - pct}% 0 0)` }}
          />
        )}
        <div
          aria-hidden
          className="absolute inset-y-0 w-0.5 bg-white shadow-[0_0_8px_2px_rgba(255,255,255,0.6)]"
          style={{ left: `${pct}%` }}
        />
        <span className="absolute bottom-2 left-2 rounded bg-black/50 px-2 py-0.5 text-xs text-white">
          {localDateKey(after.takenAt)}
        </span>
        <span className="absolute bottom-2 right-2 rounded bg-black/50 px-2 py-0.5 text-xs text-white">
          {localDateKey(before.takenAt)}
        </span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        value={pct}
        onChange={(e) => setPct(Number(e.target.value))}
        className="mt-2 w-full"
        aria-label="Comparison slider"
      />
    </div>
  )
}
