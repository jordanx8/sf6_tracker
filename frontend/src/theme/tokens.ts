// Versus design tokens (versus-theme-and-icon D1): blue is you, red is them. Screens and charts use these roles,
// never raw colors. Contrast is checked in theme.test.ts.

export const tokens = {
  bg: {
    page: '#08090d',
    card: '#13141a',
    raised: '#1c1e26',
    rail: '#0c0d12',
  },
  border: '#262833',
  borderStrong: '#33364a',
  text: {
    primary: '#eef1f8',
    secondary: '#a7adbd',
    muted: '#80879a',
  },
  accent: '#3d8bff',
  win: '#3d8bff',
  loss: '#ff4057',
  /** The user's side of any you-versus-opponent comparison. */
  you: '#3d8bff',
  /** The opponent's side (names, scouting card, their wins). */
  them: '#ff4057',
  gain: '#4ade80',
  live: '#4ade80',
  draw: '#8a8f9e',
  warn: '#ffc857',
  highlight: '#94dbfb',
  input: {
    modern: '#b48cff',
    classic: '#a7adbd',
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
