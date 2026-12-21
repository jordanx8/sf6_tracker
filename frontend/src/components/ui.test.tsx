import { ThemeProvider } from '@mui/material'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState, type ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { BattleLogResponse, Character, MonitorData, RecentBattle, SeasonList } from '../api/types'
import { Headline, HistoryRow, MomentumCard, ScoutingCard, SetStrip } from '../screens/Session'
import { ChartTooltip, JourneyChart } from '../screens/Journey'
import { CharacterCell } from './analyticsTabs'
import { momentum } from '../lib/momentum'
import { night as tokens, theme } from '../theme'
import { AppMark } from './AppMark'
import { Num, OpponentName, ResultBadge, SetMarker } from './common'
import { defaultFilters, toApiFilters, type FilterState } from './filterControls'
import { FilterChips } from './FilterChips'
import { HeatGrid, type Pair, type Selection } from './HeatGrid'
import { ViewModeSelect } from './ViewModeSelect'
import type { ViewMode } from '../api/client'

const wrap = (ui: ReactNode) => render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>)

const CHARS = new Map<number, Character>(
  [[22, 'AKUMA'], [7, 'JP'], [10, 'KEN'], [34, 'ARJUN'], [32, 'INGRID']].map(([id, name]) => [
    id as number,
    { character_id: id as number, alpha: name as string, tool_name: '', sort: 0, name: name as string },
  ]),
)
const seasons: SeasonList = {
  current: 14,
  phases: [
    { phase_id: 14, start_at: 1793516400, end_at: 1801468799, closed: false, has_snapshot: false },
    { phase_id: 13, start_at: 1785567600, end_at: 1793516399, closed: true, has_snapshot: true },
  ],
}

// ------------------------------------------------------------ app icon

describe('AppMark', () => {
  it('shows the app icon with an accessible name', () => {
    wrap(<AppMark />)
    const img = screen.getByRole('img', { name: 'SF6 Tracker' })
    expect(img.getAttribute('src')).toMatch(/app-icon|svg/)
  })
})

// ------------------------------------------------------------ 1.3 / 1.5

describe('Num and result cues', () => {
  it('renders fixed-width digits', () => {
    wrap(<Num>1,619</Num>)
    const el = screen.getByText('1,619')
    expect(el).toHaveAttribute('data-num')
    expect(getComputedStyle(el).fontFamily).toMatch(/Mono|Consolas|monospace/)
    expect(getComputedStyle(el).fontVariantNumeric).toBe('tabular-nums')
  })

  it('labels results in text, not just color', () => {
    wrap(<><ResultBadge result={1} /><ResultBadge result={2} /><ResultBadge result={0} /></>)
    expect(screen.getByText('WIN')).toBeInTheDocument()
    expect(screen.getByText('LOSE')).toBeInTheDocument()
    expect(screen.getByText('DRAW')).toBeInTheDocument()
  })

  it('gives set markers an accessible result', () => {
    wrap(<><SetMarker result={1} title="2-0 vs A" /><SetMarker result={2} /></>)
    expect(screen.getByRole('img', { name: 'WIN, 2-0 vs A' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'LOSE' })).toBeInTheDocument()
  })
})

// ------------------------------------------------------------ 2.3 filter chips (ported FilterPanel tests)

function ChipsHarness({ onChange }: { onChange: (f: FilterState) => void }) {
  const [value, setValue] = useState(defaultFilters(14))
  return (
    <FilterChips value={value} onChange={(v) => { setValue(v); onChange(v) }}
      characters={[{ id: 22, name: 'AKUMA' }, { id: 7, name: 'JP' }]} seasons={seasons} />
  )
}

async function chooseIn(chip: RegExp, label: string, option: string) {
  await userEvent.click(screen.getByRole('button', { name: chip }))
  const dialog = await screen.findByRole('dialog')
  await userEvent.click(within(dialog).getByRole('combobox', { name: new RegExp(`^${label}`) }))
  await userEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: option }))
  await userEvent.keyboard('{Escape}')
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
}

