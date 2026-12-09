import CasinoIcon from '@mui/icons-material/Casino'
import SearchIcon from '@mui/icons-material/Search'
import { Box, InputAdornment, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip as MuiTooltip, Typography } from '@mui/material'
import { DataGrid, type GridColDef } from '@mui/x-data-grid'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api, type Filters, type ViewMode } from '../api/client'
import type { Battle, RecordStats } from '../api/types'
import { hourLabel } from '../lib/datetime'
import { charName, dateTime, inputTypeLabel, pct, points, type CharacterMap } from '../lib/format'
import { useChart, useTokens, useTooltipStyle } from '../theme'
import { leagueName } from '../theme/leagues'
import { Empty, OpponentName, ResultBadge } from './common'
import { ViewModeSelect } from './ViewModeSelect'

// Battle log and win-rate breakdown tabs shared by the Matchups screen.

/** The opponent's character, with a dice when they picked Random (battle-analytics "Random pick marker"). */
export function CharacterCell({ id, random, chars }: { id: number; random: boolean; chars: CharacterMap }) {
  const tokens = useTokens()
  return (
    <Stack direction="row" sx={{ alignItems: 'center', gap: 0.5, height: '100%' }}>
      <span>{charName(chars, id)}</span>
      {random && (
        <MuiTooltip title="Picked Random">
          <CasinoIcon aria-label="Picked Random" data-testid="random-pick" sx={{ fontSize: 15, color: tokens.text.muted }} />
        </MuiTooltip>
      )}
    </Stack>
  )
}

export function RecordTable<T extends RecordStats>({ rows, first, firstLabel }: { rows: T[]; first: (r: T) => string; firstLabel: string }) {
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
  const tokens = useTokens()
  return <Box component="span" sx={{ fontSize: 10, color: t === 1 ? tokens.input.modern : tokens.input.classic, border: `1px solid ${tokens.border}`, px: 0.75 }}>{inputTypeLabel(t)}</Box>
}

export function BattleLogTab({ filters, mode, setMode, chars, onOpponent }: {
  filters: Filters
  mode: ViewMode
  setMode: (m: ViewMode) => void
  chars: CharacterMap
  onOpponent: (id: number, name: string) => void
}) {
  const tokens = useTokens()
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
      field: 'opponent_name', headerName: 'Opponent', flex: 1, minWidth: 150, sortable: false,
      renderCell: (p) => <OpponentName name={p.value} hidden={false} onClick={() => onOpponent(p.row.opponent_short_id, p.value)} />,
    },
    {
      field: 'opponent_character_id', headerName: 'Character', width: 140, sortable: false,
      // Aggregated rows stand for many matches, so the Random marker only shows on single matches.
      renderCell: (p) => <CharacterCell id={p.value} random={!aggregated && p.row.opponent_random_pick} chars={chars} />,
    },
    { field: 'opponent_input_type', headerName: 'Control', width: 120, sortable: false, renderCell: (p) => <ControlChip t={p.value} /> },
    { field: 'opponent_lp', headerName: 'LP', width: 100, align: 'right', headerAlign: 'right', sortable: false, valueFormatter: (v: number) => points(v, 'lp') },
    { field: 'opponent_mr', headerName: 'MR', width: 90, align: 'right', headerAlign: 'right', sortable: false, valueFormatter: (v: number) => points(v, 'mr') },
    ...(aggregated
      ? ([
          { field: 'total_battles', headerName: 'Total Battles', width: 110, align: 'right', headerAlign: 'right', sortable: false },
          { field: 'wins', headerName: 'Wins', width: 70, align: 'right', headerAlign: 'right', sortable: false },
          { field: 'losses', headerName: 'Losses', width: 70, align: 'right', headerAlign: 'right', sortable: false },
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
          sx={{ border: 0, '& .MuiDataGrid-row:nth-of-type(odd)': { bgcolor: tokens.bg.raised } }}
        />
      </Box>
    </Stack>
  )
}

export function TrendTab({ filters }: { filters: Filters }) {
  const chart = useChart()
  const tooltipStyle = useTooltipStyle()
  const q = useQuery({ queryKey: ['trend', filters], queryFn: () => api.winRateTrend(filters) })
  if (!q.data?.length) return <Empty>{q.isLoading ? 'Loading...' : 'No matches for these filters.'}</Empty>
  return (
    <ResponsiveContainer width="100%" height={420}>
      <LineChart data={q.data} margin={{ top: 16, right: 24, left: 0, bottom: 0 }}>
        <CartesianGrid stroke={chart.grid} />
        <XAxis dataKey="date" stroke={chart.axis} fontSize={11} />
        <YAxis domain={[0, 100]} stroke={chart.axis} fontSize={11} unit="%" />
        <Tooltip {...tooltipStyle} formatter={(v) => (v === null ? '-' : `${v}%`)} />
        <Line type="monotone" dataKey="win_rate" name="Daily win rate" stroke={chart.line} dot={{ r: 2 }} connectNulls />
        <Line type="monotone" dataKey="cumulative_win_rate" name="Cumulative" stroke={chart.lineSecondary} dot={false} />
      </LineChart>
    </ResponsiveContainer>
  )
}

export function TimeTab({ filters }: { filters: Filters }) {
  const chart = useChart()
  const tooltipStyle = useTooltipStyle()
  const q = useQuery({ queryKey: ['hour', filters], queryFn: () => api.winRatesByHour(filters) })
  if (!q.data?.length) return <Empty>{q.isLoading ? 'Loading...' : 'No matches for these filters.'}</Empty>
  const data = q.data.map((r) => ({ ...r, label: hourLabel(r.hour) }))
  return (
    <Stack spacing={2}>
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={data} margin={{ top: 16, right: 24, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={chart.grid} />
          <XAxis dataKey="label" stroke={chart.axis} fontSize={11} />
          <YAxis yAxisId="m" stroke={chart.axis} fontSize={11} />
          <Tooltip {...tooltipStyle} />
          <Bar yAxisId="m" dataKey="matches" name="Matches" fill={chart.line} />
        </BarChart>
      </ResponsiveContainer>
      <RecordTable rows={data} firstLabel="Hour" first={(r: { label: string }) => r.label} />
    </Stack>
  )
}

export function DetailedTab({ filters, chars }: { filters: Filters; chars: CharacterMap }) {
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

export function WinRateByCharacter({ filters, chars }: { filters: Filters; chars: CharacterMap }) {
  const q = useQuery({ queryKey: ['wr-chars', filters], queryFn: () => api.winRatesByCharacter(filters) })
  return <RecordTable rows={q.data ?? []} firstLabel="Opponent Character" first={(r: { character_id: number }) => charName(chars, r.character_id)} />
}

export function LeagueTab({ filters }: { filters: Filters }) {
  const q = useQuery({ queryKey: ['wr-league', filters], queryFn: () => api.winRatesByLeague(filters) })
  return <RecordTable rows={q.data ?? []} firstLabel="Opponent League" first={(r: { league_rank: number }) => leagueName(r.league_rank)} />
}
