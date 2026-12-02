import type { ReactNode } from 'react'
import { useSettings } from '../hooks/data'
import { ThemeModeProvider } from '../theme'

/** Applies the user's theme choice (Match Windows until settings load). */
export function ThemeFromSettings({ children }: { children: ReactNode }) {
  const { data: settings } = useSettings()
  return <ThemeModeProvider setting={settings?.ui?.theme ?? 'system'}>{children}</ThemeModeProvider>
}
