/** Small uppercase label that groups the Today cards (Move, Fuel) so the stack has structure. */
export function SectionEyebrow({ children, tone = 'health' }: { children: string; tone?: 'health' | 'energy' | 'water' }) {
  return (
    <div data-testid="section-eyebrow" className={`section-eyebrow section-eyebrow-${tone} mx-4 mb-1 mt-5 flex items-center gap-3`}>
      <span className="text-caption font-semibold uppercase tracking-[0.22em]">{children}</span>
      <span aria-hidden className="section-eyebrow-line h-px flex-1" />
    </div>
  )
}
