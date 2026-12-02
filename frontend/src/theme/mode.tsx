// Active palette (display-and-onboarding-polish D3/D4). The user's ui.theme setting picks
// Night, Day, or Match Windows ("system"), which follows prefers-color-scheme live
// (WebView2 reports the Windows app mode there).
import { CssBaseline, ThemeProvider } from '@mui/material'
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { buildTheme } from './build'
import { chartFor, tooltipStyleFor } from './chart'
import { palettes, type Palette, type ThemeName } from './tokens'

export type ThemeSetting = 'system' | ThemeName

const DARK_QUERY = '(prefers-color-scheme: dark)'

function hasMatchMedia(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
}

export function resolveThemeName(setting: ThemeSetting | null | undefined, prefersDark: boolean): ThemeName {
  if (setting === 'night' || setting === 'day') return setting
  return prefersDark ? 'night' : 'day'
}

/** Follows the Windows light/dark app mode while the app is open. */
function useSystemDark(): boolean {
  // Without matchMedia (tests): Night, the app's original look.
  const [dark, setDark] = useState(() => (hasMatchMedia() ? window.matchMedia(DARK_QUERY).matches : true))
  useEffect(() => {
    if (!hasMatchMedia()) return
    const mq = window.matchMedia(DARK_QUERY)
    const onChange = () => setDark(mq.matches)
    onChange()
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return dark
}

const PaletteContext = createContext<Palette>(palettes.night)

export function ThemeModeProvider({ setting, children }: { setting: ThemeSetting | null | undefined; children: ReactNode }) {
  const systemDark = useSystemDark()
  const name = resolveThemeName(setting, systemDark)
  const palette = palettes[name]
  const muiTheme = useMemo(() => buildTheme(palette), [palette])
  useEffect(() => {
    document.documentElement.dataset.theme = name
    document.documentElement.style.colorScheme = name === 'day' ? 'light' : 'dark'
  }, [name])
  return (
    <PaletteContext.Provider value={palette}>
      <ThemeProvider theme={muiTheme}>
        <CssBaseline />
        {children}
      </ThemeProvider>
    </PaletteContext.Provider>
  )
}

/** The active palette's color roles. */
export function useTokens(): Palette {
  return useContext(PaletteContext)
}

export function useChart() {
  const p = useTokens()
  return useMemo(() => chartFor(p), [p])
}

export function useTooltipStyle() {
  const p = useTokens()
  return useMemo(() => tooltipStyleFor(p), [p])
}
