import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { MACRO_COLORS } from '@/components/TodayRing'
import { hapticTap } from '@/lib/haptics'
import { playNote } from '@/lib/sounds'
import { prefersReducedMotion } from '@/lib/utils'
import type { WeekStoryData } from '@/lib/weekStory'

const n = (v: number) => v.toLocaleString('en-NZ')
const longDay = (key: string) => new Date(`${key}T12:00:00`).toLocaleDateString('en-NZ', { weekday: 'long' })
const plural = (v: number, w: string) => `${n(v)} ${w}${v === 1 ? '' : 's'}`

/** The week as full-screen pages you swipe through. Every number is the person's own; pages with no data are not shown. */
export function WeekStory({ week, suggestion, name, onClose }: { week: WeekStoryData; suggestion: string; name?: string | null; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null)
  const rail = useRef<HTMLDivElement>(null)
  const [page, setPage] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  const top = Math.max(week.days[0].goal, ...week.days.map((d) => d.calories)) * 1.08
  const day = picked === null ? null : week.days[picked]

  useEffect(() => {
    const d = box.current
    if (d && !d.open) d.showModal()
    const was = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = was }
  }, [])

  const pages: { id: string; hue: string; body: React.ReactNode }[] = [
    { id: 'start', hue: '#00e5a0', body: (
      <>
        <p className="ws-small">{name?.trim() ? `${name.trim()}, this was your week` : 'This was your week'}</p>
        <p className="ws-big">{week.loggedDays}<span> of 7 days</span></p>
        <p className="ws-line">You logged {plural(week.meals, 'meal')}.</p>
        <div className="ws-art ws-orbs" aria-hidden="true">
          {week.days.map((d, i) => <span key={d.date} className={d.hasData ? 'on' : ''} style={{ ['--i' as string]: i }}><i />{d.dayLabel}</span>)}
        </div>
      </>
    ) },
    { id: 'energy', hue: '#7c8cff', body: (
      <>
        <p className="ws-small">{day ? (day.dayLabel === 'Today' ? 'Today so far' : longDay(day.date)) : 'Your average day'}</p>
        <p className="ws-big">{day && !day.hasData ? 'Nothing' : n(day ? day.calories : week.avgKcal)}<span>{day && !day.hasData ? ' logged' : ' kcal'}</span></p>
        <p className="ws-line">{week.closest ? `${longDay(week.closest.date)} came closest to your goal of ${n(week.closest.goal)}.` : `Your goal is ${n(week.days[0].goal)} a day.`}</p>
        <div className="ws-art ws-bars">
          <div className="ws-goal" style={{ bottom: `calc(28px + (100% - 28px) * ${week.days[0].goal / top})` }} aria-hidden="true"><span>Goal</span></div>
          {week.days.map((d, i) => (
            <button key={d.date} type="button" aria-pressed={picked === i} aria-label={`${d.dayLabel === 'Today' ? 'Today' : longDay(d.date)}: ${d.hasData ? `${n(d.calories)} kcal` : 'nothing logged'}`}
              onClick={() => { setPicked(picked === i ? null : i); hapticTap(); if (d.hasData) playNote(Math.round((d.calories / top) * 8)) }} style={{ ['--i' as string]: i, ['--h' as string]: d.calories / top }}>
              <i /><span>{d.dayLabel}</span>
            </button>
          ))}
        </div>
      </>
    ) },
    { id: 'protein', hue: MACRO_COLORS.protein, body: (
      <>
        <p className="ws-small">Protein</p>
        <p className="ws-big">{n(week.avgProtein)}<span> g a day</span></p>
        <p className="ws-line">{week.proteinDays > 0 ? `You reached your protein goal on ${plural(week.proteinDays, 'day')}.` : 'Averaged over the days you logged.'}{week.topFood ? ` Your regular: ${week.topFood.name}, ${week.topFood.times} times.` : ''}</p>
        <div className="ws-art ws-rings" aria-hidden="true"><i /><i /><i /></div>
      </>
    ) },
    ...(week.water ? [{ id: 'water', hue: '#38a8f8', body: (
      <>
        <p className="ws-small">Water</p>
        <p className="ws-big">{(week.water.avgMl / 1000).toLocaleString('en-NZ', { maximumFractionDigits: 1 })}<span> L a day</span></p>
        <p className="ws-line">Across the {plural(week.water.days, 'day')} you tracked it.</p>
        <div className="ws-art ws-sea" aria-hidden="true"><svg viewBox="0 0 800 200" preserveAspectRatio="none"><path d="M0 60Q50 30 100 60T200 60T300 60T400 60T500 60T600 60T700 60T800 60V200H0Z" /></svg><svg viewBox="0 0 800 200" preserveAspectRatio="none"><path d="M0 60Q50 30 100 60T200 60T300 60T400 60T500 60T600 60T700 60T800 60V200H0Z" /></svg></div>
      </>
    ) }] : []),
    ...(week.training ? [{ id: 'training', hue: '#ff8a3d', body: (
      <>
        <p className="ws-small">Training</p>
        <p className="ws-big">{week.training.volumeKg > 0 ? n(week.training.volumeKg) : week.training.sessions}<span>{week.training.volumeKg > 0 ? ' kg lifted' : ` session${week.training.sessions === 1 ? '' : 's'}`}</span></p>
        <p className="ws-line">{plural(week.training.sessions, 'session')}, {plural(week.training.minutes, 'minute')}.</p>
        <div className="ws-art ws-plates" aria-hidden="true"><b /><i /><i /><i /><i /><i /><i /></div>
      </>
    ) }] : []),
    { id: 'next', hue: '#ffc53d', body: (
      <>
        <p className="ws-small">For next week</p>
        <p className="ws-say">{suggestion}</p>
        <button type="button" onClick={onClose} className="mt-7 min-h-12 self-start rounded-full bg-white px-7 text-body font-semibold text-[#08080c]">Done</button>
        <div className="ws-art ws-dawn" aria-hidden="true"><i /></div>
      </>
    ) },
  ]

  const go = (to: number) => {
    const r = rail.current
    if (!r || to < 0 || to >= pages.length) return
    r.scrollTo({ left: to * r.clientWidth, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  }
  const scrolled = () => {
    const r = rail.current
    if (!r || !r.clientWidth) return
    const at = r.scrollLeft / r.clientWidth, near = Math.round(at)
    ;[...r.children].forEach((el, i) => (el as HTMLElement).style.setProperty('--p', (i - at).toFixed(3))) // depth: art and words slide at their own speed
    if (near !== page) { setPage(near); setPicked(null); hapticTap() }
  }

  return (
    <dialog ref={box} onClose={onClose} aria-label="Your week" className="week-story" data-testid="week-story" style={{ ['--hue' as string]: pages[page].hue }}
      onKeyDown={(e) => { if (e.key === 'ArrowRight') { e.preventDefault(); go(page + 1) } if (e.key === 'ArrowLeft') { e.preventDefault(); go(page - 1) } }}>
      <div className="ws-top">
        <div className="flex flex-1 gap-1.5" role="img" aria-label={`Page ${page + 1} of ${pages.length}`}>{pages.map((p, i) => <span key={p.id} className={`ws-step ${i <= page ? 'on' : ''}`} />)}</div>
        <button type="button" onClick={onClose} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-full"><X size={22} /></button>
      </div>
      <div ref={rail} className="ws-rail" onScroll={scrolled}>
        {pages.map((p, i) => <section key={p.id} className={i === page ? 'here' : ''} inert={i !== page} data-page={p.id} style={{ ['--p' as string]: i, ['--own' as string]: p.hue }}>{p.body}</section>)}
      </div>
      <div className="ws-nav">
        <button type="button" onClick={() => go(page - 1)} disabled={page === 0} aria-label="Back"><ChevronLeft size={24} /></button>
        <button type="button" onClick={() => go(page + 1)} disabled={page === pages.length - 1} aria-label="Next"><ChevronRight size={24} /></button>
      </div>
    </dialog>
  )
}
