import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { Camera } from 'lucide-react'
import { prefersReducedMotion } from '@/lib/utils'

/**
 * NUTRYOS Input Orb — collapsed state. 56px glassmorphic button
 * with a GSAP breathing loop (an idle "it's alive" cue, not CSS keyframes,
 * so it can be killed cleanly and is trivially gated by
 * prefers-reduced-motion). This is the ONLY entry point into Photo mode.
 */
export function InputOrbButton({ onClick }: { onClick: () => void }) {
  const orbRef = useRef<HTMLButtonElement>(null)
  const glowRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const orb = orbRef.current
    const glow = glowRef.current
    if (!orb || !glow || prefersReducedMotion()) return
    const tl = gsap.timeline({ repeat: -1, yoyo: true, defaults: { duration: 1.8, ease: 'sine.inOut' } })
    tl.to(orb, { scale: 1.05 }, 0)
    tl.to(glow, { scale: 1.35, opacity: 0.95 }, 0)
    return () => {
      tl.kill()
    }
  }, [])

  return (
    <div data-tour="orb" className="relative">
      <div
        ref={glowRef}
        aria-hidden
        className="absolute inset-0 rounded-full blur-xl"
        style={{ background: 'var(--glow-ai)', opacity: 0.55 }}
      />
      <button
        ref={orbRef}
        onClick={onClick}
        aria-label="Log a meal"
        className="glass relative grid h-14 w-14 place-items-center rounded-full text-text-primary shadow-[0_0_24px_4px_var(--glow-ai)] transition active:scale-90"
      >
        <Camera size={24} strokeWidth={1.8} aria-hidden />
      </button>
    </div>
  )
}
