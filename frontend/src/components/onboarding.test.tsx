// Import only from Settings (legacy-data-migration "Import available on demand").
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { ThemeModeProvider } from '../theme'

vi.mock('../api/client', () => {
  const settings = {
    window: { width: 1600, height: 1000, x: null, y: null, maximized: false },
    monitor: { point_type: 'mr', show_opponent_name: true, session_start: null, battle_type: 1 },
    sync: { interval_sec: 45 },
    filters: {},
    nav: { panel_open: true, last_screen: 'session' },
    update: { check_on_launch: true, skipped_version: null },
    ui: { theme: 'system' },
  }
  const disabled = { state: 'disabled', logged_in: false, fighter_id: null, last_success_at: null, last_error: null, next_run_at: null }
  return {
    api: {
      meta: vi.fn(async () => ({ version: '0.3.0', characters: [], battle_types: [], current_phase: 14, battle_count: 0, app_started_at: 1, time_format: null })),
      settings: vi.fn(async () => settings),
      updateSettings: vi.fn(async () => settings),
      syncStatus: vi.fn(async () => disabled),
      update: vi.fn(async () => ({ state: 'disabled', current: '0.3.0', latest: null, url: null, notes: null, published_at: null, checked_at: null, error: null, skipped_version: null })),
      importStatus: vi.fn(async () => ({ battle_count: 0, default_path: 'C:\\Users\\me\\Desktop\\LPP6', last_import: null })),
      refresh: vi.fn(),
      login: vi.fn(),
    },
  }
})

beforeAll(() => {
  // useLiveEvents subscribes to server events; nothing is sent in these tests.
  vi.stubGlobal('EventSource', class {
    addEventListener() {}
    close() {}
    onerror: (() => void) | null = null
  })
})

function renderApp(path: string) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ThemeModeProvider setting="night">
        <MemoryRouter initialEntries={[path]}>
          <App />
        </MemoryRouter>
      </ThemeModeProvider>
    </QueryClientProvider>,
  )
}

describe('empty store', () => {
  it('opens no import dialog on first launch', async () => {
    renderApp('/session')
    expect(await screen.findByTestId('empty-store')).toHaveTextContent(
      'No matches yet. Play a ranked match, or import your LPP6 history from Settings.',
    )
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it.each([
    ['/session', 'Session'],
    ['/matchups', 'Matchups'],
    ['/journey', 'Rank Journey'],
    ['/calendar', 'Calendar'],
  ])('%s points to Settings, which offers the import', async (path, title) => {
    renderApp(path)
    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
    const message = await screen.findByTestId('empty-store')
    await userEvent.click(within(message).getByRole('button', { name: 'Settings' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Settings')).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Import from LPP6...' }))
    expect(await screen.findByText('Import from LPP6')).toBeInTheDocument()
  })
})
