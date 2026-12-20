/** The male/female choice from setup, kept on this device only (it is never uploaded) so the lift figures can match it. */
export type FigureSex = 'male' | 'female'
const KEY = 'nutryos.sex.v1'
export const SEX_CHANGE_EVENT = 'nutryos-sex-change'
export const FIGURE_COLOR: Record<FigureSex, string> = { male: '#3b9dff', female: '#ff5ea8' } // the same two colours the setup screens use
export const FIGURE_DEFAULT = '#34d399'

export function loadFigureSex(): FigureSex | null {
  try { const v = localStorage.getItem(KEY); return v === 'male' || v === 'female' ? v : null } catch { return null }
}
export function saveFigureSex(sex: FigureSex | null): void {
  try { if (sex) localStorage.setItem(KEY, sex); else localStorage.removeItem(KEY) } catch { /* blocked: the figure keeps its default colour */ }
  try { window.dispatchEvent(new Event(SEX_CHANGE_EVENT)) } catch { /* no window (tests) */ }
}
export const figureColor = (sex: FigureSex | null): string => (sex ? FIGURE_COLOR[sex] : FIGURE_DEFAULT)
