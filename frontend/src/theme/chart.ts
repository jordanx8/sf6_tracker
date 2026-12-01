// Token values in the shapes Recharts and inline SVG want.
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
  band: ['#17213a', '#141b2e'] as const, // alternating league band fills
  bandLabel: tokens.text.muted,
  streak: tokens.gain,
  best: tokens.gain,
  low: tokens.loss,
  // Categorical series for gauge breakdowns (Drive / SA usage).
  series: ['#4f8cff', '#e2647a', '#f2b75b', '#4fd1a5', '#5fc3f0', '#b48cff', '#8a94ad'] as const,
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
