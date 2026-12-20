import { findPreset, HAIR_COLORS, SKIN_TONES, loadAvatarId, loadSelfie, LOOK_CHANGE_EVENT, type AvatarSpec } from '@/lib/profileLook'
import { useEffect, useState } from 'react'

/** A small drawn avatar from a spec: head, hair style, shoulders. Pure SVG, no images. */
export function AvatarArt({ spec, size = 56, ring }: { spec: AvatarSpec; size?: number; ring?: string }) {
  const skin = SKIN_TONES[spec.skin] ?? SKIN_TONES[1], hair = HAIR_COLORS[spec.hairColor] ?? HAIR_COLORS[0]
  const shade = `color-mix(in oklab, ${skin} 80%, black)`
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-hidden="true" style={{ borderRadius: '50%', boxShadow: ring ? `0 0 0 2px ${ring}` : undefined }}>
      <defs><linearGradient id="av-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2a2f4a" /><stop offset="1" stopColor="#12141f" /></linearGradient></defs>
      <rect width="64" height="64" fill="url(#av-bg)" />
      {spec.hair === 'long' && <path d="M14 56V30Q14 8 32 8Q50 8 50 30V56Z" fill={hair} />}
      {spec.hair === 'pony' && <path d="M46 20Q60 24 54 44Q50 36 46 30Z" fill={hair} />}
      <path d="M8 66Q10 46 32 46Q54 46 56 66Z" fill="color-mix(in oklab, #34d399 55%, #1a1d2e)" />
      <rect x="27" y="38" width="10" height="12" rx="4" fill={shade} />
      <ellipse cx="32" cy="29" rx="12" ry="14" fill={skin} />
      {spec.hair === 'short' && <path d="M19 28Q18 11 32 11Q46 11 45 28Q40 19 32 19Q24 19 19 28Z" fill={hair} />}
      {spec.hair === 'buzz' && <path d="M20 26Q21 14 32 14Q43 14 44 26Q38 20 32 20Q26 20 20 26Z" fill={hair} opacity="0.8" />}
      {spec.hair === 'long' && <path d="M19 30Q17 10 32 10Q47 10 45 30Q42 18 32 18Q22 18 19 30Z" fill={hair} />}
      {spec.hair === 'pony' && <path d="M19 29Q18 11 32 11Q46 11 45 29Q40 19 32 19Q24 19 19 29Z" fill={hair} />}
      {spec.hair === 'bun' && (<><circle cx="32" cy="9" r="6" fill={hair} /><path d="M19 28Q18 12 32 12Q46 12 45 28Q40 20 32 20Q24 20 19 28Z" fill={hair} /></>)}
      {spec.hair === 'curly' && [[20, 18], [26, 12], [33, 10], [40, 12], [45, 18], [19, 25], [46, 25]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="6.5" fill={hair} />)}
      <circle cx="27.5" cy="30" r="1.5" fill="#1b1b1f" /><circle cx="36.5" cy="30" r="1.5" fill="#1b1b1f" />
      <path d="M27.5 36Q32 39.5 36.5 36" fill="none" stroke="#1b1b1f" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

/** The person's chosen look: their selfie if they added one, else their preset avatar, else nothing. */
export function MyAvatar({ size = 40 }: { size?: number }) {
  const read = () => ({ selfie: loadSelfie(), preset: findPreset(loadAvatarId()) })
  const [look, setLook] = useState(read)
  useEffect(() => {
    const on = () => setLook(read())
    window.addEventListener(LOOK_CHANGE_EVENT, on)
    return () => window.removeEventListener(LOOK_CHANGE_EVENT, on)
  }, [])
  if (look.selfie) return <img src={look.selfie} alt="" width={size} height={size} className="rounded-full object-cover" style={{ width: size, height: size }} />
  if (look.preset) return <AvatarArt spec={look.preset.spec} size={size} />
  return null
}
