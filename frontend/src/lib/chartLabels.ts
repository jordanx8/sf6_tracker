// Collision-free label placement for the Rank Journey chart (point-history "Win streaks highlighted", design D4).
import type { Streak } from './momentum'

export type Anchor = 'start' | 'middle' | 'end'
export type LabelRow = 'top' | 'bottom'

/** A label that would like to sit centered on `x` (pixels from the plot's left edge). */
export interface LabelRequest {
  id: string
  text: string
  x: number
  row: LabelRow
}

export interface PlacedLabel extends LabelRequest {
  /** Where to draw the text (plot pixels) and how to anchor it there. */
  textX: number
  anchor: Anchor
}

/** Width estimate for 11 px chart text; a fixed estimate keeps placement testable. */
export const CHAR_PX = 6.2
const PAD = 6
const GAP = 4

export function labelWidth(text: string): number {
  return Math.ceil(text.length * CHAR_PX) + PAD
}

/**
 * Keep the labels that fit. `requests` are in priority order: each one is shown unless it would overlap a
 * label already kept in the same row. Labels are clamped inside [0, plotWidth]; one pushed against an edge
 * is aligned to that edge.
 */
export function placeLabels(requests: LabelRequest[], plotWidth: number): PlacedLabel[] {
  const taken: Record<LabelRow, [number, number][]> = { top: [], bottom: [] }
  const out: PlacedLabel[] = []
  for (const r of requests) {
    const w = Math.min(labelWidth(r.text), plotWidth)
    let left = r.x - w / 2
    let anchor: Anchor = 'middle'
    let textX = r.x
    if (left < 0) {
      left = 0
      anchor = 'start'
      textX = 0
    } else if (left + w > plotWidth) {
      left = plotWidth - w
      anchor = 'end'
      textX = plotWidth
    }
    const right = left + w
    if (taken[r.row].some(([a, b]) => left < b + GAP && right > a - GAP)) continue
    taken[r.row].push([left, right])
    out.push({ ...r, textX, anchor })
  }
  return out
}

export const streakText = (length: number) => `${length}-win streak`

/**
 * The Rank Journey labels in priority order: best, low, then streaks longest first (earlier first on ties).
 * `count` is the number of matches; match i sits at i / (count - 1) of the plot width.
 */
export function journeyLabelRequests(
  best: { idx: number; text: string },
  low: { idx: number; text: string },
  streaks: Streak[],
  count: number,
  plotWidth: number,
): LabelRequest[] {
  const at = (i: number) => (i / Math.max(1, count - 1)) * plotWidth
  const byLength = [...streaks].sort((a, b) => b.length - a.length || a.start - b.start)
  return [
    { id: 'best', text: best.text, x: at(best.idx), row: 'top' },
    { id: 'low', text: low.text, x: at(low.idx), row: 'bottom' },
    ...byLength.map((s) => ({ id: `s${s.start}`, text: streakText(s.length), x: at((s.start + s.end) / 2), row: 'top' as const })),
  ]
}

/** A box in plot pixels (y grows downward). */
export interface Rect {
  x1: number
  x2: number
  y1: number
  y2: number
}

/** The box a placed label covers when its baseline is at `y`. */
export function placedRect(l: PlacedLabel, y: number): Rect {
  const w = labelWidth(l.text)
  const x1 = l.anchor === 'start' ? l.textX : l.anchor === 'end' ? l.textX - w : l.textX - w / 2
  return { x1, x2: x1 + w, y1: y - LABEL_ASCENT, y2: y + 2 }
}

const LABEL_ASCENT = 10
const BAND_LABEL_X = 5

/**
 * League band labels, each at the top left of the part of its band the chart shows. A label sits below
 * `reservedTop` (the streak label row), is left out when its band is too thin to hold it, and is left out
 * when it would overlap a label in `avoid` (best/low) or another band label. `top`/`bottom` and the
 * returned baselines are plot pixels.
 */
export function placeBandLabels(
  bands: { text: string; top: number; bottom: number }[],
  reservedTop: number,
  avoid: Rect[],
): { text: string; y: number }[] {
  const kept: Rect[] = []
  const out: { text: string; y: number }[] = []
  for (const b of bands) {
    const boxTop = Math.max(b.top + 3, reservedTop)
    const box = { x1: BAND_LABEL_X, x2: BAND_LABEL_X + labelWidth(b.text), y1: boxTop, y2: boxTop + LABEL_ASCENT + 2 }
    if (box.y2 > b.bottom - 1) continue
    const hit = (r: Rect) => box.x1 < r.x2 && box.x2 > r.x1 && box.y1 < r.y2 && box.y2 > r.y1
    if (avoid.some(hit) || kept.some(hit)) continue
    kept.push(box)
    out.push({ text: b.text, y: boxTop + LABEL_ASCENT })
  }
  return out
}

/** Match index -> length of the win streak it belongs to. */
export function streakLengths(streaks: Streak[]): Map<number, number> {
  const m = new Map<number, number>()
  for (const s of streaks) for (let i = s.start; i <= s.end; i++) m.set(i, s.length)
  return m
}
