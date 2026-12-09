// Friends screen (friends-list spec) and its place in the navigation rail (desktop-shell "Navigation shell").
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import type { Friend, FriendsResponse } from '../api/types'
import App from '../App'
import { ago } from '../lib/datetime'
import { locationText } from '../lib/format'
import { resolveScreen } from '../lib/nav'
import { ThemeModeProvider } from '../theme'
import Friends, { filterFriends, headToHeadPath } from './Friends'

const NOW = 1_800_000_000

const settings = {
  window: { width: 1600, height: 1000, x: null, y: null, maximized: false },
  monitor: { point_type: 'mr', show_opponent_name: true, session_start: null, battle_type: 1 },
  sync: { interval_sec: 45 },
  filters: {},
  nav: { panel_open: true, last_screen: 'friends' },
  update: { check_on_launch: true, skipped_version: null },
  ui: { theme: 'night' },
}

vi.mock('../api/client', () => ({
  api: {
    friends: vi.fn(),
    login: vi.fn(async () => ({})),
    meta: vi.fn(async () => ({ version: '0.5.0', characters: [], battle_types: [], current_phase: 14, battle_count: 0, app_started_at: 1, time_format: null })),
    settings: vi.fn(async () => settings),
    updateSettings: vi.fn(async () => settings),
    syncStatus: vi.fn(async () => ({ state: 'idle', logged_in: true, fighter_id: 'Me', last_success_at: null, last_error: null, next_run_at: null })),
    update: vi.fn(async () => ({ state: 'disabled', current: '0.5.0', latest: null, url: null, notes: null, published_at: null, checked_at: null, error: null, skipped_version: null })),
    importStatus: vi.fn(async () => ({ battle_count: 0, default_path: null, last_import: null })),
    refresh: vi.fn(),
  },
}))

const friendsApi = vi.mocked(api.friends)

function friend(over: Partial<Friend>): Friend {
  return {
    short_id: 1, fighter_id: 'Someone', platform: 'PlayStation', online: false, status_code: 1, status_name: 'Offline',
    location: null, last_play_at: NOW - 3 * 3600, friend_since: NOW - 86400 * 30, character_id: 10,
    character_name: 'KEN', league_point: 225000, master_rating: 1569, record: null, ...over,
  }
}

const rec = (wins: number, losses: number, draws = 0) => ({
  matches: wins + losses + draws, wins, losses, draws, win_rate: wins + losses ? Math.round((100 * wins) / (wins + losses)) : null,
})

const LIST: Friend[] = [
  friend({ short_id: 4, fighter_id: 'FriendRoom', online: true, status_code: 4, status_name: 'Custom Room',
    location: { kind: 'room', passcode: true }, last_play_at: NOW - 600 }),
  friend({ short_id: 2, fighter_id: 'FriendMenu', online: true, status_code: 2, status_name: 'Menu' }),
  friend({ short_id: 3, fighter_id: 'FriendHub', online: true, status_code: 3, status_name: 'Battle Hub',
    location: { kind: 'hub', region: 'North America', server: '0042' }, master_rating: 0, league_point: 90000 }),
  friend({ short_id: 1, fighter_id: 'FriendOffline', last_play_at: NOW - 26 * 86400,
    record: { total: rec(7, 5), by_type: { '2': rec(4, 1), '4': rec(3, 4) } } }),
  friend({ short_id: 5, fighter_id: 'FriendTraining', online: true, status_code: 9, status_name: 'Training' }),
  friend({ short_id: 6, fighter_id: 'FriendUnranked', league_point: -1, master_rating: 0, last_play_at: NOW - 40 * 86400 }),
]

function ok(over: Partial<FriendsResponse> = {}): FriendsResponse {
  return { state: 'ok', error: null, fetched_at: NOW - 120, friends: LIST, ...over }
}

