// Token values in the shapes Recharts and inline SVG want.
import { mix } from '../lib/contrast'
import { tokens } from './tokens'

export const chart = {
  grid: tokens.border,
  axis: tokens.text.muted,
  axisFontSize: 11,
  line: tokens.accent,
  lineSecondary: tokens.gain,
  tooltip: {
    background: tokens.bg.raised,
    border: `1px solid ${tokens.borderStrong}`,
    color: tokens.text.primary,
    borderRadius: tokens.radius.control,
    fontSize: 12,
  },
  // Alternating league band fills: two near-black steps between card and raised.
  band: [mix(tokens.bg.card, tokens.bg.raised, 0.6), tokens.bg.card] as const,
  bandLabel: tokens.text.muted,
  streak: tokens.gain,
  best: tokens.gain,
  low: tokens.loss,
  // Categorical series for gauge breakdowns (Drive / SA usage).
  series: [
    tokens.you,
    tokens.them,
    tokens.warn,
    tokens.gain,
    tokens.highlight,
    tokens.input.modern,
    tokens.draw,
  ] as const,
}

export const tooltipStyle = {
  contentStyle: {
    background: chart.tooltip.background,
    border: chart.tooltip.border,
    borderRadius: chart.tooltip.borderRadius,
    fontSize: chart.tooltip.fontSize,
  },
  labelStyle: { color: tokens.text.secondary },
  itemStyle: { color: tokens.text.primary },
}
