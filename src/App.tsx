import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { InputOrbButton } from '@/components/InputOrbButton'
import { CaptureSheet, type PhotoConsent } from '@/components/CaptureSheet'
import { CloudAiConsentSheet } from '@/components/CloudAiConsentSheet'
import { StreakPlant } from '@/components/StreakPlant'
import { DayRing } from '@/components/DayRing'
import { isLoggedOn, mergeMeals, whatNextLine } from '@/lib/stats'
import { HealthyScoreGauge } from '@/components/HealthyScoreGauge'
import { StreakBanner } from '@/components/StreakBanner'
import { WaterTracker } from '@/components/WaterTracker'
import { HabitStreaks } from '@/components/HabitStreaks'
import { RecentMeals } from '@/components/RecentMeals'
import { MyFoodsChips } from '@/components/MyFoodsChips'
import { recordLoggedItems } from '@/lib/myFoods'
import { WorkoutTracker } from '@/components/WorkoutTracker'
import { StrengthLog } from '@/components/StrengthLog'
import { MealTimeline } from '@/components/MealTimeline'
import { SupportNudge } from '@/components/SupportNudge'
import { DisplayPush } from '@/components/DisplayLinkSection'
import { TipsTicker } from '@/components/TipsTicker'
import { Achievements } from '@/components/Achievements'
import { SectionEyebrow } from '@/components/SectionEyebrow'
import { TodayGlance } from '@/components/TodayGlance'
import { TodayWorkoutStrip } from '@/components/TodayWorkoutStrip'
import { startGymSync } from '@/lib/gymSync'
import { useIsDesktop } from '@/lib/useIsDesktop'
import { TabBar, type TabKey } from '@/components/TabBar'
import { WhetuFooter } from '@/components/WhetuFooter'
import { Intro } from '@/components/Intro'
import { PLAY_INTRO_EVENT } from '@/lib/introStyle'
import { SettingsMenuButton } from '@/components/SettingsMenuButton'
import { CoachmarkTour } from '@/components/CoachmarkTour'
import { HelpCarousel } from '@/components/HelpCarousel'
import { hasSeenTour, markTourSeen } from '@/lib/guidance'

// Code-split the heavy, not-always-visible screens — these five are the largest files in the
// app after App.tsx itself, and were previously all precached into the main bundle even though
// most sessions never open Settings, Together mode, or Progress photos. Named exports (not
// default), so each needs the .then() unwrap — React.lazy only accepts a `{ default }` shape.
const WeeklyReviewCard = lazy(() => import('@/components/WeeklyReviewCard').then((m) => ({ default: m.WeeklyReviewCard })))
const TrainingTab = lazy(() => import('@/components/TrainingTab').then((m) => ({ default: m.TrainingTab })))
const TrendsHistory = lazy(() => import('@/components/TrendsHistory').then((m) => ({ default: m.TrendsHistory })))
const VoiceCapture = lazy(() => import('@/components/VoiceCapture').then((m) => ({ default: m.VoiceCapture })))
const TogetherMode = lazy(() => import('@/components/TogetherMode').then((m) => ({ default: m.TogetherMode })))
const ProgressPhotos = lazy(() => import('@/components/ProgressPhotos').then((m) => ({ default: m.ProgressPhotos })))
const SettingsPanel = lazy(() => import('@/components/SettingsPanel').then((m) => ({ default: m.SettingsPanel })))


// The logging screens are fetched just after start-up (see preloadLogging), so tapping the camera is still instant.
const loadCamera = () => import('@/components/CameraCapture')
const loadMenu = () => import('@/components/MenuCapture')
const loadBarcode = () => import('@/components/BarcodeCapture')
const loadConfirm = () => import('@/components/ConfirmLog')
const CameraCapture = lazy(() => loadCamera().then((m) => ({ default: m.CameraCapture })))
const MenuCapture = lazy(() => loadMenu().then((m) => ({ default: m.MenuCapture })))
const BarcodeCapture = lazy(() => loadBarcode().then((m) => ({ default: m.BarcodeCapture })))
const ConfirmLog = lazy(() => loadConfirm().then((m) => ({ default: m.ConfirmLog })))
const OnboardingWizard = lazy(() => import('@/components/OnboardingWizard').then((m) => ({ default: m.OnboardingWizard })))
const preloadLogging = () => { for (const load of [loadConfirm, loadCamera, loadBarcode, loadMenu]) load().catch(() => { /* retried when the screen opens */ }) }

/** Minimal, theme-matched placeholder while a lazy screen's chunk downloads. */
function ScreenFallback() {
  return (
    <div className="flex flex-1 items-center justify-center py-16">
      <div
        className="h-8 w-8 animate-spin rounded-full border-2 border-white/10"
        style={{ borderTopColor: 'var(--color-accent-health)' }}
      />
    </div>
  )
}
import { useRegisterSW } from 'virtual:pwa-register/react'
import { getStoredTheme, applyTheme, type Theme } from '@/lib/theme'
import { getStoredAccentColor, applyAccentColor, type AccentColor } from '@/lib/accentColor'
import { identifyFoodViaOllama } from '@/lib/ollamaVision'
import { identifyFoodOnDevice, isWebGPUAvailable, type OnDeviceProgress } from '@/lib/onDeviceVision'
import { resizeImage } from '@/lib/imageResize'
import { resolveIdentifiedItems } from '@/lib/resolveFoodItems'
import { analysePlateViaCloud, type PlateItem } from '@/lib/photoAnalysis'
import { getCloudAiOptIn, setCloudAiOptIn } from '@/lib/cloudAi'
import { parseFoodTextPrivate } from '@/lib/privateTextParser'
import { applyFixOps, planFix } from '@/lib/fixIt'
import { loadCuratedFoods } from '@/lib/curatedFoods'
import { fireConfetti } from '@/lib/confetti'
import { landingDelay, loadEffects, useEffects } from '@/lib/effects'
import { play } from '@/lib/sounds'
import { playMealLight } from '@/lib/mealLight'
import { prefersReducedMotion } from '@/lib/utils'
import { playScanSuccessPing } from '@/lib/chime'
import { hapticSuccess, hapticCelebrate } from '@/lib/haptics'
import { ensureAuthenticated } from '@/lib/auth'
import { insertMeal, listMealsSince, listTodayMeals, subscribeToMeals } from '@/lib/mealsRepo'
import { listWeightLogsSince, type WeightLog } from '@/lib/weightRepo'
import { localWeightsSince, mergeWeights } from '@/lib/weightLocal'
import { fetchGoals, saveGoals } from '@/lib/goalsRepo'
import { fetchAvatarUrl, fetchDisplayName, saveDisplayName } from '@/lib/avatarRepo'
import { setCachedDisplayName } from '@/lib/displayNameCache'
import { sumMacros, DEFAULT_GOALS, type FoodItem, type Goals, type Meal } from '@/lib/types'
import { uid } from '@/lib/utils'
import type { RealtimeChannel } from '@supabase/supabase-js'