beforeAll(() => {
  vi.stubGlobal('EventSource', class {
    addEventListener() {}
    close() {}
    onerror: (() => void) | null = null
  })
})

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true, now: NOW * 1000 })
  friendsApi.mockReset()
  vi.mocked(api.login).mockClear()
})

function renderFriends(client = new QueryClient()) {
  return render(
    <QueryClientProvider client={client}>
      <ThemeModeProvider setting="night">
        <MemoryRouter>
          <Friends />
        </MemoryRouter>
      </ThemeModeProvider>
    </QueryClientProvider>,
  )
}

const rowFor = (name: string) => screen.getAllByTestId('friend-row').find((r) => within(r).queryByText(name))!

describe('friend rows', () => {
  it('shows status, location, last played, main and record for each friend', async () => {
    friendsApi.mockResolvedValue(ok())
    renderFriends()
    await screen.findAllByTestId('friend-row')
    expect(friendsApi).toHaveBeenCalledWith(false)

    const off = rowFor('FriendOffline')
    expect(within(off).getByLabelText('offline')).toBeInTheDocument()
    expect(within(off).getByTestId('friend-status')).toHaveTextContent('Offline')
    expect(within(off).getByTestId('friend-last-played')).toHaveTextContent('Last played 26d ago')
    expect(within(off).getByTestId('friend-main')).toHaveTextContent('KEN')
    expect(off).toHaveTextContent('1,569 MR')
    expect(within(off).getByTestId('friend-record')).toHaveTextContent('7-5')

    const menu = rowFor('FriendMenu')
    expect(within(menu).getByLabelText('online')).toBeInTheDocument()
    expect(within(menu).getByTestId('friend-status')).toHaveTextContent('Menu')
    expect(within(menu).queryByTestId('friend-location')).toBeNull()
    expect(within(menu).getByTestId('friend-last-played')).toHaveTextContent('Last played 3h ago')
    expect(within(menu).getByTestId('friend-record')).toHaveTextContent('No matches')

    expect(within(rowFor('FriendHub')).getByTestId('friend-location')).toHaveTextContent('Battle Hub · North America, server 0042')
    expect(rowFor('FriendHub')).toHaveTextContent('90,000 LP')  // not in Master yet
    expect(within(rowFor('FriendRoom')).getByTestId('friend-location')).toHaveTextContent('Custom room · passcode')
    expect(within(rowFor('FriendTraining')).getByTestId('friend-status')).toHaveTextContent('Training')
    expect(rowFor('FriendTraining')).toHaveTextContent('1,569 MR')

    expect(rowFor('FriendUnranked')).toHaveTextContent('Unranked')
    expect(rowFor('FriendUnranked')).not.toHaveTextContent('-1')
    expect(screen.getByText('4 online · 6 friends')).toBeInTheDocument()
    expect(screen.getByTestId('friends-age')).toHaveTextContent('Checked 2m ago')
  })

  it('shows the record breakdown by battle type on hover', async () => {
    friendsApi.mockResolvedValue(ok())
    renderFriends()
    await screen.findAllByTestId('friend-row')
    await userEvent.hover(within(rowFor('FriendOffline')).getByTestId('friend-record'))
    const tip = await screen.findByTestId('friend-record-breakdown')
    expect(tip).toHaveTextContent('Casual Match: 4-1')
    expect(tip).toHaveTextContent('Custom Room: 3-4')
  })

  it('keeps the order the backend sends (online first, then most recently played)', async () => {
    friendsApi.mockResolvedValue(ok())
    renderFriends()
    const names = (await screen.findAllByTestId('friend-name')).map((n) => n.textContent)
    expect(names).toEqual(['FriendRoom', 'FriendMenu', 'FriendHub', 'FriendOffline', 'FriendTraining', 'FriendUnranked'])
  })
})

