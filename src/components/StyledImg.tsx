import { useEffect, useState, type CSSProperties } from 'react'
import { stylizeBlob, type AvatarStyle } from '@/lib/avatarStyle'

export type PhotoLook = 'photo' | AvatarStyle

const cache = new Map<string, string>() // `${look}|${src}` -> object URL of the avatar image (this tab only)

/**
 * An image that can be shown as the real photo or as an on-device avatar version of it. In avatar
 * mode the real photo is fetched, restyled in the browser (lib/avatarStyle.ts) and only the
 * avatar is drawn; if that fails it shows a note instead of falling back to the real photo, so
 * choosing "avatar" never silently shows the real one.
 */
export function StyledImg({
  src, look, className, style, alt = '',
}: { src?: string; look: PhotoLook; className?: string; style?: CSSProperties; alt?: string }) {
  const key = look === 'photo' || !src ? null : `${look}|${src}`
  const [made, setMade] = useState<{ key: string; url: string } | null>(() => (key && cache.get(key) ? { key, url: cache.get(key)! } : null))
  const [failed, setFailed] = useState<string | null>(null)

  useEffect(() => {
    if (!key || !src || look === 'photo') return
    const hit = cache.get(key)
    if (hit) return
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch(src)
        if (!res.ok) throw new Error('fetch failed')
        const out = await stylizeBlob(await res.blob(), look)
        const url = URL.createObjectURL(out)
        cache.set(key, url)
        if (!cancelled) setMade({ key, url })
      } catch {
        if (!cancelled) setFailed(key)
      }
    })()
    return () => { cancelled = true }
  }, [key, src, look])

  if (look === 'photo') return src ? <img src={src} alt={alt} className={className} style={style} /> : null
  const url = key ? cache.get(key) ?? (made?.key === key ? made.url : null) : null
  if (url) return <img src={url} alt={alt} className={className} style={style} />
  if (failed === key) return <div className={className} style={style} role="img" aria-label="Avatar not available" />
  return <div className={className} style={style} aria-busy="true" />
}
