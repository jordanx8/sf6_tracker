// Versus design tokens (versus-theme-and-icon D1): blue is you, red is them. Screens and charts use these roles,
// never raw colors. Two variants share the roles (display-and-onboarding-polish D3): Night (near-black
// surfaces) and Day (light surfaces). Screens read the active one with useTokens(); contrast for both is
// checked in logic.test.ts.

const font = {
  sans: '"Segoe UI Variable", "Segoe UI", system-ui, sans-serif',
  mono: '"JetBrains Mono", "Cascadia Mono", Consolas, ui-monospace, monospace',
} as const

const radius = { card: 12, control: 8 } as const

export interface Palette {
  mode: 'night' | 'day'
  bg: { page: string; card: string; raised: string; rail: string }
  border: string
  borderStrong: string
  text: { primary: string; secondary: string; muted: string }
  accent: string
  win: string
  loss: string
  /** The user's side of any you-versus-opponent comparison. */
  you: string
  /** The opponent's side (names, scouting card, their wins). */
  them: string
  gain: string
  live: string
  draw: string
  warn: string
  highlight: string
  input: { modern: string; classic: string }
  font: typeof font
  radius: typeof radius
}

export const night: Palette = {
  mode: 'night',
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
  you: '#3d8bff',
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
  font,
  radius,
}

export const day: Palette = {
  mode: 'day',
  bg: {
    page: '#f6f7fb',
    card: '#ffffff',
    raised: '#eef0f6',
    rail: '#eceef4',
  },
  border: '#d9dce6',
  borderStrong: '#b9bdcc',
  text: {
    primary: '#12141b',
    secondary: '#454a5a',
    muted: '#5f6577',
  },
  accent: '#1a63d6',
  win: '#1a63d6',
  loss: '#cf1f3a',
  you: '#1a63d6',
  them: '#cf1f3a',
  gain: '#167a3e',
  live: '#167a3e',
  draw: '#666a7a',
  warn: '#946000',
  highlight: '#0b6f99',
  input: {
    modern: '#6e3fd1',
    classic: '#454a5a',
  },
  font,
  radius,
}

export const palettes = { night, day } as const
export type ThemeName = keyof typeof palettes

/** Color for a match/set result code (1 win, 2 lose, 0 draw). */
export function resultColor(result: number, p: Palette): string {
  return result === 1 ? p.win : result === 2 ? p.loss : p.draw
}

/** Color for a signed change (gain, loss, or neutral). */
export function deltaColor(delta: number | null | undefined, p: Palette): string {
  if (!delta) return p.text.secondary
  return delta > 0 ? p.gain : p.loss
}
