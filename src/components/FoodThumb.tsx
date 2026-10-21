import { useState } from 'react'
import { categoryIconFor } from '@/lib/foodImage'

/** A food picture that can never be broken: if the image is missing, fails, or decodes to 0 px, the category icon shows instead. */
export function FoodThumb({ name, imageUrl, size = 36 }: { name: string; imageUrl?: string; size?: number }) {
  const [failed, setFailed] = useState(false)
  const Icon = categoryIconFor(name)
  if (!imageUrl || failed) {
    return (
      <span
        data-testid="food-thumb-icon"
        className="flex shrink-0 items-center justify-center rounded-lg bg-white/5 text-accent-health"
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <Icon size={Math.round(size * 0.55)} />
      </span>
    )
  }
  return (
    <img
      data-testid="food-thumb-img"
      src={imageUrl}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      referrerPolicy="no-referrer"
      className="shrink-0 rounded-lg object-cover"
      style={{ width: size, height: size }}
      onLoad={(e) => { if (e.currentTarget.naturalWidth === 0) setFailed(true) }}
      onError={() => setFailed(true)}
    />
  )
}
