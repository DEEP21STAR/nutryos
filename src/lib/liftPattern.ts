/** Which movement a lift name looks like, so the My gym panel can show a matching animated figure. */
export type LiftPattern = 'squat' | 'bench' | 'deadlift' | 'press' | 'row' | 'curl'

export function liftPattern(name: string): LiftPattern {
  const n = name.toLowerCase()
  if (/dead ?lift|rdl|good ?morning|hip thrust|clean|snatch/.test(n)) return 'deadlift'
  if (/squat|lunge|leg press|leg extension|leg curl|step ?-?up|calf/.test(n)) return 'squat'
  if (/bench|chest press|push ?-?up|fly|flye|dip/.test(n)) return 'bench'
  if (/row|pull ?-?down|pull ?-?up|chin|lat |face pull|shrug/.test(n)) return 'row'
  if (/curl|bicep|tricep|extension|pushdown/.test(n)) return 'curl'
  if (/overhead|shoulder|military|ohp|arnold|lateral raise|press/.test(n)) return 'press'
  return 'squat' // squats, lunges, leg press and anything unknown share the squat motion
}

/** False for anything drawn with a borrowed movement (unknown names, calf raises), so the figure never lights the wrong muscle. */
export function workingPartKnown(name: string): boolean {
  const n = name.toLowerCase()
  return !/calf/.test(n) && (liftPattern(name) !== 'squat' || /squat|lunge|leg press|leg extension|leg curl|step ?-?up/.test(n))
}
