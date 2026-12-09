// Matchups opened from a friend's record (friends-list "Record opens the head-to-head battle log").
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { ThemeModeProvider } from '../theme'
import Matchups, { allTimeView } from './Matchups'

// Saved Matchups filters: Phase 14, Rank Match, on the "By League" tab.
const settings = {
  window: { width: 1600, height: 1000, x: null, y: null, maximized: false },
  monitor: { point_type: 'mr', show_opponent_name: true, session_start: null, battle_type: 1 },
  sync: { interval_sec: 45 },
  filters: { matchups: { filters: { phase: 14, battleType: 1 }, mode: 'matches', tab: 2 } },
  nav: { panel_open: true, last_screen: 'matchups' },
  update: { check_on_launch: true, skipped_version: null },
  ui: { theme: 'night' },
}

const rec = { matches: 12, wins: 7, losses: 5, draws: 0, win_rate: 58.33 }

vi.mock('../api/client', () => ({
  api: {
    meta: vi.fn(async () => ({ characters: [], battle_types: [], current_phase: 14, battle_count: 12, app_started_at: 0, version: 't' })),
    seasons: vi.fn(async () => ({
      current: 14,
      phases: [{ phase_id: 14, start_at: 1793516400, end_at: 2147483647, closed: false, has_snapshot: false }],
    })),
    settings: vi.fn(async () => settings),
    updateSettings: vi.fn(async () => settings),
    matchups: vi.fn(async () => ({ pairs: [], by_control: [] })),
    battles: vi.fn(async () => ({ mode: 'matches', summary: rec, group_summary: null, total_items: 0, page: 0, page_size: 1, items: [] })),
    winRateTrend: vi.fn(async () => []),
    winRatesByHour: vi.fn(async () => []),
    winRatesByCharacter: vi.fn(async () => []),
    winRatesByLeague: vi.fn(async () => []),
  },
}))

function renderAt(url: string) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ThemeModeProvider setting="night">
        <MemoryRouter initialEntries={[url]}>
          <Routes><Route path="/matchups" element={<Matchups />} /></Routes>
        </MemoryRouter>
      </ThemeModeProvider>
    </QueryClientProvider>,
  )
}

beforeEach(() => vi.clearAllMocks())

describe('opened from a friend', () => {
  it('shows every phase and battle type on the battle log, without saving any filters', async () => {
    renderAt('/matchups?opponent=1&name=FriendOffline&scope=all')
    expect(await screen.findByText(/Head-to-head vs/)).toHaveTextContent('FriendOffline: 7 W - 5 L (58.33%) across all your matches')
    expect(screen.getByRole('tab', { name: 'Battle Log' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('button', { name: /^When/ })).toHaveTextContent('All Time')
    const sent = vi.mocked(api.battles).mock.calls.map((c) => c[0])
    expect(sent.length).toBeGreaterThan(0)
    for (const f of sent) expect(f).toMatchObject({ phase: null, battle_type: null, opponent_short_id: 1, my_character: null })

    await userEvent.click(screen.getByRole('tab', { name: 'Trend' }))  // edits stay in the one-off view
    await new Promise((r) => setTimeout(r, 600))  // past the 400 ms save debounce
    expect(api.updateSettings).not.toHaveBeenCalled()
  })

  it('goes back to the saved filters when the head-to-head is cleared', async () => {
    renderAt('/matchups?opponent=1&name=FriendOffline&scope=all')
    await screen.findByText(/Head-to-head vs/)
    await userEvent.click(screen.getByRole('button', { name: 'Clear opponent' }))
    await waitFor(() => expect(screen.getByRole('button', { name: /^When/ })).toHaveTextContent('Phase 14'))
    expect(screen.getByRole('button', { name: /^Mode/ })).toHaveTextContent('Rank Match')
    expect(screen.getByRole('tab', { name: 'By League' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByText(/Head-to-head vs/)).toBeNull()
    await new Promise((r) => setTimeout(r, 600))
    expect(api.updateSettings).not.toHaveBeenCalled()
  })

  it('a plain visit uses the saved filters', async () => {
    renderAt('/matchups')
    await waitFor(() => expect(screen.getByRole('button', { name: /^When/ })).toHaveTextContent('Phase 14'))
    expect(vi.mocked(api.battles).mock.calls.at(-1)![0]).toMatchObject({ phase: 14, battle_type: 1 })
  })

  it('allTimeView keeps the aggregation mode and opens the battle log', () => {
    expect(allTimeView({ mode: 'sets' })).toMatchObject({ mode: 'sets', tab: 0, filters: { phase: 'all', battleType: null } })
  })
})
