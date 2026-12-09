// Rank Journey uses ranked matches only (point-history "Point progression chart").
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { ThemeModeProvider } from '../theme'
import Journey from './Journey'

// Saved by an older version that had a Mode chip and allowed All Characters: All Match, all characters.
const settings = {
  window: { width: 1600, height: 1000, x: null, y: null, maximized: false },
  monitor: { point_type: 'mr', show_opponent_name: true, session_start: null, battle_type: 1 },
  sync: { interval_sec: 45 },
  filters: { journey: { filters: { phase: 14, battleType: null }, pointType: 'mr' } },
  nav: { panel_open: true, last_screen: 'journey' },
  update: { check_on_launch: true, skipped_version: null },
  ui: { theme: 'night' },
}

vi.mock('../api/client', () => ({
  api: {
    monitor: vi.fn(async () => ({ me: { character_id: 22 } })),
    meta: vi.fn(async () => ({ characters: [
      { character_id: 22, alpha: 'AKUMA', tool_name: '', sort: 0, name: 'AKUMA' },
      { character_id: 7, alpha: 'JP', tool_name: '', sort: 1, name: 'JP' },
      { character_id: 10, alpha: 'KEN', tool_name: '', sort: 2, name: 'KEN' },
      { character_id: 2, alpha: 'LUKE', tool_name: '', sort: 3, name: 'LUKE' },
    ], battle_types: [], current_phase: 14, battle_count: 0, app_started_at: 0, version: 't' })),
    seasons: vi.fn(async () => ({
      current: 14,
      phases: [{ phase_id: 14, start_at: 1793516400, end_at: 2147483647, closed: false, has_snapshot: false }],
    })),
    settings: vi.fn(async () => settings),
    updateSettings: vi.fn(async () => settings),
    points: vi.fn(async () => ({
      point_type: 'mr',
      summary: { matches: 30, wins: 16, losses: 14, draws: 0, win_rate: 53.33 },
      series: [
        { uploaded_at: 1796000000, value: 1500, result: 1, opponent_character_id: 7, my_character_id: 22 },
        { uploaded_at: 1796000300, value: 1512, result: 1, opponent_character_id: 10, my_character_id: 22 },
      ],
      stats: { current: 1512, change: 12, min: { value: 1500, at: 1796000000 }, max: { value: 1512, at: 1796000300 }, avg: 1506 },
      by_opponent_character: [
        { character_id: 7, matches: 20, wins: 9, losses: 11, draws: 0, win_rate: 45 },
        { character_id: 10, matches: 6, wins: 5, losses: 1, draws: 0, win_rate: 83.33 },
        { character_id: 2, matches: 4, wins: 2, losses: 2, draws: 0, win_rate: 50 },
      ],
      streaks: { max_win_streak: 7, max_lose_streak: 5 },
    })),
  },
}))

beforeEach(() => vi.clearAllMocks())

function renderJourney() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ThemeModeProvider setting="night">
        <MemoryRouter><Journey /></MemoryRouter>
      </ThemeModeProvider>
    </QueryClientProvider>,
  )
}

const opponentOrder = () =>
  [...screen.getByTestId('opponent-table').querySelectorAll('tbody tr')].map((r) => r.querySelector('td')!.textContent)

describe('Rank Journey', () => {
  it('shows the longest win and lose streaks', async () => {
    renderJourney()
    expect(await screen.findByTestId('longest-streaks')).toHaveTextContent('7 W · 5 L')
    expect(screen.getByLabelText('Longest win streak 7, longest lose streak 5')).toBeInTheDocument()
  })

  it('sorts the opponent table by any column, and reverses on a second click', async () => {
    renderJourney()
    await screen.findByTestId('opponent-table')
    expect(opponentOrder()).toEqual(['JP', 'KEN', 'LUKE']) // most matches first
    await userEvent.click(screen.getByRole('button', { name: 'Win Rate' }))
    expect(opponentOrder()).toEqual(['KEN', 'LUKE', 'JP'])
    await userEvent.click(screen.getByRole('button', { name: 'Win Rate' }))
    expect(opponentOrder()).toEqual(['JP', 'LUKE', 'KEN'])
    await userEvent.click(screen.getByRole('button', { name: 'Opponent Character' }))
    expect(opponentOrder()).toEqual(['JP', 'KEN', 'LUKE'])
    await userEvent.click(screen.getByRole('button', { name: 'Losses' }))
    expect(opponentOrder()).toEqual(['JP', 'LUKE', 'KEN'])
  })

  it('always asks for Rank Match for one character, with no Mode chip or All Characters, even with old filters saved', async () => {
    renderJourney()
    await waitFor(() => expect(api.points).toHaveBeenCalled())
    for (const [filters] of vi.mocked(api.points).mock.calls) expect(filters).toMatchObject({ phase: 14, battle_type: 1 })
    expect(screen.queryByText('Mode')).toBeNull()
    // One character at a time: the latest ranked match's, since none was saved, and no "All Characters".
    expect(api.monitor).toHaveBeenCalledWith(1)
    await waitFor(() => expect(vi.mocked(api.points).mock.calls.at(-1)![0]).toMatchObject({ my_character: 22 }))
    expect(screen.getByRole('button', { name: 'Character: AKUMA' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Character: AKUMA' }))
    await userEvent.click(await screen.findByRole('combobox', { name: 'My Character' }))
    expect(screen.getByRole('option', { name: 'JP' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'All Characters' })).toBeNull()
  })
})
