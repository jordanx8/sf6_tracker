// Screen routes, and migration of names saved by the pre-redesign layout.
import type { SettingsData } from '../api/types'

export type ScreenId = 'session' | 'matchups' | 'journey' | 'calendar' | 'friends'

export const SCREEN_LABELS: Record<ScreenId, string> = {
  session: 'Session',
  matchups: 'Matchups',
  journey: 'Rank Journey',
  calendar: 'Calendar',
  friends: 'Friends',
}

/** Old screen name -> new screen id (desktop-shell "Saved screen survives the rename"). */
export const LEGACY_SCREENS: Record<string, ScreenId> = {
  monitor: 'session',
  analytics: 'matchups',
  points: 'journey',
  seasons: 'calendar',
}

export function resolveScreen(saved: string | null | undefined): ScreenId {
  if (!saved) return 'session'
  if (saved in SCREEN_LABELS) return saved as ScreenId
  return LEGACY_SCREENS[saved] ?? 'session'
}

const LEGACY_FILTER_KEY: Partial<Record<ScreenId, string>> = { matchups: 'analytics', journey: 'points' }

/** Saved filters for a screen, falling back to what the old layout saved. */
export function savedFilters<T>(settings: SettingsData | undefined, screen: ScreenId): Partial<T> | undefined {
  const f = settings?.filters ?? {}
  const legacy = LEGACY_FILTER_KEY[screen]
  return (f[screen] ?? (legacy ? f[legacy] : undefined)) as Partial<T> | undefined
}
