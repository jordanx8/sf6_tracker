// Palette values in the shapes Recharts and inline SVG want. Built per palette (night or day).
import { mix } from '../lib/contrast'
import type { Palette } from './tokens'

export function chartFor(p: Palette) {
  return {
    grid: p.border,
    axis: p.text.muted,
    axisFontSize: 11,
    line: p.accent,
    lineSecondary: p.gain,
    tooltip: {
      background: p.bg.raised,
      border: `1px solid ${p.borderStrong}`,
      color: p.text.primary,
      borderRadius: p.radius.control,
      fontSize: 12,
    },
    // Alternating league band fills: two steps between card and raised.
    band: [mix(p.bg.card, p.bg.raised, 0.6), p.bg.card] as const,
    bandLabel: p.text.muted,
    streak: p.gain,
    best: p.gain,
    low: p.loss,
    // Categorical series for gauge breakdowns (Drive / SA usage).
    series: [p.you, p.them, p.warn, p.gain, p.highlight, p.input.modern, p.draw] as const,
  }
}

export type ChartStyle = ReturnType<typeof chartFor>

export function tooltipStyleFor(p: Palette) {
  const c = chartFor(p)
  return {
    contentStyle: {
      background: c.tooltip.background,
      border: c.tooltip.border,
      borderRadius: c.tooltip.borderRadius,
      fontSize: c.tooltip.fontSize,
    },
    labelStyle: { color: p.text.secondary },
    itemStyle: { color: p.text.primary },
    // Hover highlight: a raised band on bar charts, a strong-border line on line charts.
    cursor: { fill: p.bg.raised, stroke: p.borderStrong },
  }
}
