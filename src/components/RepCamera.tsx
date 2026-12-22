import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { jointAngle, newRepState, stepReps, type CountPattern, type Landmark, type RepState } from '@/lib/repCounter'

type Phase = 'loading' | 'ready' | 'denied' | 'failed'
const BASE = import.meta.env.BASE_URL
const HINT: Record<CountPattern, string> = {
  squat: 'Stand side-on or facing the camera so your hips, knees and feet are in view.',
  pushup: 'Put the phone low and side-on so your shoulders, elbows and wrists are in view.',
  curl: 'Face the camera with your arm in view from shoulder to wrist.',
  press: 'Face the camera with your shoulders, elbows and wrists in view.',
}

/**
 * Counts reps from the front camera, entirely on this device: the pose model is part of the app, the video is never
 * recorded or sent anywhere, and the camera stops when this screen closes. It counts reps only. Weight is typed or said.
 */
export function RepCamera({ pattern, exercise, onUse, onClose }: { pattern: CountPattern; exercise: string; onUse: (reps: number) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [phase, setPhase] = useState<Phase>('loading')
  const [reps, setReps] = useState(0)
  const [inFrame, setInFrame] = useState(false)
  const [down, setDown] = useState(false)

  useEffect(() => {
    let alive = true, raf = 0, stream: MediaStream | null = null
    let landmarker: { detectForVideo: (v: HTMLVideoElement, t: number) => { landmarks: Landmark[][] }; close: () => void } | null = null
    let state: RepState = newRepState()
    let lastVideoTime = -1

    async function start() {
      try {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false })
        } catch (e) {
          if (alive) setPhase(e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? 'denied' : 'failed')
          return
        }
        const v = videoRef.current
        if (!alive || !v) return
        v.srcObject = stream
        await v.play()
        const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision')
        const files = await FilesetResolver.forVisionTasks(`${BASE}mediapipe`)
        const make = (delegate: 'GPU' | 'CPU') => PoseLandmarker.createFromOptions(files, {
          baseOptions: { modelAssetPath: `${BASE}models/pose/pose_landmarker_lite.task`, delegate },
          runningMode: 'VIDEO', numPoses: 1,
        })
        landmarker = (await make('GPU').catch(() => make('CPU'))) as unknown as typeof landmarker
        if (!alive) return
        setPhase('ready')
        const loop = () => {
          if (!alive || !landmarker || !videoRef.current) return
          const vid = videoRef.current
          if (vid.readyState >= 2 && vid.currentTime !== lastVideoTime) {
            lastVideoTime = vid.currentTime
            const now = performance.now()
            const res = landmarker.detectForVideo(vid, now)
            const lm = res.landmarks[0]
            const angle = lm ? jointAngle(pattern, lm, vid.videoWidth && vid.videoHeight ? vid.videoWidth / vid.videoHeight : 1) : null
            setInFrame(angle !== null)
            if (angle !== null) {
              const next = stepReps(state, pattern, angle, now)
              if (next.reps !== state.reps) setReps(next.reps)
              if ((next.phase === 'bent') !== (state.phase === 'bent')) setDown(next.phase === 'bent')
              state = next
            }
            draw(lm)
          }
          raf = requestAnimationFrame(loop)
        }
        raf = requestAnimationFrame(loop)
      } catch {
        if (alive) setPhase('failed')
      }
    }

    function draw(lm: Landmark[] | undefined) {
      const c = canvasRef.current, v = videoRef.current
      if (!c || !v) return
      c.width = v.videoWidth || 640; c.height = v.videoHeight || 480
      const g = c.getContext('2d'); if (!g) return
      g.clearRect(0, 0, c.width, c.height)
      if (!lm) return
      g.fillStyle = '#34d399'
      for (const p of lm) if ((p.visibility ?? 1) > 0.5) { g.beginPath(); g.arc(p.x * c.width, p.y * c.height, 4, 0, Math.PI * 2); g.fill() }
    }

    void start()
    return () => {
      alive = false
      cancelAnimationFrame(raf)
      try { landmarker?.close() } catch { /* already closed */ }
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [pattern])

  const msg =
    phase === 'denied' ? 'Camera access is blocked. Allow it in the browser, or type or say your reps instead.'
    : phase === 'failed' ? "Couldn't start the camera counter on this device. Type or say your reps instead."
    : phase === 'loading' ? 'Starting the camera and loading the on-device pose model...'
    : inFrame ? (down ? 'Down' : 'Ready') : 'Step back until your whole body is in the picture.'

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-black text-white" role="dialog" aria-label="Camera rep counter" data-testid="rep-camera">
      <div className="flex items-center justify-between px-4 pb-2 pt-[calc(env(safe-area-inset-top,0px)+12px)]">
        <div>
          <p className="text-xs uppercase tracking-wider text-white/60">Counting</p>
          <p className="font-semibold capitalize">{exercise}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close camera" className="grid h-11 w-11 place-items-center rounded-full bg-white/10"><X size={20} /></button>
      </div>
      <div className="relative mx-auto w-full max-w-md flex-1 overflow-hidden">
        <video ref={videoRef} playsInline muted className="h-full w-full object-cover" style={{ transform: 'scaleX(-1)' }} />
        <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full object-cover" style={{ transform: 'scaleX(-1)' }} />
        <div className="absolute inset-x-0 top-4 flex flex-col items-center gap-1">
          <p className="text-[96px] font-bold leading-none tabular-nums drop-shadow-[0_2px_12px_rgba(0,0,0,0.7)]" data-testid="rep-count" aria-live="polite">{reps}</p>
          <p className="rounded-full bg-black/50 px-3 py-1 text-sm" data-testid="rep-status">{msg}</p>
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-md flex-col gap-2 px-4 pb-[calc(env(safe-area-inset-bottom,0px)+16px)] pt-3">
        <p className="text-center text-xs text-white/60">{HINT[pattern]} Video stays on this device and is never recorded.</p>
        <button type="button" onClick={() => onUse(reps)} disabled={reps === 0}
          className="min-h-12 rounded-2xl px-4 py-3 text-base font-semibold disabled:opacity-40" style={{ background: '#34d399', color: '#04231a' }} data-testid="rep-use">
          {reps === 0 ? 'Do a rep to start counting' : `Use ${reps} ${reps === 1 ? 'rep' : 'reps'}`}
        </button>
      </div>
    </div>
  )
}