describe('FilterChips', () => {
  it('defaults to the current phase and Rank Match', () => {
    wrap(<ChipsHarness onChange={() => {}} />)
    expect(screen.getByRole('button', { name: /^When/ })).toHaveTextContent('Phase 14')
    expect(screen.getByRole('button', { name: /^Mode/ })).toHaveTextContent('Rank Match')
  })

  it('maps chip selections to API filters', async () => {
    const onChange = vi.fn()
    wrap(<ChipsHarness onChange={onChange} />)
    await chooseIn(/^Me/, 'My Character', 'AKUMA')
    await chooseIn(/^vs/, 'Opponent Character', 'JP')
    await chooseIn(/^When/, 'Date', 'Phase 13')
    await chooseIn(/^Mode/, 'Battle Type', 'Battle Hub')
    await userEvent.click(screen.getByRole('button', { name: /^Their Input/ }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('checkbox', { name: 'Classic' }))
    const last: FilterState = onChange.mock.calls.at(-1)![0]
    expect(toApiFilters(last)).toEqual({
      my_character: 22, opponent_characters: [7], phase: 13, date_from: null, date_to: null, battle_type: 3, opponent_input_types: [1],
    })
  })

  it('shows the chosen values on the chips', async () => {
    wrap(<ChipsHarness onChange={() => {}} />)
    await chooseIn(/^When/, 'Date', 'All Time')
    await chooseIn(/^Mode/, 'Battle Type', 'All Match')
    expect(screen.getByRole('button', { name: /^When/ })).toHaveTextContent('All Time')
    expect(screen.getByRole('button', { name: /^Mode/ })).toHaveTextContent('All Match')
  })

  it('custom range shows date inputs', async () => {
    wrap(<ChipsHarness onChange={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: /^When/ }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('combobox', { name: /^Date/ }))
    await userEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Custom Range' }))
    expect(within(dialog).getByLabelText('From')).toBeInTheDocument()
    expect(within(dialog).getByLabelText('To')).toBeInTheDocument()
  })
})

describe('ViewModeSelect and OpponentName', () => {
  it('switches aggregation modes', async () => {
    const onChange = vi.fn()
    function H() {
      const [v, setV] = useState<ViewMode>('matches')
      return <ViewModeSelect value={v} onChange={(m) => { setV(m); onChange(m) }} />
    }
    wrap(<H />)
    await userEvent.click(screen.getByRole('combobox', { name: 'Aggregation' }))
    await userEvent.click(screen.getByRole('option', { name: 'Aggregate consecutive matches' }))
    expect(onChange).toHaveBeenLastCalledWith('sets')
  })

  it('masks names when hidden', async () => {
    const onClick = vi.fn()
    wrap(<OpponentName name="Opponent_A" hidden onClick={onClick} />)
    const el = screen.getByTestId('opponent-name')
    expect(el).toHaveTextContent('••••••')
    await userEvent.click(el)
    expect(onClick).not.toHaveBeenCalled()
  })
})

// ------------------------------------------------------------ 3.1 / 3.2 / 3.3 / 3.4 session

const historyBattle = (i: number, over: Partial<RecentBattle>): RecentBattle => ({
  replay_id: `R${i}`, uploaded_at: 1796000000 + i * 120, battle_type: 1, result: 1,
  my_character_id: 22, my_input_type: 0, my_lp: 0, my_mr: 0,
  opponent_name: 'DaneBR', opponent_short_id: 9, opponent_character_id: 7, opponent_input_type: 0,
  opponent_lp: 0, opponent_mr: 0, my_round_wins: 2, opponent_round_wins: 1,
  my_random_pick: false, opponent_random_pick: false,
  set_wins: 0, set_losses: 0, lp_change: null, mr_change: null,
  ...over,
} as RecentBattle)

describe('Session battle history', () => {
  const row = (b: RecentBattle, kind: 'lp' | 'mr' = 'mr') => <HistoryRow b={b} kind={kind} chars={CHARS} showName />

  it('shows the running set score, not the round score', () => {
    const set = [
      historyBattle(2, { result: 1, set_wins: 2, set_losses: 1 }),
      historyBattle(1, { result: 1, set_wins: 1, set_losses: 1 }),
      historyBattle(0, { result: 2, set_wins: 0, set_losses: 1, my_round_wins: 0, opponent_round_wins: 2 }),
    ]
    wrap(<>{set.map((b) => <div key={b.replay_id}>{row(b)}</div>)}</>)
    expect(screen.getAllByTestId('set-score').map((e) => e.textContent)).toEqual(['2-1', '1-1', '0-1'])
  })

  it('shows the change for the LP/MR toggle, and nothing when it is unknown', () => {
    const b = historyBattle(0, { mr_change: 12, lp_change: 87 })
    const { rerender } = wrap(row(b, 'mr'))
    expect(screen.getByTestId('point-change')).toHaveTextContent('+12')
    rerender(<ThemeProvider theme={theme}>{row(b, 'lp')}</ThemeProvider>)
    expect(screen.getByTestId('point-change')).toHaveTextContent('+87')
    rerender(<ThemeProvider theme={theme}>{row(historyBattle(1, { mr_change: -14 }), 'mr')}</ThemeProvider>)
    expect(screen.getByTestId('point-change')).toHaveTextContent('-14')
    rerender(<ThemeProvider theme={theme}>{row(historyBattle(2, {}), 'mr')}</ThemeProvider>)
    expect(screen.getByTestId('point-change')).toBeEmptyDOMElement()
  })

  it('keeps the round score in the hover text', () => {
    wrap(row(historyBattle(0, { my_round_wins: 2, opponent_round_wins: 1 })))
    expect(screen.getByTestId('history-row').getAttribute('title')).toMatch(/ · rounds 2-1$/)
  })
})

describe('Session pieces', () => {
  it('headline shows value, change and the session trend', () => {
    wrap(<Headline value={1619} delta={19} kind="mr" trend={[1600, 1610, 1602, 1619]} character="AKUMA" />)
    expect(screen.getByTestId('headline-value')).toHaveTextContent('1,619')
    expect(screen.getByTestId('headline-delta')).toHaveTextContent('+19 this session')
    expect(screen.getByTestId('headline-trend')).toHaveAttribute('data-points', '1600,1610,1602,1619')
  })

  it('headline shows the phase peak', () => {
    wrap(<Headline value={1619} delta={19} kind="mr" trend={[]} character="AKUMA" peak={{ peak_mr: 1642, source: 'buckler' }} />)
    expect(screen.getByTestId('headline-peak')).toHaveTextContent('Peak this phase 1,642 MR')
    expect(screen.queryByTestId('peak-from-matches')).toBeNull()
  })

  it('headline marks a peak from stored matches, with a tooltip', async () => {
    wrap(<Headline value={1500} delta={0} kind="lp" trend={[]} character="AKUMA" peak={{ peak_mr: 1630, source: 'matches' }} />)
    expect(screen.getByTestId('headline-peak')).toHaveTextContent('Peak this phase 1,630 MR')
    const note = screen.getByTestId('peak-from-matches')
    expect(note).toHaveTextContent('from matches')
    await userEvent.hover(note)
    expect(await screen.findByRole('tooltip')).toHaveTextContent(/highest MR in your stored matches/)
  })

  it('headline without a known peak shows no peak line', () => {
    wrap(<Headline value={1600} delta={0} kind="mr" trend={[]} character="AKUMA" peak={null} />)
    expect(screen.queryByTestId('headline-peak')).toBeNull()
  })

  it('headline shows the session record large, with matches and win rate', () => {
    wrap(<Headline value={1619} delta={19} kind="mr" trend={[]} character="AKUMA"
      session={{ matches: 18, wins: 10, losses: 8, draws: 0, win_rate: 55.56 }} />)
    const s = screen.getByTestId('headline-session')
    expect(s).toHaveTextContent('This session')
    expect(s).toHaveTextContent('10-8')
    expect(s).toHaveTextContent('18 matches · 55.56%')
  })

  it('headline session record with no matches yet', () => {
    wrap(<Headline value={1600} delta={0} kind="mr" trend={[]} character="AKUMA"
      session={{ matches: 0, wins: 0, losses: 0, draws: 0, win_rate: null }} />)
    expect(screen.getByTestId('headline-session')).toHaveTextContent('0-0No matches yet')
  })

  it('headline with no session matches shows 0 and no trend', () => {
    wrap(<Headline value={1600} delta={0} kind="mr" trend={[]} character="AKUMA" />)
    expect(screen.getByTestId('headline-delta')).toHaveTextContent('0 this session')
    expect(screen.getByText(/trend appears after your first match/)).toBeInTheDocument()
  })

  it('set strip shows sets in order with record and rate', () => {
    const mk = (i: number, result: number) => ({ replay_id: `s${i}`, uploaded_at: i, result, wins: result === 1 ? 2 : 0, losses: result === 1 ? 0 : 2, opponent_name: `O${i}` })
    const log = {
      items: [mk(4, 1), mk(3, 2), mk(2, 1), mk(1, 1)], // newest first, as the API returns
      group_summary: { matches: 4, wins: 3, losses: 1, draws: 0, win_rate: 75 },
    } as unknown as BattleLogResponse
    wrap(<SetStrip log={log} />)
    const markers = within(screen.getByTestId('set-strip')).getAllByRole('img')
    expect(markers.map((m) => m.getAttribute('data-result'))).toEqual(['WIN', 'WIN', 'LOSE', 'WIN'])
    expect(screen.getByTestId('set-record')).toHaveTextContent('3-1 · 75%')
  })

  it('momentum card states its evidence', () => {
    wrap(<MomentumCard m={momentum([2, 1, 1, 1])} />)
    expect(screen.getByTestId('momentum-label')).toHaveTextContent('On a roll')
    expect(screen.getByTestId('momentum-evidence')).toHaveTextContent('3 wins in a row')
  })

  const monitor = {
    phase: 14,
    me: { fighter_id: 'TestPlayer' },
    opponent: {
      short_id: 5, name: 'Opponent_A', character_id: 7, input_type: 1, lp: 83905, mr: 1599,
      head_to_head: { matches: 9, wins: 6, losses: 3, draws: 0, win_rate: 66.67 },
      profile: { short_id: 5, fighter_id: 'Opponent_A', play_counts: { rank: 21496, casual: 0, hub: 0, custom: 4814 } },
      character_usage: [
        { season_id: 14, character_id: 32, battle_count: 233, win_count: 134, win_rate: 57.5, master_rating: 1718, max_master_rating: 1740, league_point: 0, league_rank: 36 },
        { season_id: 14, character_id: 7, battle_count: 96, win_count: 50, win_rate: 52, master_rating: 1591, max_master_rating: 1648, league_point: 0, league_rank: 36 },
      ],
      profile_fetched_at: 1,
    },
  } as unknown as MonitorData

  it('scouting card shows record and mains with peak MR', () => {
    wrap(<ScoutingCard data={monitor} chars={CHARS} showName />)
    expect(screen.getByTestId('scouting-record')).toHaveTextContent('6 - 3')
    expect(screen.getByTestId('scouting-mains')).toHaveTextContent('INGRID 1,718 (peak 1,740)')
    expect(screen.getByTestId('opponent-name')).toHaveTextContent('Opponent_A')
  })

  it('scouting card is outlined in the opponent color and splits the record you/them', () => {
    wrap(<ScoutingCard data={monitor} chars={CHARS} showName />)
    const toRgb = (hex: string) => {
      const n = parseInt(hex.slice(1), 16)
      return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`
    }
    expect(getComputedStyle(screen.getByTestId('scouting-card')).borderColor).toBe(toRgb(tokens.them))
    expect(getComputedStyle(screen.getByTestId('record-you')).color).toBe(toRgb(tokens.you))
    expect(getComputedStyle(screen.getByTestId('record-them')).color).toBe(toRgb(tokens.them))
    expect(getComputedStyle(screen.getByTestId('opponent-name')).color).toBe(toRgb(tokens.them))
  })

  it('scouting card respects the name toggle', () => {
    wrap(<ScoutingCard data={monitor} chars={CHARS} showName={false} />)
    expect(screen.getByTestId('opponent-name')).toHaveTextContent('••••••')
    expect(screen.queryByText('Opponent_A')).not.toBeInTheDocument()
  })
})

// ------------------------------------------------------------ 4.2 / 4.3 heat grid

const PAIRS: Pair[] = [
  { my_character_id: 22, opponent_character_id: 7, matches: 3, wins: 2, losses: 1, draws: 0, win_rate: 66.67 },
  { my_character_id: 22, opponent_character_id: 10, matches: 12, wins: 5, losses: 7, draws: 0, win_rate: 41.67 },
  { my_character_id: 34, opponent_character_id: 7, matches: 2, wins: 1, losses: 1, draws: 0, win_rate: 50 },
]

describe('HeatGrid', () => {
  it('prints win rates and marks unplayed pairs', () => {
    wrap(<HeatGrid pairs={PAIRS} chars={CHARS} selected={null} onSelect={() => {}} />)
    expect(screen.getByRole('gridcell', { name: 'AKUMA vs JP: 2-1, 67%' })).toHaveTextContent('67')
    const empty = screen.getByRole('gridcell', { name: 'ARJUN vs KEN: no matches' })
    expect(empty).toHaveTextContent('--')
  })

  it('orders rows and columns by matches played', () => {
    wrap(<HeatGrid pairs={PAIRS} chars={CHARS} selected={null} onSelect={() => {}} />)
    const cells = screen.getAllByRole('gridcell').map((c) => c.getAttribute('data-cell'))
    expect(cells[0]).toBe('22:10') // AKUMA (17 games) first, KEN (12) first column
  })

  it('selects and clears a cell', async () => {
    const onSelect = vi.fn()
    function H() {
      const [sel, setSel] = useState<Selection | null>(null)
      return <HeatGrid pairs={PAIRS} chars={CHARS} selected={sel} onSelect={(s) => { setSel(s); onSelect(s) }} />
    }
    wrap(<H />)
    const cell = screen.getByRole('gridcell', { name: /AKUMA vs JP/ })
    await userEvent.click(cell)
    expect(onSelect).toHaveBeenLastCalledWith({ my: 22, opp: 7 })
    expect(cell).toHaveAttribute('aria-selected', 'true')
    await userEvent.click(cell)
    expect(onSelect).toHaveBeenLastCalledWith(null)
  })
})

// ------------------------------------------------------------ 5.2 journey bands

describe('JourneyChart', () => {
  it('draws Platinum 5 and Diamond 1 bands for a line crossing 19,000', () => {
    const series = [18920, 19000, 19263, 19448, 19263].map((value, i) => ({ uploaded_at: 1000 + i, value, result: 1, opponent_character_id: 7, my_character_id: 34 }))
    wrap(<JourneyChart series={series} kind="lp" chars={CHARS} />)
    expect(screen.getByTestId('journey-chart')).toHaveAttribute('data-bands', 'Platinum 5|Diamond 1')
    expect(screen.getByTestId('journey-chart')).toHaveAttribute('data-streaks', '5')
  })

  it('shades every streak but only labels the ones that fit', async () => {
    // 400 matches: win streaks of 4, 12, 4 packed together, then a 5 far away; the line drifts up to its best at the end.
    const results = Array.from({ length: 400 }, () => 2)
    const win = (from: number, n: number) => { for (let i = from; i < from + n; i++) results[i] = 1 }
    win(100, 4); win(105, 12); win(118, 4); win(300, 5)
    let v = 1500
    const series = results.map((result, i) => ({ uploaded_at: 1000 + i, value: (v += result === 1 ? 10 : i % 2 ? -2 : 3), result, opponent_character_id: 7, my_character_id: 34 }))
    wrap(<JourneyChart series={series} kind="mr" chars={CHARS} />)
    expect(screen.getByTestId('journey-chart')).toHaveAttribute('data-streaks', '4,12,4,5')
    const labels = await screen.findByTestId('journey-labels')
    const shown = [...labels.querySelectorAll('text')].map((t) => t.getAttribute('data-label'))
    expect(shown).toContain('s105')  // the 12-win streak
    expect(shown).toContain('s300')
    expect(shown).not.toContain('s100')  // squeezed out by its longer neighbour
    expect(shown).toEqual(expect.arrayContaining(['best', 'low']))
  })
})

describe('battle log character cell', () => {
  it('marks a Random pick with a dice and a "Picked Random" tooltip', async () => {
    wrap(<CharacterCell id={7} random chars={CHARS} />)
    expect(screen.getByText('JP')).toBeInTheDocument()
    await userEvent.hover(screen.getByTestId('random-pick'))
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Picked Random')
  })

  it('shows no marker for a normal pick', () => {
    wrap(<CharacterCell id={7} random={false} chars={CHARS} />)
    expect(screen.queryByTestId('random-pick')).toBeNull()
  })
})

describe('Journey tooltip', () => {
  const point = { uploaded_at: 1000, value: 1600, result: 1, opponent_character_id: 7, my_character_id: 34 }

  it('names the win streak the hovered match belongs to', () => {
    wrap(<ChartTooltip active payload={[{ payload: { ...point, idx: 3 } }]} chars={CHARS} unit="MR" streakAt={new Map([[3, 4]])} />)
    expect(screen.getByTestId('tooltip-streak')).toHaveTextContent('4-win streak')
  })

  it('says nothing about streaks outside one', () => {
    wrap(<ChartTooltip active payload={[{ payload: { ...point, idx: 9 } }]} chars={CHARS} unit="MR" streakAt={new Map([[3, 4]])} />)
    expect(screen.queryByTestId('tooltip-streak')).toBeNull()
  })
})

// ------------------------------------------------------------ 6.1 calendar phase switching

vi.mock('../api/client', () => ({
  api: {
    meta: vi.fn(async () => ({ characters: [], battle_types: [], current_phase: 14, battle_count: 1, app_started_at: 0, version: 't' })),
    seasons: vi.fn(async () => ({
      current: 14,
      phases: [
        { phase_id: 14, start_at: 1793516400, end_at: 2147483647, closed: false, has_snapshot: false },
        { phase_id: 13, start_at: 1785567600, end_at: 1793516399, closed: true, has_snapshot: true },
        { phase_id: 12, start_at: 1777618800, end_at: 1785567599, closed: true, has_snapshot: true },
      ],
    })),
    winRateTrend: vi.fn(async () => []),
    winRatesByHour: vi.fn(async () => []),
    season: vi.fn(async (p: number) => ({ phase_id: p, snapshot: [], snapshot_source: null, totals: { matches: p, wins: 0, losses: 0, draws: 0, win_rate: null }, by_battle_type: [], by_character: [] })),
  },
}))

describe('Calendar', () => {
  it('switches every panel when another phase is picked', async () => {
    const { api } = await import('../api/client')
    const { default: Calendar } = await import('../screens/Calendar')
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ThemeProvider theme={theme}><Calendar /></ThemeProvider>
      </QueryClientProvider>,
    )
    const tab12 = await screen.findByRole('tab', { name: 'Phase 12' })
    expect(screen.getByRole('tab', { name: 'Phase 14 · now' })).toHaveAttribute('aria-selected', 'true')
    await userEvent.click(tab12)
    await waitFor(() => expect(api.season).toHaveBeenLastCalledWith(12))
    expect(api.winRateTrend).toHaveBeenLastCalledWith({ phase: 12 })
    expect(api.winRatesByHour).toHaveBeenLastCalledWith({ phase: 12 })
    expect(await screen.findByText('No end-of-phase snapshot was recorded for this phase.')).toBeInTheDocument()
  })
})