describe('fetching and refresh', () => {
  it('refresh asks the backend to skip its cache and resets the age', async () => {
    friendsApi.mockResolvedValueOnce(ok()).mockResolvedValueOnce(ok({ fetched_at: NOW }))
    renderFriends()
    expect(await screen.findByTestId('friends-age')).toHaveTextContent('Checked 2m ago')
    await userEvent.click(screen.getByRole('button', { name: 'Refresh friends' }))
    await waitFor(() => expect(screen.getByTestId('friends-age')).toHaveTextContent('Checked just now'))
    expect(friendsApi).toHaveBeenLastCalledWith(true)
  })

  it('asks again every time the screen opens (the backend decides whether to use its cache)', async () => {
    friendsApi.mockResolvedValue(ok())
    const client = new QueryClient()
    const first = renderFriends(client)
    await screen.findAllByTestId('friend-row')
    first.unmount()
    renderFriends(client)
    await waitFor(() => expect(friendsApi).toHaveBeenCalledTimes(2))
    expect(friendsApi.mock.calls.every((c) => c[0] === false)).toBe(true)
  })
})

describe('states', () => {
  it('says when there are no friends', async () => {
    friendsApi.mockResolvedValue(ok({ friends: [] }))
    renderFriends()
    expect(await screen.findByText('You have no friends on Buckler yet.')).toBeInTheDocument()
  })

  it.each([
    ['logged_out', 'Log in to Buckler to see your friends.'],
    ['session_expired', 'Your Buckler session expired - log in to see your friends.'],
  ] as const)('%s: explains and offers the log-in action without opening a window by itself', async (state, text) => {
    friendsApi.mockResolvedValue(ok({ state, friends: [], fetched_at: null }))
    renderFriends()
    expect(await screen.findByTestId('friends-notice')).toHaveTextContent(text)
    expect(api.login).not.toHaveBeenCalled()
    await userEvent.click(within(screen.getByTestId('friends-notice')).getByRole('button', { name: 'Log in' }))
    expect(api.login).toHaveBeenCalledTimes(1)
  })

  it('keeps the earlier list with its age when a refresh fails', async () => {
    friendsApi.mockResolvedValue(ok({ state: 'offline', error: 'no network', fetched_at: NOW - 600 }))
    renderFriends()
    expect(await screen.findByTestId('friends-notice')).toHaveTextContent("Couldn't reach Buckler - showing the last list.")
    expect(screen.getAllByTestId('friend-row')).toHaveLength(6)
    expect(screen.getByTestId('friends-age')).toHaveTextContent('Checked 10m ago')
  })

  it('reports other fetch errors', async () => {
    friendsApi.mockResolvedValue(ok({ state: 'error', error: 'HTTP 500', friends: [], fetched_at: null }))
    renderFriends()
    expect(await screen.findByTestId('friends-notice')).toHaveTextContent("Couldn't refresh the friend list (HTTP 500).")
    expect(screen.queryByTestId('friends-age')).toBeNull()
  })
})

