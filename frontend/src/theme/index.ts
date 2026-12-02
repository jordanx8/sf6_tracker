import { buildTheme } from './build'
import { night } from './tokens'

export { night, day, palettes, resultColor, deltaColor, type Palette, type ThemeName } from './tokens'
export { chartFor, tooltipStyleFor, type ChartStyle } from './chart'
export { buildTheme } from './build'
export { ThemeModeProvider, useTokens, useChart, useTooltipStyle, resolveThemeName, type ThemeSetting } from './mode'

/** The Night MUI theme, for tests that render outside ThemeModeProvider. */
export const theme = buildTheme(night)
