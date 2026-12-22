import { useEffect, useId, useMemo, useState } from 'react'
import { Share2 } from 'lucide-react'
import type { Goals, Meal } from '@/lib/types'
import { computeBadges, getNewlyEarnedBadges, type Badge } from '@/lib/achievements'
import { cn } from '@/lib/utils'
import { fireConfetti, fireStreakConfetti, fireBullseyeConfetti } from '@/lib/confetti'
import { hapticCelebrate, hapticTap } from '@/lib/haptics'
import { play } from '@/lib/sounds'
import { loadEffects, useEffects } from '@/lib/effects'
import { MilestoneShareCard } from '@/components/MilestoneShareCard'

/**
 * Achievements/badges (Phase 4) — every badge is computed live from the real `meals` array
 * App.tsx already loads from Supabase, via src/lib/achievements.ts. No invented progress number:
 * a locked badge shows the real current count against the real target (e.g. "4/7 days"), not a
 * decorative bar. See achievements.ts's own header comment for why this is fully client-computed
 * rather than backed by a new Supabase table/column.
 */
const WRAPPED_KEY = 'nutryos.badges.wrapped.v1'
function loadWrapped(): string[] {
  try { const v = JSON.parse(localStorage.getItem(WRAPPED_KEY) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] }
}
function saveWrapped(ids: string[]) {
  try { localStorage.setItem(WRAPPED_KEY, JSON.stringify(ids)) } catch { /* storage blocked: it just will not stay wrapped */ }
}
function celebrate(badges: Badge[]) {
  // One burst however many badges land together (a new phone earns its whole history at once).
  if (badges.some((b) => b.celebration === 'streak')) fireStreakConfetti()
  else if (badges.some((b) => b.celebration === 'bullseye')) fireBullseyeConfetti()
  else fireConfetti()
  hapticCelebrate()
}

export function Achievements({ meals, goals, displayName, historyReady = true }: { meals: Meal[]; goals: Goals; displayName?: string | null; historyReady?: boolean }) {
  const badges = useMemo(() => computeBadges(meals, goals), [meals, goals])
  const earnedCount = badges.filter((b) => b.earned).length
  const magic = useEffects() === 'magic'
  const [wrapped, setWrapped] = useState<string[]>(loadWrapped)
  const [sharingBadge, setSharingBadge] = useState<Badge | null>(null)

  // Fire a celebration exactly once per newly-earned badge (per device — see achievements.ts).
  // Runs after every real meals/goals change, not on every render, via the same dependency array.
  useEffect(() => {
    if (!historyReady) return
    const newly = getNewlyEarnedBadges(badges)
    if (newly.length === 0) return
    // One or two new badges arrive wrapped, to be opened by hand. More than that is an old history on a new phone.
    if (loadEffects() === 'magic' && newly.length <= 2) {
      const ids = [...new Set([...loadWrapped(), ...newly.map((b) => b.id)])]
      saveWrapped(ids)
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setWrapped(ids)
      return
    }
    celebrate(newly)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meals, goals, historyReady])

  return (
    <section className="mt-6 px-4">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="section-head section-head-gold">Achievements</h2>
        <span className="text-caption text-text-tertiary">
          {earnedCount}/{badges.length}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {badges.map((badge) => (
          <BadgeCard
            key={badge.id}
            badge={badge}
            onUnwrap={magic && badge.earned && wrapped.includes(badge.id) ? () => {
              const ids = wrapped.filter((id) => id !== badge.id)
              saveWrapped(ids); setWrapped(ids); celebrate([badge]); play('unwrap')
            } : undefined}
            onShare={
              badge.earned
                ? () => {
                    hapticTap()
                    setSharingBadge(badge)
                  }
                : undefined
            }
          />
        ))}
      </div>

      {sharingBadge && (
        <MilestoneShareCard
          eyebrow="Achievement unlocked"
          headline={sharingBadge.title}
          bigNumber={sharingBadge.progressTarget}
          bigNumberLabel={sharingBadge.description}
          icon={sharingBadge.icon}
          accentColor="#00e5a0"
          name={displayName}
          onClose={() => setSharingBadge(null)}
        />
      )}
    </section>
  )
}

