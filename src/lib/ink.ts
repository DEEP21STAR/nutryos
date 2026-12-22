/** A section colour used for text or icons: unchanged on dark, deepened on the light theme so it stays readable. */
export const ink = (color: string) => `color-mix(in oklab, ${color}, black var(--ink))`
