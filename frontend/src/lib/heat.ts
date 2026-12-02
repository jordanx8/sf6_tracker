// Heat-grid / calendar color scale (design D4).
// 50% is neutral; below leans to the opponent color, above to the you color.
// Fewer matches -> fainter (closer to the card surface). Works for either palette.
import type { Palette } from '../theme/tokens'
import { contrastRatio, mix } from './contrast'

export const CONFIDENT_MATCHES = 30

export interface HeatCell {
  background: string
  color: string
  /** 0..1, how strongly the cell is drawn (grows with match count). */
  confidence: number
  /** -1..1, negative = losing, positive = winning. */
  lean: number
}

export function confidenceFor(matches: number): number {
  if (matches <= 0) return 0
  return Math.min(1, 0.3 + (0.7 * Math.log(1 + matches)) / Math.log(1 + CONFIDENT_MATCHES))
}

export function heatCell(winRate: number | null, matches: number, p: Palette): HeatCell {
  if (winRate === null || matches <= 0) {
    return { background: p.bg.card, color: p.text.muted, confidence: 0, lean: 0 }
  }
  const lean = Math.max(-1, Math.min(1, (winRate - 50) / 35))
  const target = lean >= 0 ? p.you : p.them
  const full = mix(p.bg.raised, target, Math.abs(lean) * 0.6)
  const confidence = confidenceFor(matches)
  const background = mix(p.bg.card, full, confidence)
  // Primary text when it reads well; otherwise whichever of text and page contrasts more.
  const onText = contrastRatio(p.text.primary, background)
  const color = onText >= 4.5 || onText >= contrastRatio(p.bg.page, background) ? p.text.primary : p.bg.page
  return { background, color, confidence, lean }
}