const MEDAL_R = 28
const MEDAL_C = 2 * Math.PI * MEDAL_R

/**
 * One badge as a medallion (2026-12-19 visual pass). The ring is the SAME real progress the old
 * bar showed (progressCurrent / progressTarget), just drawn as an arc around the icon; the real
 * "4/7" count is still printed under it. Earned badges get a full emerald ring, an orbiting
 * spark, a lit card and a slow sheen. All motion is disabled under prefers-reduced-motion (CSS).
 */
function BadgeCard({ badge, onShare, onUnwrap }: { badge: Badge; onShare?: () => void; onUnwrap?: () => void }) {
  const [opened, setOpened] = useState(false)
  const gradId = useId().replace(/:/g, '')
  const pct = badge.earned ? 100 : Math.min(100, (badge.progressCurrent / Math.max(1, badge.progressTarget)) * 100)
  const offset = MEDAL_C * (1 - pct / 100)
  if (onUnwrap) {
    return (
      <button onClick={() => { setOpened(true); onUnwrap() }} className="glass-card ach-card ach-gift relative flex min-h-[176px] flex-col items-center justify-center gap-3 overflow-hidden p-3 text-center">
        <svg viewBox="0 0 64 64" className="h-16 w-16" aria-hidden="true">
          <rect x="10" y="28" width="44" height="28" rx="5" fill="#0d9f8a" /><rect x="7" y="19" width="50" height="13" rx="4" fill="#12c7a2" />
          <path d="M28 19h8v37h-8z" fill="#ffd36b" /><path d="M32 19C22 4 9 11 18 18Q23 21 32 19ZM32 19C42 4 55 11 46 18Q41 21 32 19Z" fill="none" stroke="#ffd36b" strokeWidth="4" strokeLinejoin="round" />
        </svg>
        <span className="text-body font-semibold text-text-primary">New badge</span>
        <span className="text-caption text-text-secondary">Tap to open</span>
      </button>
    )
  }
  return (
    <div
      onClick={onShare}
      role={onShare ? 'button' : undefined}
      className={cn(
        'glass-card ach-card relative flex flex-col items-center gap-1 overflow-hidden p-3 text-center',
        badge.earned ? 'ach-earned' : 'ach-locked',
        onShare && 'cursor-pointer active:scale-95',
        opened && 'ach-opened',
      )}
    >
      {onShare && (
        <span className="absolute right-1.5 top-1.5 z-10 text-xs text-accent-health" aria-hidden>
          <Share2 size={12} />
        </span>
      )}
      <div className="ach-medal" aria-hidden>
        <svg viewBox="0 0 64 64">
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={badge.earned ? '#00e5a0' : '#8b5cf6'} />
              <stop offset="100%" stopColor={badge.earned ? '#10d8ff' : '#c040ff'} />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r={MEDAL_R} fill="none" stroke="rgb(255 255 255 / 0.09)" strokeWidth="4" />
          {pct > 0 && (
            <circle
              className="ach-ring"
              cx="32"
              cy="32"
              r={MEDAL_R}
              fill="none"
              stroke={`url(#${gradId})`}
              strokeWidth="4"
              strokeLinecap="round"
              style={{ ['--ach-c' as string]: MEDAL_C, ['--ach-off' as string]: offset }}
            />
          )}
          {badge.earned && (
            <g className="ach-orbit">
              <circle cx={32 + MEDAL_R} cy="32" r="2.6" fill="#ffffff" />
            </g>
          )}
        </svg>
        <span className="ach-icon">
          <span>{badge.icon}</span>
        </span>
      </div>
      <span className="text-caption font-semibold text-text-primary">{badge.title}</span>
      <span className="text-caption leading-tight text-text-tertiary">{badge.description}</span>
      {badge.earned ? (
        <span className="mt-1 text-caption text-accent-health">
          ✓ Earned{badge.earnedOn ? ` · ${new Date(`${badge.earnedOn}T12:00:00`).toLocaleDateString('en-NZ', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}
        </span>
      ) : (
        <span className="mt-1 block text-caption font-semibold text-text-tertiary">
          {badge.progressCurrent}/{badge.progressTarget}
        </span>
      )}
    </div>
  )
}
