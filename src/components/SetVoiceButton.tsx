import { useEffect, useRef, useState } from 'react'
import { Mic, Square } from 'lucide-react'
import { prepareAsr, transcribeBlob } from '@/lib/asr/asrClient'

const MAX_MS = 15000
type Phase = 'idle' | 'listening' | 'working'

/**
 * Tap, say a set ("bench press sixty kilos eight reps"), tap again. The recording is turned into text on this
 * device by the same speech model the food voice log uses; nothing is uploaded. The caller decides what the text means.
 */
export function SetVoiceButton({ onText, accent }: { onText: (text: string) => void; accent: string }) {
  const [phase, setPhase] = useState<Phase>('idle')
  const [note, setNote] = useState<string | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const recRef = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => {
    clearTimeout(timer.current)
    streamRef.current?.getTracks().forEach((t) => t.stop())
  }, [])

  async function start() {
    setNote(null)
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { setNote('This browser cannot record audio. Type the set instead.'); return }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      const type = ['audio/webm', 'audio/mp4', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported?.(t))
      const rec = type ? new MediaRecorder(stream, { mimeType: type }) : new MediaRecorder(stream)
      chunks.current = []
      rec.ondataavailable = (e) => { if (e.data.size > 0) chunks.current.push(e.data) }
      rec.onstop = () => { void finish(rec.mimeType) }
      rec.start()
      recRef.current = rec
      setPhase('listening')
      timer.current = setTimeout(stop, MAX_MS)
    } catch (e) {
      setNote(e instanceof Error && e.name === 'NotAllowedError' ? 'Microphone access is blocked. Allow it in the browser, or type the set.' : "Couldn't start the microphone. Type the set instead.")
    }
  }

  function stop() {
    clearTimeout(timer.current)
    if (recRef.current && recRef.current.state !== 'inactive') recRef.current.stop()
  }

  async function finish(mime: string) {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    setPhase('working')
    const blob = new Blob(chunks.current, { type: mime || 'audio/webm' })
    if (blob.size === 0) { setPhase('idle'); setNote("Didn't catch anything. Try again."); return }
    try {
      await prepareAsr()
      const r = await transcribeBlob(blob)
      const text = r.text.trim()
      setPhase('idle')
      if (!text) setNote("Didn't catch anything. Try again.")
      else onText(text)
    } catch {
      setPhase('idle')
      setNote("Couldn't turn that into text on this device. Type the set instead.")
    }
  }

  const listening = phase === 'listening'
  return (
    <div className="flex flex-col items-center gap-1.5" data-testid="set-voice">
      <button
        type="button"
        onClick={listening ? stop : start}
        disabled={phase === 'working'}
        aria-label={listening ? 'Stop and log the set' : 'Say your set'}
        aria-pressed={listening}
        className="flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-body font-semibold disabled:opacity-60"
        style={{
          background: `linear-gradient(135deg, color-mix(in oklab, ${accent} 30%, transparent), color-mix(in oklab, #8b5cf6 22%, transparent))`,
          border: `1px solid color-mix(in oklab, ${accent} 55%, transparent)`,
          color: 'var(--color-text-primary)',
          boxShadow: listening ? `0 0 0 4px color-mix(in oklab, ${accent} 25%, transparent), 0 0 24px color-mix(in oklab, ${accent} 45%, transparent)` : undefined,
        }}
      >
        {listening ? <Square size={18} aria-hidden="true" /> : <Mic size={18} aria-hidden="true" />}
        {phase === 'idle' && 'Say your set'}
        {listening && 'Listening... tap to log'}
        {phase === 'working' && 'Turning your voice into a set...'}
      </button>
      {phase === 'idle' && !note && <p className="text-[11px] text-text-tertiary">Try: "bench press, sixty kilos, eight reps". Stays on this device.</p>}
      {note && <p className="text-xs text-text-secondary" role="status">{note}</p>}
    </div>
  )
}