describe('navigation', () => {
  it('restores the Friends screen and has a rail entry, even with an empty match store', async () => {
    friendsApi.mockResolvedValue(ok())
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ThemeModeProvider setting="night">
          <MemoryRouter initialEntries={['/']}>
            <App />
          </MemoryRouter>
        </ThemeModeProvider>
      </QueryClientProvider>,
    )
    expect(await screen.findByRole('heading', { name: 'Friends' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Friends' })).toHaveAttribute('href', '/friends')
    expect(screen.queryByTestId('empty-store')).toBeNull()
    expect(resolveScreen('friends')).toBe('friends')
  })
})

describe('helpers', () => {
  it('formats ages compactly', () => {
    expect(ago(NOW - 30, NOW)).toBe('just now')
    expect(ago(NOW - 5 * 60, NOW)).toBe('5m ago')
    expect(ago(NOW - 3 * 3600, NOW)).toBe('3h ago')
    expect(ago(NOW - 26 * 86400, NOW)).toBe('26d ago')
    expect(ago(NOW - 3 * 365 * 86400, NOW)).toBe('3y ago')
    expect(ago(null, NOW)).toBe('-')
  })

  it('describes hub and room locations', () => {
    expect(locationText(null)).toBeNull()
    expect(locationText({ kind: 'hub', region: null, server: null })).toBe('Battle Hub')
    expect(locationText({ kind: 'room', passcode: false })).toBe('Custom room · open')
  })
})

describe('search', () => {
  const NAMED: Friend[] = [
    friend({ short_id: 11, fighter_id: 'Ryuken', online: true, status_code: 2, status_name: 'Menu' }),
    friend({ short_id: 12, fighter_id: 'kenji_88' }),
    friend({ short_id: 13, fighter_id: 'Blanka' }),
  ]
  const search = () => screen.getByRole('textbox', { name: 'Search friends' })

  it('filters by part of the fighter name, ignoring case and keeping the order', async () => {
    friendsApi.mockResolvedValue(ok({ friends: NAMED }))
    renderFriends()
    await screen.findAllByTestId('friend-row')
    await userEvent.type(search(), 'KEN')
    expect(screen.getAllByTestId('friend-name').map((n) => n.textContent)).toEqual(['Ryuken', 'kenji_88'])
    expect(screen.getByText('2 of 3 friends')).toBeInTheDocument()
  })

  it('says when nothing matches, and clearing brings everyone back', async () => {
    friendsApi.mockResolvedValue(ok({ friends: NAMED }))
    renderFriends()
    await screen.findAllByTestId('friend-row')
    await userEvent.type(search(), 'zangief')
    expect(screen.queryAllByTestId('friend-row')).toHaveLength(0)
    expect(screen.getByTestId('friends-no-match')).toHaveTextContent('No friends match "zangief".')
    await userEvent.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(screen.getAllByTestId('friend-row')).toHaveLength(3)
    expect(screen.getByText('1 online · 3 friends')).toBeInTheDocument()
  })

  it('does not keep the search after leaving the screen', async () => {
    friendsApi.mockResolvedValue(ok({ friends: NAMED }))
    const client = new QueryClient()
    const first = renderFriends(client)
    await screen.findAllByTestId('friend-row')
    await userEvent.type(search(), 'ken')
    first.unmount()
    renderFriends(client)
    await screen.findAllByTestId('friend-row')
    expect(search()).toHaveValue('')
    expect(screen.getAllByTestId('friend-row')).toHaveLength(3)
  })

  it('filterFriends ignores surrounding spaces', () => {
    expect(filterFriends(NAMED, '  blan ').map((f) => f.fighter_id)).toEqual(['Blanka'])
    expect(filterFriends(NAMED, '')).toBe(NAMED)
  })
})

describe('record link', () => {
  function Where() {
    const loc = useLocation()
    return <div data-testid="where">{loc.pathname + loc.search}</div>
  }

  it('opens the all-time head-to-head battle log in Matchups', async () => {
    friendsApi.mockResolvedValue(ok())
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ThemeModeProvider setting="night">
          <MemoryRouter initialEntries={['/friends']}>
            <Routes>
              <Route path="/friends" element={<Friends />} />
              <Route path="/matchups" element={<Where />} />
            </Routes>
          </MemoryRouter>
        </ThemeModeProvider>
      </QueryClientProvider>,
    )
    await screen.findAllByTestId('friend-row')
    await userEvent.click(screen.getByRole('button', { name: 'Show matches vs FriendOffline' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/matchups?opponent=1&name=FriendOffline&scope=all')
  })

  it('has no link for a friend with no matches', async () => {
    friendsApi.mockResolvedValue(ok())
    renderFriends()
    await screen.findAllByTestId('friend-row')
    expect(within(rowFor('FriendMenu')).queryByTestId('friend-record-link')).toBeNull()
    expect(within(rowFor('FriendMenu')).queryByRole('button')).toBeNull()
  })

  it('encodes the fighter name', () => {
    expect(headToHeadPath({ short_id: 9, fighter_id: 'a&b c' })).toBe('/matchups?opponent=9&name=a%26b+c&scope=all')
  })
})
