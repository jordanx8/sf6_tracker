import CloseIcon from '@mui/icons-material/Close'
import SearchIcon from '@mui/icons-material/Search'
import {
  Alert,
  Box,
  IconButton,
  InputAdornment,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from '@mui/material'
import { DataGrid, type GridColDef } from '@mui/x-data-grid'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api, type Filters, type ViewMode } from '../api/client'
import type { Battle, RecordStats } from '../api/types'
import { Empty, OpponentName, RateGauge, ResultBadge, Tag } from '../components/common'
import { defaultFilters, FilterPanel, phaseLabel, toApiFilters, type FilterState } from '../components/FilterPanel'
import { ScreenLayout } from '../components/ScreenLayout'
import { ViewModeSelect } from '../components/ViewModeSelect'
import { useCharacters, usePersistedFilters, useSeasons, useSettings } from '../hooks/data'
import { BATTLE_TYPES, charName, dateTime, inputTypeLabel, pct, points, type CharacterMap } from '../lib/format'
import { colors } from '../theme'

const TABS = ['Battle Log', 'Win Rate', 'League', 'Win Rate Trend', 'Time', 'Detailed win rate'] as const

interface Saved {
  filters: FilterState
  mode: ViewMode
  tab: number
}

function RecordTable<T extends RecordStats>({ rows, first, firstLabel }: { rows: T[]; first: (r: T) => string; firstLabel: string }) {
  if (!rows.length) return <Empty>No matches for these filters.</Empty>
  return (
    <Table size="small" stickyHeader>
      <TableHead>
        <TableRow>
          {[firstLabel, 'Matches', 'Wins', 'Losses', 'Draws', 'Win Rate'].map((h) => <TableCell key={h}>{h}</TableCell>)}
        </TableRow>
      </TableHead>
      <TableBody>
        {rows.map((r, i) => (
          <TableRow key={i} hover>
            <TableCell>{first(r)}</TableCell>
            <TableCell>{r.matches}</TableCell>
            <TableCell>{r.wins}</TableCell>
            <TableCell>{r.losses}</TableCell>
            <TableCell>{r.draws}</TableCell>
            <TableCell>{pct(r.win_rate)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

function ControlChip({ t }: { t: number }) {
  return <Box component="span" sx={{ fontSize: 10, color: t === 1 ? colors.modern : colors.classic, border: '1px solid #333', px: 0.75 }}>{inputTypeLabel(t)}</Box>
}

function BattleLogTab({ filters, mode, setMode, chars, onOpponent }: {
  filters: Filters
  mode: ViewMode
  setMode: (m: ViewMode) => void
  chars: CharacterMap
  onOpponent: (id: number, name: string) => void
}) {
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [pagination, setPagination] = useState({ page: 0, pageSize: 100 })
  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300)
    return () => clearTimeout(t)
  }, [search])
  useEffect(() => setPagination((p) => ({ ...p, page: 0 })), [JSON.stringify(filters), mode, debounced])

  const q = useQuery({
    queryKey: ['battles', filters, mode, pagination, debounced],
    queryFn: () => api.battles({ ...filters, search: debounced || null }, mode, pagination.page, pagination.pageSize),
    placeholderData: keepPreviousData,
  })
  const aggregated = mode !== 'matches'
  const columns: GridColDef<Battle>[] = [
    { field: 'uploaded_at', headerName: 'Date', width: 170, sortable: false, valueFormatter: (v: number) => dateTime(v) },
    { field: 'result', headerName: 'Result', width: 90, sortable: false, renderCell: (p) => <ResultBadge result={p.value} /> },
    {
      field: 'opponent_name', headerName: 'Player2 UserName', flex: 1, minWidth: 150, sortable: false,
      renderCell: (p) => <OpponentName name={p.value} hidden={false} onClick={() => onOpponent(p.row.opponent_short_id, p.value)} />,
    },
    { field: 'opponent_character_id', headerName: 'Player2 Character', width: 140, sortable: false, valueFormatter: (v: number) => charName(chars, v) },
    { field: 'opponent_input_type', headerName: 'Player2 Control', width: 120, sortable: false, renderCell: (p) => <ControlChip t={p.value} /> },
    { field: 'opponent_lp', headerName: 'Player2 LP', width: 100, align: 'right', headerAlign: 'right', sortable: false, valueFormatter: (v: number) => points(v, 'lp') },
    { field: 'opponent_mr', headerName: 'Player2 MR', width: 90, align: 'right', headerAlign: 'right', sortable: false, valueFormatter: (v: number) => points(v, 'mr') },
    ...(aggregated
      ? ([
          { field: 'total_battles', headerName: 'Total Battles', width: 110, align: 'right', headerAlign: 'right', sortable: false },
          { field: 'wins', headerName: 'Wins', width: 70, align: 'right', headerAlign: 'right', sortable: false },
          { field: 'losses', headerName: 'Loses', width: 70, align: 'right', headerAlign: 'right', sortable: false },
        ] as GridColDef<Battle>[])
      : ([
          { field: 'my_character_id', headerName: 'My Character', width: 120, sortable: false, valueFormatter: (v: number) => charName(chars, v) },
          { field: 'my_lp', headerName: 'My LP', width: 90, align: 'right', headerAlign: 'right', sortable: false, valueFormatter: (v: number) => points(v, 'lp') },
          { field: 'my_mr', headerName: 'My MR', width: 80, align: 'right', headerAlign: 'right', sortable: false, valueFormatter: (v: number) => points(v, 'mr') },
        ] as GridColDef<Battle>[])),
  ]
  const group = q.data?.group_summary
  return (
    <Stack spacing={1} sx={{ height: '100%' }}>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
        <ViewModeSelect value={mode} onChange={setMode} />
        {group && (
          <Typography sx={{ fontSize: 18 }}>
            {group.matches.toLocaleString()}<small style={{ fontSize: 12 }}>{mode === 'sets' ? 'Sets' : 'Opponents'}</small>
            &nbsp; {pct(group.win_rate)}
          </Typography>
        )}
        <Box sx={{ flex: 1 }} />
        <TextField size="small" variant="standard" placeholder="Search opponent" value={search} onChange={(e) => setSearch(e.target.value)}
          slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }} />
      </Stack>
      <Box sx={{ flex: 1, minHeight: 400 }}>
        <DataGrid
          rows={q.data?.items ?? []}
          getRowId={(r) => r.replay_id}
          columns={columns}
          loading={q.isFetching}
          rowCount={q.data?.total_items ?? 0}
          paginationMode="server"
          paginationModel={pagination}
          onPaginationModelChange={setPagination}
          pageSizeOptions={[25, 50, 100]}
          density="compact"
          disableColumnMenu
          disableRowSelectionOnClick
          sx={{ border: 0, '& .MuiDataGrid-row:nth-of-type(odd)': { bgcolor: '#1a1d22' } }}
        />
      </Box>
    </Stack>
  )
}

function TrendTab({ filters }: { filters: Filters }) {
  const q = useQuery({ queryKey: ['trend', filters], queryFn: () => api.winRateTrend(filters) })
  if (!q.data?.length) return <Empty>{q.isLoading ? 'Loading...' : 'No matches for these filters.'}</Empty>
  return (
    <ResponsiveContainer width="100%" height={420}>
      <LineChart data={q.data} margin={{ top: 16, right: 24, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="#2a2a2a" />
        <XAxis dataKey="date" stroke="#888" fontSize={11} />
        <YAxis domain={[0, 100]} stroke="#888" fontSize={11} unit="%" />
        <Tooltip contentStyle={{ background: '#222', border: '1px solid #444' }} formatter={(v) => (v === null ? '-' : `${v}%`)} />
        <Line type="monotone" dataKey="win_rate" name="Daily win rate" stroke={colors.accent} dot={{ r: 2 }} connectNulls />
        <Line type="monotone" dataKey="cumulative_win_rate" name="Cumulative" stroke={colors.positive} dot={false} />
      </LineChart>
    </ResponsiveContainer>
  )
}

function TimeTab({ filters }: { filters: Filters }) {
  const q = useQuery({ queryKey: ['hour', filters], queryFn: () => api.winRatesByHour(filters) })
  if (!q.data?.length) return <Empty>{q.isLoading ? 'Loading...' : 'No matches for these filters.'}</Empty>
  const data = q.data.map((r) => ({ ...r, label: `${String(r.hour).padStart(2, '0')}:00` }))
  return (
    <Stack spacing={2}>
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={data} margin={{ top: 16, right: 24, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="#2a2a2a" />
          <XAxis dataKey="label" stroke="#888" fontSize={11} />
          <YAxis yAxisId="m" stroke="#888" fontSize={11} />
          <Tooltip contentStyle={{ background: '#222', border: '1px solid #444' }} />
          <Bar yAxisId="m" dataKey="matches" name="Matches" fill={colors.accent} />
        </BarChart>
      </ResponsiveContainer>
      <RecordTable rows={data} firstLabel="Hour" first={(r: { label: string }) => r.label} />
    </Stack>
  )
}

function DetailedTab({ filters, chars }: { filters: Filters; chars: CharacterMap }) {
  const q = useQuery({ queryKey: ['matchups', filters], queryFn: () => api.matchups(filters) })
  if (!q.data) return <Empty>Loading...</Empty>
  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="subtitle2" sx={{ mb: 1 }}>By matchup</Typography>
        <RecordTable rows={q.data.pairs} firstLabel="Matchup"
          first={(r: { my_character_id: number; opponent_character_id: number }) => `${charName(chars, r.my_character_id)} vs ${charName(chars, r.opponent_character_id)}`} />
      </Box>
      <Box>
        <Typography variant="subtitle2" sx={{ mb: 1 }}>By opponent control type</Typography>
        <RecordTable rows={q.data.by_control} firstLabel="Matchup"
          first={(r: { my_character_id: number; opponent_input_type: number }) => `${charName(chars, r.my_character_id)} vs ${inputTypeLabel(r.opponent_input_type)}`} />
      </Box>
    </Stack>
  )
}

export default function Analytics() {
  const { data: settings } = useSettings()
  const { data: seasons } = useSeasons()
  const { map: chars, list } = useCharacters()
  const [params, setParams] = useSearchParams()
  const saved = settings?.filters.analytics as Partial<Saved> | undefined
  const [state, setState] = useState<Saved | null>(null)

  useEffect(() => {
    if (state || !seasons) return
    setState({
      filters: { ...defaultFilters(seasons.current), ...(saved?.filters ?? {}) },
      mode: saved?.mode ?? 'matches',
      tab: saved?.tab ?? 0,
    })
  }, [seasons, saved, state])
  usePersistedFilters('analytics', state, !!state)

  const opponentId = params.get('opponent') ? Number(params.get('opponent')) : null
  const filters = useMemo(
    () => (state ? toApiFilters(state.filters, opponentId ? { opponent_short_id: opponentId } : {}) : null),
    [state, opponentId],
  )
  const summary = useQuery({
    queryKey: ['battles-summary', filters],
    queryFn: () => api.battles(filters!, 'matches', 0, 1),
    enabled: !!filters,
  })
  const opponentName = opponentId ? (params.get('name') ?? summary.data?.items[0]?.opponent_name ?? `#${opponentId}`) : null

  if (!state || !filters) return <ScreenLayout title="Analytics" panel={null}><Empty>Loading...</Empty></ScreenLayout>
  const f = state.filters
  const set = (patch: Partial<Saved>) => setState({ ...state, ...patch })
  const title = `${f.myCharacter === null ? 'All characters' : charName(chars, f.myCharacter)} vs ${f.opponentCharacter === null ? 'All characters' : charName(chars, f.opponentCharacter)}`
  const rec = summary.data?.summary

  return (
    <ScreenLayout
      title="Analytics"
      panel={<FilterPanel value={f} onChange={(v) => set({ filters: v })} characters={list} seasons={seasons} />}
    >
      <Stack sx={{ height: '100%' }}>
        <Stack direction="row" sx={{ alignItems: 'center' }}>
          <Box sx={{ flex: 1 }}>
            <Typography variant="h6" sx={{ fontSize: 18, fontWeight: 600 }}>{title}</Typography>
            <Stack direction="row" spacing={0.5} sx={{ mt: 0.5 }}>
              <Tag>{phaseLabel(f.phase)}</Tag>
              <Tag>{f.battleType === null ? 'All Match' : BATTLE_TYPES[f.battleType]}</Tag>
            </Stack>
          </Box>
          <Typography sx={{ mr: 1.5 }}>{rec ? rec.matches.toLocaleString() : '-'} Battles</Typography>
          <RateGauge rate={rec?.win_rate ?? null} size={56} label={pct(rec?.win_rate ?? null)} />
        </Stack>
        {opponentId && rec && (
          <Alert severity="info" sx={{ mt: 1 }}
            action={<IconButton size="small" aria-label="Clear opponent" onClick={() => setParams({})}><CloseIcon fontSize="small" /></IconButton>}>
            Head-to-head vs <b>{opponentName}</b>: {rec.wins} W - {rec.losses} L{rec.draws ? ` - ${rec.draws} D` : ''} ({pct(rec.win_rate)})
            &nbsp;in the selected range
          </Alert>
        )}
        <Tabs value={state.tab} onChange={(_, t) => set({ tab: t })} variant="fullWidth" sx={{ borderBottom: '1px solid #333', my: 1 }}>
          {TABS.map((t) => <Tab key={t} label={t} sx={{ textTransform: 'none' }} />)}
        </Tabs>
        <Box sx={{ flex: 1, minHeight: 0 }}>
          {state.tab === 0 && (
            <BattleLogTab filters={filters} mode={state.mode} setMode={(m) => set({ mode: m })} chars={chars}
              onOpponent={(id, name) => setParams({ opponent: String(id), name })} />
          )}
          {state.tab === 1 && <WinRateByCharacter filters={filters} chars={chars} />}
          {state.tab === 2 && <LeagueTab filters={filters} />}
          {state.tab === 3 && <TrendTab filters={filters} />}
          {state.tab === 4 && <TimeTab filters={filters} />}
          {state.tab === 5 && <DetailedTab filters={filters} chars={chars} />}
        </Box>
      </Stack>
    </ScreenLayout>
  )
}

function WinRateByCharacter({ filters, chars }: { filters: Filters; chars: CharacterMap }) {
  const q = useQuery({ queryKey: ['wr-chars', filters], queryFn: () => api.winRatesByCharacter(filters) })
  return <RecordTable rows={q.data ?? []} firstLabel="Opponent Character" first={(r: { character_id: number }) => charName(chars, r.character_id)} />
}

const LEAGUES = ['Rookie', 'Iron', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond']

export function leagueName(rank: number | null | undefined): string {
  if (rank === null || rank === undefined) return '-'
  if (rank >= 36) return rank === 36 ? 'Master' : `Rank ${rank}`
  const tier = Math.floor((rank - 1) / 5)
  const step = ((rank - 1) % 5) + 1
  return tier < LEAGUES.length ? `${LEAGUES[tier]} ${step}` : `Rank ${rank}`
}

function LeagueTab({ filters }: { filters: Filters }) {
  const q = useQuery({ queryKey: ['wr-league', filters], queryFn: () => api.winRatesByLeague(filters) })
  return <RecordTable rows={q.data ?? []} firstLabel="Opponent League" first={(r: { league_rank: number }) => leagueName(r.league_rank)} />
}
