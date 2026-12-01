// Midnight design tokens (design D1). Screens and charts use these roles,
// never raw colors. Contrast is checked in theme.test.ts.

export const tokens = {
  bg: {
    page: '#0d1220',
    card: '#141b2e',
    raised: '#1a2238',
    rail: '#0a0f1b',
  },
  border: '#24304a',
  borderStrong: '#3a4870',
  text: {
    primary: '#dbe4f5',
    secondary: '#9aa8c7',
    muted: '#7f8db0',
  },
  accent: '#4f8cff',
  win: '#4f8cff',
  loss: '#e2647a',
  gain: '#4fd1a5',
  live: '#4fd1a5',
  draw: '#8a94ad',
  warn: '#f2b75b',
  input: {
    modern: '#b48cff',
    classic: '#9aa8c7',
  },
  font: {
    sans: '"Segoe UI Variable", "Segoe UI", system-ui, sans-serif',
    mono: '"JetBrains Mono", "Cascadia Mono", Consolas, ui-monospace, monospace',
  },
  radius: { card: 12, control: 8 },
} as const

export type Tokens = typeof tokens

/** Color for a match/set result code (1 win, 2 lose, 0 draw). */
export function resultColor(result: number): string {
  return result === 1 ? tokens.win : result === 2 ? tokens.loss : tokens.draw
}

/** Color for a signed change (gain, loss, or neutral). */
export function deltaColor(delta: number | null | undefined): string {
  if (!delta) return tokens.text.secondary
  return delta > 0 ? tokens.gain : tokens.loss
}