type Stage = 'idle' | 'mode-select' | 'camera' | 'photo-consent' | 'voice' | 'menu' | 'barcode' | 'identifying' | 'confirm' | 'logging'

/**
 * Core loop, now backed by the real, live Supabase project
 * (ddbybgmysfvsxhadudne) — camera capture -> Ollama vision ID -> Open Food
 * Facts macro lookup -> editable confirm -> real Supabase Storage upload +
 * table insert -> ring fills + timeline updates (via a real Postgres
 * realtime subscription, not local-only state). Trends/History/Profile
 * screens and the cinematic/intelligence layer are still deliberately not
 * built — this round only replaced the mock data layer with real calls.
 */
/** Plain words for a meal that did not save. */
function saveProblem(err: unknown): string {
  const why = err === null || !navigator.onLine || /fetch|network|load failed/i.test(err instanceof Error ? err.message : '') ? 'No connection, so this was not saved.' : 'This could not be saved just now.'
  return `${why} Your meal is still here: try again in a moment.`
}

export default function App() {
  const effects = useEffects()
  const [activeTab, setActiveTab] = useState<TabKey>('today')
  // On-device fallback progress (model download %, "running on-device", etc.) — shown on the
  // identifying overlay only while that path is actually in use, so the common Ollama-reachable
  // case never sees an unnecessary extra line.
  const [identifyingDetail, setIdentifyingDetail] = useState<string | null>(null)
  const [stage, setStage] = useState<Stage>('idle')
  const [typeFirst, setTypeFirst] = useState(false)
  // Phase 4 capture sheet: the note typed/said with a photo, the privacy choice made on the sheet (so the
  // live-viewfinder path knows it), a photo waiting for the consent sheet (entry points that skip the
  // capture sheet, e.g. the PWA shortcut), and what the note changed / could not change on the result.
  const captureCtx = useRef<{ note: string; consent: PhotoConsent | undefined }>({ note: '', consent: undefined })
  const [pendingPhoto, setPendingPhoto] = useState<{ blob: Blob; note: string } | null>(null)
  const [voiceSeed, setVoiceSeed] = useState('')
  const [draftNoteChanges, setDraftNoteChanges] = useState<string[]>([])
  const [draftFixSeed, setDraftFixSeed] = useState('')
  // A meal that could not be saved goes back to the confirm screen with this message, nothing lost.
  const [saveError, setSaveError] = useState<string | null>(null)
  const saveFailed = useRef(false)
  // One place to react to "identification finished, food recognized" rather than duplicating a
  // sound/haptic call at every one of handleCapture's several setStage('confirm') exit points
  // (Ollama success, Gemini success, on-device success, on-device skipped) — this fires exactly
  // once per transition into 'confirm', regardless of which path got there.
  useEffect(() => {
    if (stage === 'confirm' && !saveFailed.current) {
      playScanSuccessPing()
      hapticSuccess()
    }
  }, [stage])
  // The photo note's results belong to one confirm screen only.
  useEffect(() => {
    if (stage === 'idle') {
      setDraftNoteChanges([])
      setDraftFixSeed('')
    }
  }, [stage])
  const [capturedPhoto, setCapturedPhoto] = useState<{ blob: Blob; dataUrl: string } | null>(null)
  const [draftItems, setDraftItems] = useState<FoodItem[]>([])
  // Menu-mode entries carry these into ConfirmLog as pre-filled defaults (still fully editable
  // there — see ConfirmLog's own Eating Out toggle, which is available on every path, not just
  // menu-mode). Reset alongside draftItems/capturedPhoto in every path that leaves 'confirm'.
  const [draftIsEatingOut, setDraftIsEatingOut] = useState(false)
  const [draftRestaurantName, setDraftRestaurantName] = useState('')
  // Only meaningfully distinguishes 'voice' vs 'barcode' -- both are the no-photo cases
  // ConfirmLog needs to tell apart (see ConfirmLog.tsx's own logSource prop comment). Photo/menu
  // paths always carry a real photo, so this is never consulted for those.
  const [draftLogSource, setDraftLogSource] = useState<'voice' | 'typed' | 'barcode' | 'repeat'>('voice')
  const [meals, setMeals] = useState<Meal[]>([])
  // Every meal ever logged, for badges, streaks and tips (null = not loaded yet). `meals` stays today only.
  const [history, setHistory] = useState<Meal[] | null>(null)
  const allMeals = useMemo(() => mergeMeals(history ?? [], meals), [history, meals])
  const [caloriesBurned, setCaloriesBurned] = useState(0)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [authError, setAuthError] = useState<string | null>(null)
  const [showSplash, setShowSplash] = useState(true)
  // Settings' "Play it now": back to the top of Today, so the film can land on the real ring
  useEffect(() => {
    const play = () => { setShowSettings(false); setActiveTab('today'); window.scrollTo(0, 0); setShowSplash(true) }
    window.addEventListener(PLAY_INTRO_EVENT, play)
    return () => window.removeEventListener(PLAY_INTRO_EVENT, play)
  }, [])
  const isDesktop = useIsDesktop()
  // null = still loading (or genuinely not onboarded yet); DEFAULT_GOALS is only ever used as a
  // placeholder while this resolves, never persisted or shown as if it were the real target.
  const [goals, setGoals] = useState<Goals | null>(null)
  const [needsOnboarding, setNeedsOnboarding] = useState(false)
  const quickSaving = useRef(false)
  // One id per meal, kept across retries, so a save whose reply was lost is never stored twice.
  const draftMealId = useRef<string | null>(null)
  const failedQuick = useRef<{ key: string; id: string; at: number } | null>(null)
  const [planEdit, setPlanEdit] = useState<{ latestWeightKg: number | null } | null>(null)
  const [theme, setTheme] = useState<Theme>('dark')
  const [accentColor, setAccentColor] = useState<AccentColor>('emerald')
  const [showSettings, setShowSettings] = useState(false)
  const [showTour, setShowTour] = useState(false)
  const [showHelp, setShowHelp] = useState(false)
  const endTour = useCallback(() => {
    markTourSeen()
    setShowTour(false)
  }, [])
  // First-run tour: starts once, only on a settled Today screen (past splash and onboarding, no
  // capture flow or Settings open) and never again after it has been seen or skipped.
  useEffect(() => {
    if (showTour || showHelp || showSplash || needsOnboarding || planEdit || !goals) return
    if (stage !== 'idle' || showSettings || activeTab !== 'today') return
    if (!hasSeenTour()) setShowTour(true)
  }, [showTour, showHelp, showSplash, needsOnboarding, planEdit, goals, stage, showSettings, activeTab])
  // Logging always wins: if the user opens the log flow mid-tour, the tour ends.
  useEffect(() => {
    if (showTour && stage !== 'idle') endTour()
  }, [showTour, stage, endTour])
  const [swRegistration, setSwRegistration] = useState<ServiceWorkerRegistration | undefined>(undefined)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [displayName, setDisplayName] = useState<string | null>(null)
  // Single point of truth for keeping the splash's instant-read localStorage cache in sync with
  // React state, wherever the name actually changes (bootstrap fetch, onboarding, Settings rename)
  // -- see displayNameCache.ts for why the cache exists at all.
  const updateDisplayName = useCallback((name: string | null) => {
    setDisplayName(name)
    setCachedDisplayName(name)
  }, [])

  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      setSwRegistration(registration)
    },
  })

  // Previously the only way a new build ever reached an already-installed PWA was Settings ->
  // "Check for Updates", tapped manually. Real gap found 2026-09-20: a shipped change (the splash
  // tagline chrome effect) was live on the server all along, but Deep's installed app kept
  // rendering yesterday's cached shell because nothing ever re-checked github.io's sw.js (served
  // with a 10-minute HTTP cache) after the initial install. Re-check on every foreground, not just
  // on cold load, so a backgrounded/reopened PWA self-heals instead of silently going stale.
  useEffect(() => {
    if (!swRegistration) return
    const checkForUpdate = () => swRegistration.update()
    const id = setInterval(checkForUpdate, 5 * 60 * 1000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') checkForUpdate()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [swRegistration])

  // Apply a found update automatically rather than waiting for a manual Settings tap — but not
  // mid-capture, where a reload would drop an in-progress photo/voice/meal action. Re-evaluates
  // every time `stage` changes, so it applies the moment the user lands back on a safe stage.
  useEffect(() => {
    if (!needRefresh) return
    const UNSAFE_STAGES: Stage[] = ['camera', 'photo-consent', 'voice', 'identifying', 'logging']
    if (!UNSAFE_STAGES.includes(stage)) {
      updateServiceWorker(true)
    }
  }, [needRefresh, stage, updateServiceWorker])

  // Theme is a user preference, not app data — apply the stored choice once on mount, same
  // pattern as any other localStorage-backed setting (independent of the Supabase auth bootstrap
  // below, since it has to work identically for a brand-new user who hasn't onboarded yet).
  useEffect(() => {
    const stored = getStoredTheme()
    applyTheme(stored)
    setTheme(stored)
    setAccentColor(getStoredAccentColor())
    applyAccentColor(getStoredAccentColor())
  }, [])

  // PWA shortcut deep link ("Log a meal" on the home-screen icon's long-press menu, see
  // vite.config.ts's manifest.shortcuts) — only fires once goals have actually resolved (an
  // onboarded user), not mid-splash/onboarding, and strips the param so a later reload doesn't
  // keep reopening the camera.
  useEffect(() => {
    if (!goals) return
    const params = new URLSearchParams(window.location.search)
    const action = params.get('action')
    if (action === 'log-meal' || action === 'log-voice') {
      if (action === 'log-meal') setStage('camera')
      else { setTypeFirst(false); setVoiceSeed(''); setStage('voice') } // the "Say a meal" home-screen shortcut
      params.delete('action')
      const next = `${window.location.pathname}${params.toString() ? `?${params}` : ''}`
      window.history.replaceState({}, '', next)
    }
  }, [goals])

  async function handleCheckForUpdates(): Promise<boolean> {
    if (!swRegistration) return false
    const before = swRegistration.waiting
    await swRegistration.update()
    // A genuinely new SW starts installing asynchronously after update() resolves; give it a
    // moment rather than reading swRegistration.waiting synchronously, which would always be
    // whatever was already there (or nothing) before the update check had a chance to run.
    await new Promise((r) => setTimeout(r, 1000))
    return swRegistration.waiting !== before && swRegistration.waiting != null
  }

  // Bootstrap: real Supabase anonymous auth + real meals load + real
  // realtime subscription for cross-device sync. No mock data anywhere in
  // Gym data: merge with the cloud copy and keep it backed up (no-op with a plain note until the gym_state table exists).
  useEffect(() => {
    if (!userId) return
    return startGymSync(userId)
  }, [userId])

  // this path.
  useEffect(() => {
    let channel: RealtimeChannel | null = null
    let cancelled = false

    async function runBootstrap() {
      const user = await ensureAuthenticated()
      if (cancelled) return
      setUserId(user.id)

      const today = await listTodayMeals(user.id)
      if (cancelled) return
      setMeals(today)

      channel = subscribeToMeals(user.id, (meal) => {
        setMeals((prev) => (prev.some((m) => m.id === meal.id) ? prev : [...prev, meal]))
      })

      // The `goals` table has existed since the very first migration, but nothing ever read
      // or wrote it until the onboarding wizard — every screen used DEFAULT_GOALS regardless
      // of who was using the app. A missing row means this user genuinely hasn't onboarded yet.
      const savedGoals = await fetchGoals(user.id)
      if (cancelled) return
      if (savedGoals) {
        setGoals(savedGoals)
      } else {
        setNeedsOnboarding(true)
      }

      const savedAvatar = await fetchAvatarUrl(user.id)
      if (cancelled) return
      setAvatarUrl(savedAvatar)

      const savedName = await fetchDisplayName(user.id)
      if (cancelled) return
      updateDisplayName(savedName)
    }

    // A single transient failure here (a brief network blip, or a genuinely-observed Supabase
    // auth clock-skew edge case — "JWT issued at future" on a freshly-minted anonymous token)
    // used to abort the entire bootstrap permanently: needsOnboarding stayed false, goals stayed
    // null, and the user was stranded on a default-goals dashboard with just an error banner and
    // no way back short of knowing to manually reload. One retry after a short delay recovers
    // from exactly this kind of blip without needing the user to do anything.
    async function bootstrap() {
      setAuthError(null)
      try {
        await runBootstrap()
      } catch {
        if (cancelled) return
        await new Promise((r) => setTimeout(r, 1000))
        if (cancelled) return
        try {
          await runBootstrap()
        } catch (err) {
          if (!cancelled) {
            // Developer detail goes to the console; end users get a plain, calm message.
            console.warn('[nutryos] sign-in failed:', err)
            setAuthError("Can't reach the cloud right now.")
          }
        }
      }
    }
    bootstrap()

    return () => {
      cancelled = true
      channel?.unsubscribe()
    }
  }, [])

  // A new day while the app stays open (or is reopened from the background): yesterday's food must not count as today's.
  useEffect(() => {
    if (!userId) return
    let day = new Date().toDateString()
    const check = () => {
      const now = new Date()
      if (document.visibilityState !== 'visible' || now.toDateString() === day) return
      day = now.toDateString()
      setMeals((prev) => prev.filter((m) => isLoggedOn(m, now)))
      window.dispatchEvent(new Event('nutryos:workouts-changed'))
      window.dispatchEvent(new Event('nutrios-water'))
      listTodayMeals(userId)
        .then((today) => setMeals((prev) => [...today, ...prev.filter((m) => isLoggedOn(m, now) && !today.some((t) => t.id === m.id))]))
        .catch(() => { /* offline: the old day is already cleared, and new meals still add up */ })
    }
    const id = setInterval(check, 30_000)
    document.addEventListener('visibilitychange', check)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', check) }
  }, [userId])

  useEffect(() => {
    const id = setTimeout(preloadLogging, 1500)
    return () => clearTimeout(id)
  }, [])

  // Load the full history once signed in; if that fails, try again when another tab is opened.
  const historyLoaded = history !== null
  useEffect(() => {
    if (!userId || historyLoaded) return
    let alive = true
    listMealsSince(userId, new Date(0).toISOString())
      .then((all) => { if (alive) setHistory(all) })
      .catch(() => { /* offline: badges show what is known and nothing is shared */ })
    return () => { alive = false }
  }, [userId, historyLoaded, activeTab])
  // Keep newly logged meals in the history, so they survive `meals` being cleared at midnight.
  useEffect(() => {
    setHistory((h) => (h ? mergeMeals(h, meals) : h))
  }, [meals])

  const totals = sumMacros(meals.flatMap((m) => m.items))

  /**
   * Photo path (Phase 4). The privacy choice (`consent`) comes from the capture sheet; an entry point
   * that skipped it (PWA shortcut) gets the consent sheet first. Without consent ("Stay private") the
   * photo goes nowhere: the note, if any, is read by the private parser and the user finishes by hand.
   * With consent the plate is split into separate items plus an added-fats line by the shared service.
   * A note the service did not use itself is applied here as a first Fix-it pass, shown on the result.
   */
  async function handleCapture(blob: Blob, note = '', consent?: PhotoConsent) {
    const dataUrl = await blobToDataUrl(blob)
    setCapturedPhoto({ blob, dataUrl })
    setDraftIsEatingOut(false)
    setDraftRestaurantName('')
    setDraftNoteChanges([])
    setDraftFixSeed('')
    setStatusMessage(null)
    setIdentifyingDetail(null)
    const choice: PhotoConsent | undefined = consent ?? (getCloudAiOptIn() ? 'always' : undefined)
    if (!choice) {
      setPendingPhoto({ blob, note })
      setStage('photo-consent')
      return
    }
    await runPhoto(blob, note, choice)
  }

  async function onPhotoConsent(choice: PhotoConsent) {
    const pending = pendingPhoto
    setPendingPhoto(null)
    if (!pending) {
      setStage('idle')
      return
    }
    if (choice === 'always') setCloudAiOptIn(true)
    await runPhoto(pending.blob, pending.note, choice)
  }

  async function runPhoto(blob: Blob, note: string, choice: PhotoConsent) {
    setStage('identifying')
    const allowed = choice !== 'private'
    const failures: string[] = []
    let plate: PlateItem[] | null = null
    let noteApplied = false
    let via = ''

    // Resize before sending to any vision model (confirmed live: cuts inference time ~5.7x on this
    // hardware, and an unresized photo has previously blown a model's context window entirely).
    const resizedForVision = await resizeImage(blob, 640)

    // Own Ollama server: contacted only when the user configured a URL in Settings, so it is the
    // user's own machine, not a third party, and needs no consent.
    try {
      const { items, endpointUsed } = await identifyFoodViaOllama(resizedForVision)
      plate = items.map((it) => ({ ...it, kind: 'food' as const }))
      via = `Identified via ${endpointUsed}`
    } catch (ollamaErr) {
      failures.push(`Ollama: ${ollamaErr instanceof Error ? ollamaErr.message : 'failed'}`)
    }

    // Shared cloud AI (edge function): ONLY after the user's consent (Allow once / Always).
    if (!plate && allowed) {
      try {
        setIdentifyingDetail('Asking the shared vision service…')
        const result = await analysePlateViaCloud(await resizeImage(blob, 1024), note)
        plate = result.items
        noteApplied = result.noteApplied
        via = 'Identified via shared vision service'
      } catch (geminiErr) {
        failures.push(`Shared vision service: ${geminiErr instanceof Error ? geminiErr.message : 'failed'}`)
      }
    }

    // On-device model: a further fallback, also only for users who allowed photo scan.
    if (!plate && allowed && isWebGPUAvailable()) {
      try {
        setIdentifyingDetail('Starting on-device model (first time: one download, then instant)…')
        const items = await identifyFoodOnDevice(resizedForVision, (p: OnDeviceProgress) => {
          if (p.status === 'progress' && typeof p.progress === 'number') {
            setIdentifyingDetail(`Downloading on-device model… ${Math.round(p.progress)}%`)
          } else if (p.status === 'ready' || p.status === 'done') {
            setIdentifyingDetail('Running on-device…')
          }
        })
        plate = items.map((it) => ({ ...it, kind: 'food' as const }))
        via = 'Identified on-device (offline)'
      } catch (onDeviceErr) {
        failures.push(`On-device: ${onDeviceErr instanceof Error ? onDeviceErr.message : 'failed'}`)
      }
    }
    setIdentifyingDetail(null)

    try {
      if (plate && plate.length > 0) {
        const resolved = await resolveIdentifiedItems(plate.map((p) => ({ name: p.name, estimatedGrams: p.estimatedGrams })))
        let items = resolved.map((r, i) => (plate![i].kind === 'added-fat' ? { ...r, role: 'added-fat' as const } : r))
        let changes: string[] = []
        let seed = ''
        if (note.trim() && !noteApplied) {
          const foods = await loadCuratedFoods()
          const fixPlan = planFix(note, items, foods)
          if (fixPlan.ops.length > 0) {
            const applied = await applyFixOps(items, fixPlan.ops)
            items = applied.items
            changes = applied.changes
          }
          seed = [...fixPlan.unhandled, ...(fixPlan.ask ? [fixPlan.ask.clause] : [])].join(', ')
        }
        setDraftNoteChanges(changes)
        setDraftFixSeed(seed)
        setStatusMessage(via)
        setDraftItems(items)
        setStage('confirm')
        return
      }
    } catch (err) {
      failures.push(`Lookup: ${err instanceof Error ? err.message : 'failed'}`)
    }

    // Manual path: never a silent 0, never a dead end. With a note, the private parser reads it.
    let manual: Awaited<ReturnType<typeof resolveIdentifiedItems>> = []
    if (note.trim()) {
      try {
        const parsed = await parseFoodTextPrivate(note)
        manual = await resolveIdentifiedItems(parsed.map((p) => ({ name: p.name, estimatedGrams: p.estimatedGrams, said: p.partialOf })))
      } catch {
        manual = []
      }
    }
    setDraftItems(manual)
    setStatusMessage(
      allowed
        ? failures.length > 0
          ? `${failures.join(' | ')}${isWebGPUAvailable() ? '' : ' | On-device: skipped, this browser has no WebGPU.'}`
          : 'The photo was not read.'
        : 'Photo scan is off because you chose to stay private, so the photo stayed on this phone. Add what is on the plate below, or allow photo scan next time.',
    )
    setStage('confirm') // still let the user log manually
  }

  /**
   * Voice path's final step, run once VoiceCapture has a resolved item list
   * (either straight from the AI's first pass, or after it asked one or more
   * clarifying follow-up questions). No photo exists for a voice-logged meal
   * — capturedPhoto stays null, which ConfirmLog and the logging overlay
   * both render around rather than require.
   */
  function handleVoiceResolved(items: FoodItem[]) {
    setCapturedPhoto(null)
    setDraftItems(items)
    setDraftIsEatingOut(false)
    setDraftRestaurantName('')
    setDraftLogSource(typeFirst ? 'typed' : 'voice')
    setStage('confirm')
  }

  /** Same shape as handleVoiceResolved -- a barcode scan resolves straight to a real FoodItem
   * with no AI/identifying step involved (see BarcodeCapture.tsx), so it goes straight to confirm
   * the same way. */
  function handleBarcodeResolved(items: FoodItem[]) {
    setCapturedPhoto(null)
    setDraftItems(items)
    setDraftIsEatingOut(false)
    setDraftRestaurantName('')
    setDraftLogSource('barcode')
    setStage('confirm')
  }

  /** RecentMeals.tsx's long-press path -- re-log a past meal but land on the confirm screen
   * first so portion/items can actually be adjusted, rather than blindly repeating whatever was
   * logged last time. */
  function handleRepeatForEdit(items: FoodItem[]) {
    setCapturedPhoto(null)
    setDraftItems(items.map((it) => ({ ...it, id: uid() })))
    setDraftIsEatingOut(false)
    setDraftRestaurantName('')
    setDraftLogSource('repeat')
    setStage('confirm')
  }

  /** RecentMeals.tsx's tap path -- genuinely one-tap re-log, no confirm screen, matching the
   * explicit "effortless" priority for a meal someone's already logged (and edited/confirmed)
   * before. Same real insert + state-update + celebration as handleConfirm, just skipping the
   * confirm screen this one time since there's nothing new to confirm. */
  /** The finish of every logged meal: the seal and its light, or the original confetti. Called before the totals change. */
  function celebrateMeal(meal: Meal) {
    if (loadEffects() === 'classic' || prefersReducedMotion()) { fireConfetti(); hapticCelebrate(); return }
    if (activeTab === 'today') window.scrollTo({ top: 0, behavior: 'smooth' }) // so the ring is there to receive it
    playMealLight(sumMacros(meal.items), () => { hapticCelebrate(); play('seal'); play('land', landingDelay()) })
  }

  async function handleQuickLog(items: FoodItem[]) {
    if (!userId) {
      setStatusMessage('Not signed in to Supabase yet — cannot log this meal.')
      return
    }
    if (quickSaving.current) return // a double tap while the first is still saving is one meal
    quickSaving.current = true
    const key = items.map((i) => `${i.name}|${i.estimatedGrams}`).join()
    const f = failedQuick.current
    const id = f && f.key === key && Date.now() - f.at < 10 * 60_000 ? f.id : uid()
    try {
      const savedMeal = await insertMeal(userId, null, items.map((it) => ({ ...it, id: uid() })), { id })
      failedQuick.current = null
      setStatusMessage(null)
      recordLoggedItems(items)
      celebrateMeal(savedMeal)
      setMeals((prev) => (prev.some((m) => m.id === savedMeal.id) ? prev.map((m) => (m.id === savedMeal.id ? savedMeal : m)) : [...prev, savedMeal]))
    } catch (err) {
      failedQuick.current = { key, id, at: Date.now() }
      setStatusMessage(/fetch|network|load failed/i.test(err instanceof Error ? err.message : '') ? 'No connection, so that meal was not saved. Please try again.' : 'That meal could not be saved. Please try again.')
      window.scrollTo({ top: 0, behavior: 'smooth' }) // the message sits at the top of the page
    } finally {
      quickSaving.current = false
    }
  }

  /**
   * Menu path's final step (Phase 3, Restaurant/Takeaway Mode), run once MenuCapture has
   * resolved the user's confirmed dish selection through Open Food Facts. `meta.photo` is
   * whichever photo MenuCapture decided to keep — the plate photo if the user added one,
   * otherwise the menu photo itself (see MenuCapture.tsx's own header comment for why this app
   * keeps exactly one photo per meal rather than two). Eating Out defaults to ON here since the
   * whole point of this entry point is a restaurant/takeaway meal — still just a default, fully
   * togglable in ConfirmLog like every other path.
   */
  function handleMenuResolved(
    items: FoodItem[],
    meta: { restaurantName: string; photo: { blob: Blob; dataUrl: string } | null },
  ) {
    setCapturedPhoto(meta.photo)
    setDraftItems(items)
    setDraftIsEatingOut(true)
    setDraftRestaurantName(meta.restaurantName)
    setStage('confirm')
  }

  async function handleConfirm(draft: Meal) {
    if (!userId) {
      setSaveError(saveProblem(null))
      return
    }
    setSaveError(null)
    setStage('logging')
    draftMealId.current ??= uid()
    try {
      const savedMeal = await insertMeal(userId, capturedPhoto?.blob ?? null, draft.items, {
        id: draftMealId.current,
        isEatingOut: draft.isEatingOut,
        restaurantName: draft.restaurantName,
      })
      recordLoggedItems(draft.items)
      celebrateMeal(savedMeal)
      setMeals((prev) => (prev.some((m) => m.id === savedMeal.id) ? prev.map((m) => (m.id === savedMeal.id ? savedMeal : m)) : [...prev, savedMeal]))
      setStatusMessage(null)
    } catch (err) {
      // keep the photo and every edit: go back to the same screen instead of throwing the meal away
      saveFailed.current = true
      setSaveError(saveProblem(err))
      setDraftItems(draft.items)
      setDraftIsEatingOut(!!draft.isEatingOut)
      setDraftRestaurantName(draft.restaurantName ?? '')
      setStage('confirm')
      return
    }
    saveFailed.current = false
    draftMealId.current = null
    setStage('idle')
    setCapturedPhoto(null)
    setDraftItems([])
    setDraftIsEatingOut(false)
    setDraftRestaurantName('')
  }

  /** Reopens setup with the old answers filled in, starting from the newest weight we know. Nothing changes until it is finished. */
  async function openPlan() {
    let latest: number | null = null
    if (userId) {
      const since = new Date(Date.now() - 180 * 86_400_000).toISOString()
      // a slow or missing connection must not hold the screen: this device's own entries are enough
      const remote = await Promise.race([listWeightLogsSince(userId, since).catch(() => []), new Promise<WeightLog[]>((r) => setTimeout(() => r([]), 1500))])
      const all = mergeWeights(remote, localWeightsSince(userId, since))
      latest = all.reduce<WeightLog | null>((a, b) => (!a || Date.parse(b.loggedAt) > Date.parse(a.loggedAt) ? b : a), null)?.weightKg ?? null
    }
    setShowSettings(false)
    setPlanEdit({ latestWeightKg: latest })
  }

  async function handleOnboardingComplete(newGoals: Goals, name: string) {
    setGoals(newGoals)
    setNeedsOnboarding(false)
    setPlanEdit(null)
    if (name) updateDisplayName(name)
    if (userId) {
      try {
        await saveGoals(userId, newGoals)
      } catch (err) {
        // Real goals are already in state and the app is usable either way — a failed write just
        // means this device's answers won't persist across reloads/devices yet, not a blocker.
        setStatusMessage(err instanceof Error ? err.message : 'Could not save your goals to Supabase.')
      }
      if (name) {
        try {
          await saveDisplayName(userId, name)
        } catch (err) {
          setStatusMessage(err instanceof Error ? err.message : 'Could not save your name to Supabase.')
        }
      }
    }
  }

  // The splash renders as an overlay ALONGSIDE whichever real screen is underneath (onboarding
  // or the main app), not as an early return replacing it — the iris-wipe reveal animation
  // needs the real content already mounted and painted behind it to actually reveal, rather
  // than just cutting to a blank moment before the real screen mounts. Deliberately NOT
  // extracted into a nested component function (a real, easy-to-miss anti-pattern) — that would
  // redefine a new component type on every App render, remounting the whole tree (and every
  // child's own internal state, e.g. mid-capture UI) any time meals/goals/etc. change.
  // "Today at a glance" renders once: under the ring on phones, at the top of the card column on desktop.
  const glanceEl = <TodayGlance totals={totals} goals={goals ?? DEFAULT_GOALS} caloriesBurned={caloriesBurned} mealCount={meals.length} />
  return (
    <>
      {showSplash && <Intro onDone={() => setShowSplash(false)} />}
      {needsOnboarding || planEdit ? (
        <Suspense fallback={<ScreenFallback />}>
          <OnboardingWizard onComplete={handleOnboardingComplete} edit={!needsOnboarding && !!planEdit} latestWeightKg={planEdit?.latestWeightKg} onCancel={() => setPlanEdit(null)} />
        </Suspense>
      ) : (
        <div className={`relative z-10 mx-auto flex min-h-screen max-w-md flex-col overflow-x-clip lg:max-w-5xl pb-[calc(7rem+env(safe-area-inset-bottom,0px))] text-text-primary`}>
      {/* Ambient background glow — subtle, static, sits behind everything. Starfield canvas
          (index.html) now shows through here — Phase 1's "no particles" scope was revised. */}
      <div aria-hidden className="ux-mesh" />
      {/* Per-tab colour wash at the top of the screen (emerald / amber / violet = the tab bar colours). Re-mounts on tab change so it fades in. */}
      <div aria-hidden key={activeTab} data-testid="tab-wash" className={`tab-wash tab-wash-${activeTab}`} />

      <header className="relative p-4 text-center">
        <SettingsMenuButton onClick={() => setShowSettings(true)} />
        <h1 className="text-title">
          {activeTab === 'today' ? 'Today' : activeTab === 'progress' ? 'Progress' : activeTab === 'training' ? 'Training' : 'Together'}
        </h1>
        {authError && (
          <p className="mt-1 text-caption text-text-tertiary">
            {authError}{' '}
            <button onClick={() => window.location.reload()} className="underline">
              Retry
            </button>
          </p>
        )}
        {statusMessage && <p className="mt-1 text-caption text-text-tertiary">{statusMessage}</p>}
      </header>

      {showSettings && (
        <Suspense fallback={<ScreenFallback />}>
        <SettingsPanel
          displayData={{ eaten: totals.calories, goal: goals ? goals.calorieGoal : 0, userId }}
          onClose={() => setShowSettings(false)}
          theme={theme}
          onThemeChange={setTheme}
          accentColor={accentColor}
          onAccentColorChange={setAccentColor}
          needRefresh={needRefresh}
          onUpdate={() => updateServiceWorker(true)}
          onCheckForUpdates={handleCheckForUpdates}
          userId={userId}
          avatarUrl={avatarUrl}
          onAvatarChange={setAvatarUrl}
          displayName={displayName}
          onDisplayNameChange={updateDisplayName}
          goals={goals}
          onChangePlan={openPlan}
          onOpenHelp={() => setShowHelp(true)}
          onReplayTour={() => {
            setShowSettings(false)
            setActiveTab('today')
            // Wait a frame so the Today screen is mounted and measurable before the tour looks
            // for its targets.
            setTimeout(() => setShowTour(true), 50)
          }}
        />
        </Suspense>
      )}

      {/* Tabbed layout (2026-09-17) — was one continuous scroll through every section
          regardless of what the user actually came here to do. Each tab below is exactly the
          same components/props as before, just gated by activeTab instead of always-rendered,
          so none of them had to change their own data-fetching logic. */}
      <main className="flex flex-col">
      {activeTab === 'today' && (
        <div className="flex flex-col lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-6 lg:px-4">
          <div className="today-hero-col flex min-w-0 flex-col">
          <div className="today-hero-ring">
          <DayRing meals={meals} totals={totals} goals={goals ?? DEFAULT_GOALS} caloriesBurned={caloriesBurned} />
          </div>
          {goals && whatNextLine(totals, goals, caloriesBurned, meals.length) && (
            <p className="mx-auto mt-3 max-w-md px-4 text-center text-body text-text-secondary">
              {whatNextLine(totals, goals, caloriesBurned, meals.length)}
            </p>
          )}
          {/* Meals + empty-state "Log a meal" CTA sit directly under the ring (reorder only) so the
              primary action isn't the 4th card down. */}
          {!isDesktop && glanceEl}
          {!isDesktop && userId && <TodayWorkoutStrip userId={userId} />}
          <MyFoodsChips refreshKey={meals.length} onQuickLog={handleQuickLog} />
          <div data-tour="timeline">
            <MealTimeline meals={meals} onAddMeal={() => setStage('mode-select')} />
          </div>
          <RecentMeals
            userId={userId}
            todaysMealCount={meals.length}
            onQuickLog={handleQuickLog}
            onRepeatForEdit={handleRepeatForEdit}
          />
          {/* Phase 5, Healthy Score — added alongside TodayRing, not replacing any part of it
              (see HealthyScoreGauge.tsx's own header comment for why). */}
          </div>
          <div className="flex min-w-0 flex-col">
          {isDesktop && glanceEl}
          {isDesktop && userId && <TodayWorkoutStrip userId={userId} />}
          <HealthyScoreGauge totals={totals} goals={goals ?? DEFAULT_GOALS} todaysMeals={meals} />
          <StreakBanner userId={userId} todaysMealCount={meals.length} displayName={displayName} />
          <SectionEyebrow tone="energy">Move</SectionEyebrow>
          <WorkoutTracker userId={userId} onBurnedChange={setCaloriesBurned} displayName={displayName} />
          <StrengthLog userId={userId} />
          <SectionEyebrow tone="water">Fuel &amp; habits</SectionEyebrow>
          <WaterTracker />
          <HabitStreaks userId={userId} todaysMealCount={meals.length} />
          <SupportNudge todaysMealCount={meals.length} />
          <DisplayPush data={{ eaten: totals.calories, goal: goals ? goals.calorieGoal : 0, userId }} />
          <TipsTicker meals={allMeals} goals={goals ?? DEFAULT_GOALS} />
          </div>
        </div>
      )}

      {activeTab === 'training' && userId && (
        <Suspense fallback={<ScreenFallback />}>
          <TrainingTab userId={userId} onLogWeight={() => setActiveTab('progress')} />
        </Suspense>
      )}

      {activeTab === 'progress' && (
        <div className="flex flex-col lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-6 lg:px-4">
          <div className="flex min-w-0 flex-col">
          {/* Phase 5, Trends & History — real weekly calorie bar chart + weight trend (or its
              honest empty state). */}
          {userId && (
            <Suspense fallback={null}>
              <WeeklyReviewCard userId={userId} goals={goals ?? DEFAULT_GOALS} displayName={displayName} />
            </Suspense>
          )}
          <Suspense fallback={<ScreenFallback />}>
            <TrendsHistory userId={userId} goals={goals ?? DEFAULT_GOALS} displayName={displayName} />
          </Suspense>
          {/* Progress photos — private timeline + before/after compare + share, its own
              top-level section matching Achievements/TrendsHistory's pattern. */}
          {userId && (
            <Suspense fallback={<ScreenFallback />}>
              <ProgressPhotos userId={userId} onOpenSettings={() => setShowSettings(true)} />
            </Suspense>
          )}
          </div>
          <div className="flex min-w-0 flex-col">
          {/* Phase 4 — achievements computed from real meal history, see the component's own
              header comment for what's real vs. demo. */}
          {effects === 'magic' && historyLoaded && <StreakPlant meals={allMeals} />}
          <Achievements historyReady={historyLoaded} meals={allMeals} goals={goals ?? DEFAULT_GOALS} displayName={displayName} />
          </div>
        </div>
      )}

      {activeTab === 'together' && (
        <Suspense fallback={<ScreenFallback />}>
          <TogetherMode historyReady={historyLoaded} meals={allMeals} goals={goals ?? DEFAULT_GOALS} avatarUrl={avatarUrl} userId={userId} />
        </Suspense>
      )}

      </main>

      {/* mt-auto pins this to the bottom of the flex column regardless of how tall each tab's
          own content is — without it, a short tab (e.g. Today with no meals logged) leaves the
          footer stranded mid-page with a big dead gap before the fixed camera/tab-bar clearance
          below (real bug, caught from a live screenshot: looked like the footer "wasn't at the
          bottom" even though it was technically the last DOM child). */}
      <WhetuFooter className="mt-auto" name={displayName} />

      <TabBar active={activeTab} onChange={setActiveTab} fab={<InputOrbButton onClick={() => setStage('mode-select')} />} />

      {showTour && <CoachmarkTour onDone={endTour} />}
      {showHelp && <HelpCarousel onClose={() => setShowHelp(false)} />}

      {stage === 'mode-select' && (
        <CaptureSheet
          onPhotoFile={(file, note, consent) => {
            captureCtx.current = { note, consent }
            void handleCapture(file, note, consent)
          }}
          onLiveCamera={(note, consent) => {
            captureCtx.current = { note, consent }
            setStage('camera')
          }}
          onVoice={() => { setTypeFirst(false); setVoiceSeed(''); setStage('voice') }}
          onType={(note) => { setTypeFirst(true); setVoiceSeed(note); setStage('voice') }}
          onMenu={() => setStage('menu')}
          onBarcode={() => setStage('barcode')}
          onCancel={() => setStage('idle')}
        />
      )}

      <Suspense fallback={<div className="fixed inset-0 z-50 flex bg-bg-primary/95"><ScreenFallback /></div>}>
      {stage === 'camera' && (
        <CameraCapture
          onCapture={(blob) => {
            const { note, consent } = captureCtx.current
            captureCtx.current = { note: '', consent: undefined }
            void handleCapture(blob, note, consent)
          }}
          onCancel={() => {
            captureCtx.current = { note: '', consent: undefined }
            setStage('idle')
          }}
        />
      )}

      {stage === 'photo-consent' && (
        <CloudAiConsentSheet
          kind="photo"
          foodNames={[]}
          onChoose={(choice) => void onPhotoConsent(choice)}
        />
      )}

      {stage === 'voice' && (
        <Suspense fallback={<ScreenFallback />}>
          <VoiceCapture typeFirst={typeFirst} initialText={voiceSeed} onResolved={handleVoiceResolved} onCancel={() => setStage('idle')} />
        </Suspense>
      )}

      {stage === 'menu' && (
        <MenuCapture onResolved={handleMenuResolved} onCancel={() => setStage('idle')} />
      )}

      {stage === 'barcode' && (
        <BarcodeCapture onResolved={handleBarcodeResolved} onCancel={() => setStage('idle')} />
      )}

      {stage === 'identifying' && capturedPhoto && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-bg-primary/95">
          <div className="glass-card relative overflow-hidden p-2">
            <img src={capturedPhoto.dataUrl} alt="" className="h-40 w-40 rounded-md object-cover opacity-80" />
            <div className="identify-scanline" aria-hidden />
          </div>
          <p className="text-body text-accent-ai motion-safe:animate-pulse">Identifying food…</p>
          {identifyingDetail && <p className="text-caption text-text-tertiary">{identifyingDetail}</p>}
        </div>
      )}

      {stage === 'confirm' && (
        <ConfirmLog
          photoDataUrl={capturedPhoto?.dataUrl ?? null}
          initialItems={draftItems}
          pastMeals={allMeals}
          initialIsEatingOut={draftIsEatingOut}
          initialRestaurantName={draftRestaurantName}
          logSource={draftLogSource}
          todaysTotals={totals}
          goals={goals ?? DEFAULT_GOALS}
          identificationNote={statusMessage}
          noteChanges={draftNoteChanges}
          fixSeed={draftFixSeed}
          saveError={saveError}
          onConfirm={handleConfirm}
          onCancel={() => {
            setSaveError(null)
            saveFailed.current = false
            draftMealId.current = null
            setStage('idle')
            setCapturedPhoto(null)
            setDraftItems([])
            setDraftIsEatingOut(false)
            setDraftRestaurantName('')
          }}
        />
      )}

      </Suspense>

      {stage === 'logging' && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-bg-primary/95">
          <div className="glass-card p-2">
            {capturedPhoto ? (
              <img src={capturedPhoto.dataUrl} alt="" className="h-40 w-40 rounded-md object-cover opacity-80" />
            ) : (
              <div className="grid h-40 w-40 place-items-center rounded-md text-4xl" aria-hidden>
                🎙️
              </div>
            )}
          </div>
          <p className="text-body text-accent-health motion-safe:animate-pulse">Saving your meal…</p>
        </div>
      )}
        </div>
        )}
    </>
  )
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}
