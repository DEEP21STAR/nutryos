import { useEffect, useState } from 'react'
import { Star } from 'lucide-react'
import type { FoodItem } from '@/lib/types'
import { ensureMyFoodImage } from '@/lib/foodImage'
import { myFoodToItem, rankedMyFoods, type MyFood } from '@/lib/myFoods'
import { hapticTap } from '@/lib/haptics'
import { FoodThumb } from '@/components/FoodThumb'

/**
 * Phase 5 1-tap re-log: My Foods ranked by how often and at what time of day they are logged.
 * One tap logs the usual portion (no confirm screen); the numbers are the user's saved ones.
 */
export function MyFoodsChips({ refreshKey, onQuickLog }: { refreshKey: number; onQuickLog: (items: FoodItem[]) => void }) {
  const [foods, setFoods] = useState<MyFood[]>([])

  useEffect(() => {
    const ranked = rankedMyFoods(new Date())
    setFoods(ranked)
    let cancelled = false
    // Fetch missing illustrations in the background; the category icon shows until they arrive.
    ranked.filter((f) => !f.imageUrl && !f.imageChecked).forEach((f) => {
      ensureMyFoodImage(f).then((next) => {
        if (!cancelled && next.imageUrl) setFoods((prev) => prev.map((p) => (p.id === next.id ? next : p)))
      }).catch(() => {})
    })
    return () => { cancelled = true }
  }, [refreshKey])

  if (foods.length === 0) return null
  const credits = [...new Set(foods.filter((f) => f.imageUrl && f.imageCredit).map((f) => f.imageCredit as string))]

  return (
    <div className="glass-card mx-4 mt-4 flex w-[calc(100%-2rem)] flex-col gap-3 p-4" data-testid="my-foods-chips">
      <div className="flex items-center gap-2">
        <Star size={16} className="text-accent-health" />
        <span className="text-body font-semibold">My Foods</span>
        <span className="text-caption text-text-tertiary">tap to log your usual portion</span>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {foods.map((f) => {
          const item = myFoodToItem(f)
          return (
            <button
              key={f.id}
              data-testid="my-food-chip"
              onClick={() => { hapticTap(); onQuickLog([item]) }}
              className="glass flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-left transition active:scale-95"
            >
              <FoodThumb name={f.name} imageUrl={f.imageUrl} />
              <span className="flex flex-col">
                <span className="max-w-32 truncate text-caption font-medium text-text-primary">{f.name}</span>
                <span className="text-[11px] text-accent-health">{item.calories} kcal · {item.estimatedGrams} g</span>
              </span>
            </button>
          )
        })}
      </div>
      {credits.length > 0 && <p className="text-[11px] text-text-tertiary">{credits.join(' · ')}</p>}
    </div>
  )
}
