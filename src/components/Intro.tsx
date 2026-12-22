import { useState } from 'react'
import { CinematicIntro } from '@/components/CinematicIntro'
import { SplashScreen } from '@/components/SplashScreen'
import { clearIntroRequest, fullIntroRequested, loadIntroStyle } from '@/lib/introStyle'
import { prefersReducedMotion } from '@/lib/utils'

const INTRO_SEEN_KEY = 'nutrios.introSeen.v1'

/** Picks the opening: the film, or the classic one when chosen, when motion is reduced, or when WebGL is missing. */
export function Intro({ onDone }: { onDone: () => void }) {
  const [classic, setClassic] = useState(() => loadIntroStyle() === 'classic' || prefersReducedMotion())
  const [full] = useState(() => {
    try { return fullIntroRequested() || !localStorage.getItem(INTRO_SEEN_KEY) } catch { return true }
  })
  const done = () => {
    clearIntroRequest()
    try { localStorage.setItem(INTRO_SEEN_KEY, '1') } catch { /* storage blocked: the full film plays again next time */ }
    onDone()
  }
  return classic ? <SplashScreen onDone={done} /> : <CinematicIntro full={full} onDone={done} onFail={() => setClassic(true)} />
}
