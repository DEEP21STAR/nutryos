import { useEffect, useState } from 'react'
import { Coffee } from 'lucide-react'
import { afterDismiss, afterSupport, readSupportMemory, supportPrompt, type SupportMemory } from '@/lib/supportPrompt'

const KEY = 'nutryos:support:v1'
const DAYS_KEY = 'nutryos:active-days:v1'
/** The one shared Buy Me a Coffee page every Whetū dashboard uses (same link as Settings). */
const COFFEE_URL = 'https://buymeacoffee.com/nutryos'

const pad = (n: number) => String(n).padStart(2, '0')
const localIso = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const load = (): SupportMemory => { try { return readSupportMemory(localStorage.getItem(KEY)) } catch { return readSupportMemory(null) } }
const save = (m: SupportMemory) => { try { localStorage.setItem(KEY, JSON.stringify(m)) } catch { /* private window: it simply asks again next time */ } }
const loadDays = (): string[] => { try { const v = JSON.parse(localStorage.getItem(DAYS_KEY) || '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x)).slice(-60) : [] } catch { return [] } }

/**
 * A gentle, once-in-a-while thank-you ask on the Today screen. It only appears after the first week and once meals have been logged on
 * 5+ different days, and never more often than the rules in lib/supportPrompt.ts. Everything stays on this device.
 */
export function SupportNudge({ todaysMealCount }: { todaysMealCount: number }) {
  const today = localIso()
  const [memory, setMemory] = useState<SupportMemory>(load)
  const [days, setDays] = useState<string[]>(loadDays)

  useEffect(() => { if (!memory.firstSeen) { const m = { ...memory, firstSeen: today }; setMemory(m); save(m) } }, [memory, today])
  // a "day of use" = a day on which at least one meal was logged (counted on this device only)
  useEffect(() => {
    if (todaysMealCount > 0 && !days.includes(today)) { const next = [...days, today].slice(-60); setDays(next); try { localStorage.setItem(DAYS_KEY, JSON.stringify(next)) } catch { /* ignore */ } }
  }, [todaysMealCount, days, today])

  if (!supportPrompt({ todayIso: today, memory, activeDays: days.length })) return null
  return (
    <section aria-label="Support NUTRYOS" data-testid="support-nudge" className="glass mx-4 mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl py-1 pl-4 pr-2">
      <p className="flex min-w-0 flex-1 basis-56 items-start gap-2 py-2 text-caption leading-snug text-text-secondary">
        <Coffee className="mt-0.5 h-4 w-4 shrink-0 text-accent-energy" aria-hidden="true" />
        <span>If NUTRYOS has made eating well a little easier, a coffee pays for the hosting and AI that keep it running. No pressure.</span>
      </p>
      <span className="flex items-center">
        <a
          href={COFFEE_URL} target="_blank" rel="noopener noreferrer" aria-label="Buy me a coffee (opens in a new tab)"
          onClick={() => { const m = afterSupport(memory, today); setMemory(m); save(m) }}
          className="inline-flex min-h-11 items-center rounded-full px-3 text-caption font-semibold text-accent-energy"
        >
          Buy me a coffee
        </a>
        <button type="button" aria-label="Not now" onClick={() => { const m = afterDismiss(memory, today); setMemory(m); save(m) }} className="min-h-11 rounded-full px-3 text-caption text-text-tertiary">
          Not now
        </button>
      </span>
    </section>
  )
}
