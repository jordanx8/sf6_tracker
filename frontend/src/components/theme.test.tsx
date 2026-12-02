// Theme choice (ui-theme "Theme choice"): Match Windows by default, live switching, no reload.
import { useTheme } from '@mui/material'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { day, night, resolveThemeName, useTokens } from '../theme'
import { ThemeSelect } from './SettingsDialog'
import { ThemeFromSettings } from './ThemeFromSettings'

const settings: { ui: { theme: string } } = { ui: { theme: 'system' } }

vi.mock('../api/client', () => ({
  api: {
    settings: vi.fn(async () => structuredClone(settings)),
    updateSettings: vi.fn(async (patch: { ui?: { theme: string } }) => {
      Object.assign(settings.ui, patch.ui)
      return structuredClone(settings)
    }),
  },
}))

/** A controllable prefers-color-scheme, like WebView2 reporting the Windows app mode. */
function fakeColorScheme(dark: boolean) {
  const listeners = new Set<() => void>()
  const mq = {
    get matches() { return dark },
    media: '(prefers-color-scheme: dark)',
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  }
  vi.stubGlobal('matchMedia', vi.fn(() => mq))
  return {
    set(next: boolean) {
      dark = next
      act(() => listeners.forEach((fn) => fn()))
    },
  }
}

function Probe() {
  const tokens = useTokens()
  const mui = useTheme()
  return <div data-testid="probe" data-mode={tokens.mode} data-mui={mui.palette.mode} data-bg={mui.palette.background.default} />
}

function renderApp() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ThemeFromSettings>
        <Probe />
        <ThemeSelect />
      </ThemeFromSettings>
    </QueryClientProvider>,
  )
}

const probe = () => screen.getByTestId('probe')

afterEach(() => {
  vi.unstubAllGlobals()
  settings.ui.theme = 'system'
})

describe('theme choice', () => {
  it('resolves each setting', () => {
    expect(resolveThemeName('system', true)).toBe('night')
    expect(resolveThemeName('system', false)).toBe('day')
    expect(resolveThemeName('night', false)).toBe('night')
    expect(resolveThemeName('day', true)).toBe('day')
    expect(resolveThemeName(undefined, false)).toBe('day')
  })

  it('defaults to Match Windows and uses Day on a light desktop', async () => {
    fakeColorScheme(false)
    renderApp()
    await waitFor(() => expect(probe()).toHaveAttribute('data-mode', 'day'))
    expect(probe()).toHaveAttribute('data-mui', 'light')
    expect(probe()).toHaveAttribute('data-bg', day.bg.page)
    expect(screen.getByTestId('theme-select')).toHaveValue('system')
  })

  it('follows Windows switching to dark while open', async () => {
    const scheme = fakeColorScheme(false)
    renderApp()
    await waitFor(() => expect(probe()).toHaveAttribute('data-mode', 'day'))
    scheme.set(true)
    expect(probe()).toHaveAttribute('data-mode', 'night')
    expect(probe()).toHaveAttribute('data-bg', night.bg.page)
    expect(document.documentElement.dataset.theme).toBe('night')
  })

  it('switches from the Theme select without a reload, and a fixed choice ignores Windows', async () => {
    const scheme = fakeColorScheme(true)
    const { api } = await import('../api/client')
    renderApp()
    await waitFor(() => expect(probe()).toHaveAttribute('data-mode', 'night'))
    await userEvent.click(screen.getByRole('combobox', { name: 'Theme' }))
    await userEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Day' }))
    expect(api.updateSettings).toHaveBeenCalledWith({ ui: { theme: 'day' } })
    await waitFor(() => expect(probe()).toHaveAttribute('data-mode', 'day'))
    scheme.set(true)
    expect(probe()).toHaveAttribute('data-mode', 'day')
  })
})
