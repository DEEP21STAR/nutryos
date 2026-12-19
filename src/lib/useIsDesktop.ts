import { useSyncExternalStore } from 'react'

const QUERY = '(min-width: 1024px)' // matches Tailwind's `lg`, which the two-column Today layout uses

function subscribe(cb: () => void): () => void {
  const mq = window.matchMedia?.(QUERY)
  mq?.addEventListener('change', cb)
  return () => mq?.removeEventListener('change', cb)
}

/** True at the desktop (`lg`) breakpoint; follows window resizes. False where matchMedia is missing. */
export function useIsDesktop(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia?.(QUERY).matches ?? false,
    () => false,
  )
}
