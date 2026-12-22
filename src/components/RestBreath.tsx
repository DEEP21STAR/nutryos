/** Slow breathing to follow between sets: in for four seconds, out for six. Pure CSS, hidden under reduced motion. */
export function RestBreath({ color }: { color: string }) {
  return (
    <div className="rest-breath" style={{ ['--breath' as string]: color }} aria-hidden="true" data-testid="rest-breath">
      <span className="rb-halo" /><span className="rb-core" />
      <span className="rb-word rb-in">Breathe in</span><span className="rb-word rb-out">Breathe out</span>
    </div>
  )
}
