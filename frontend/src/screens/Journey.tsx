import { Box, Stack, Table, TableBody, TableCell, TableHead, TableRow, TableSortLabel, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { CartesianGrid, ComposedChart, DefaultZIndexes, Line, ReferenceArea, ReferenceDot, ResponsiveContainer, Tooltip, usePlotArea, useYAxisScale, XAxis, YAxis, ZIndexLayer } from 'recharts'
import { api, type PointType } from '../api/client'
import type { PointSample, WinRateRow } from '../api/types'
import { Card, Delta, Empty, Num, SectionTitle } from '../components/common'
import { defaultFilters, toApiFilters, type FilterState } from '../components/filterControls'
import { FilterChips } from '../components/FilterChips'
import { ScreenLayout } from '../components/ScreenLayout'
import { useCharacters, usePersistedFilters, useSeasons, useSettings } from '../hooks/data'
import { journeyLabelRequests, placeBandLabels, placeLabels, placedRect, streakLengths, streakText } from '../lib/chartLabels'
import { numericMonthDay } from '../lib/datetime'
import { charName, dateTime, pct, resultLabel, type CharacterMap } from '../lib/format'
import { winStreaks, type Streak } from '../lib/momentum'
import { savedFilters } from '../lib/nav'
import { resultColor, useChart, useTokens } from '../theme'
import { lpBands, mrBands, tierFor, type Band } from '../theme/leagues'

interface Saved {
  filters: FilterState
  pointType: PointType
}

/** Bands covering the chart's visible value range. */
export function bandsFor(kind: PointType, lo: number, hi: number): Band[] {
  return kind === 'lp' ? lpBands(lo, hi) : mrBands(lo, hi)
}

export function journeyStreaks(series: PointSample[], min = 4): Streak[] {
  return winStreaks(series.map((p) => p.result), min)
}

export function ChartTooltip({ active, payload, chars, unit, streakAt }: {
  active?: boolean
  payload?: { payload: PointSample & { idx?: number } }[]
  chars: CharacterMap
  unit: string
  streakAt?: Map<number, number>
}) {
  const tokens = useTokens()
  const chart = useChart()
  if (!active || !payload?.length) return null
  const p = payload[0].payload
  const streak = p.idx !== undefined ? streakAt?.get(p.idx) : undefined
  return (
    <Box sx={{ bgcolor: tokens.bg.raised, border: `1px solid ${tokens.borderStrong}`, borderRadius: 1, p: 1, fontSize: 12 }}>
      <div style={{ color: tokens.text.secondary }}>{dateTime(p.uploaded_at)}</div>
      <div><Num>{p.value.toLocaleString()}</Num> {unit}{unit === 'LP' && tierFor(p.value) ? ` · ${tierFor(p.value)!.label}` : ''}</div>
      <div style={{ color: resultColor(p.result, tokens) }}>{resultLabel(p.result)} vs {charName(chars, p.opponent_character_id)}</div>
      {streak && <div style={{ color: chart.streak }} data-testid="tooltip-streak">{streakText(streak)}</div>}
    </Box>
  )
}

function Stat({ label, children, sub }: { label: string; children: React.ReactNode; sub?: React.ReactNode }) {
  const tokens = useTokens()
  return (
    <Box>
      <Typography sx={{ fontSize: 12, color: tokens.text.muted }}>{label}</Typography>
      <Box sx={{ fontSize: 16 }}>{children}</Box>
      {sub && <Typography sx={{ fontSize: 11, color: tokens.text.muted }}>{sub}</Typography>}
    </Box>
  )
}

/** Best/low, streak and league band labels, kept apart and inside the plot (design D4). Drawn once the plot has a size. */
function ChartLabels({ count, best, low, streaks, bands, domain }: {
  count: number
  best: { idx: number; value: number }
  low: { idx: number; value: number }
  streaks: Streak[]
  bands: Band[]
  domain: [number, number]
}) {
  const chart = useChart()
  const plot = usePlotArea()
  const y = useYAxisScale()
  if (!plot || plot.width <= 0 || !y) return null
  const placed = placeLabels(journeyLabelRequests(
    { idx: best.idx, text: `best ${best.value.toLocaleString()}` },
    { idx: low.idx, text: `low ${low.value.toLocaleString()}` },
    streaks, count, plot.width,
  ), plot.width)
  const top = plot.y + 12
  const bottom = plot.y + plot.height - 3
  const rowY = (id: string) =>
    id === 'best' ? Math.max(top, (y(best.value) ?? top + 9) - 9)
    : id === 'low' ? Math.min(bottom, (y(low.value) ?? bottom - 16) + 16)
    : top
  const color = (id: string) => (id === 'best' ? chart.best : id === 'low' ? chart.low : chart.streak)
  // Band labels go below the streak row, only where the band is tall enough, and never over best/low.
  const at = (v: number) => (y(v) ?? plot.y) - plot.y
  const bandLabels = placeBandLabels(
    [...bands].sort((a, b) => b.to - a.to).map((b) => ({
      text: b.label,
      top: at(Math.min(b.to + 1, domain[1])),
      bottom: at(Math.max(b.from, domain[0])),
    })),
    top - plot.y + 4,
    placed.filter((l) => l.id === 'best' || l.id === 'low').map((l) => placedRect(l, rowY(l.id) - plot.y)),
  )
  return (
    // Above the band and streak shading, like Recharts' own labels.
    <ZIndexLayer zIndex={DefaultZIndexes.label}>
      <g data-testid="journey-labels">
        {placed.map((l) => (
          <text key={l.id} data-label={l.id} x={plot.x + l.textX} y={rowY(l.id)} textAnchor={l.anchor} fill={color(l.id)} fontSize={11}>
            {l.text}
          </text>
        ))}
        {bandLabels.map((b) => (
          <text key={`band-${b.text}`} data-label="band" x={plot.x + 5} y={plot.y + b.y} fill={chart.bandLabel} fontSize={11}>
            {b.text}
          </text>
        ))}
      </g>
    </ZIndexLayer>
  )
}

export function JourneyChart({ series, kind, chars }: { series: PointSample[]; kind: PointType; chars: CharacterMap }) {
  const chart = useChart()
  const unit = kind.toUpperCase()
  const values = series.map((p) => p.value)
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const pad = Math.max(kind === 'lp' ? 100 : 10, Math.round((hi - lo) * 0.08))
  const domain: [number, number] = [Math.max(0, lo - pad), hi + pad]
  const bands = bandsFor(kind, domain[0], domain[1])
  const streaks = journeyStreaks(series)
  const streakAt = streakLengths(streaks)
  // One step per match (time order), so busy days don't collapse into a vertical jump.
  const data = series.map((p, i) => ({ ...p, idx: i }))
  const best = data.reduce((a, b) => (b.value > a.value ? b : a))
  const low = data.reduce((a, b) => (b.value < a.value ? b : a))
  const dayOf = (i: number) => {
    const p = series[Math.max(0, Math.min(series.length - 1, Math.round(i)))]
    return p ? numericMonthDay(p.uploaded_at) : ''
  }
  return (
    <Box sx={{ height: 360 }} data-testid="journey-chart" data-bands={bands.map((b) => b.label).join('|')}
      data-streaks={streaks.map((s) => s.length).join(',')}>
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 1000, height: 360 }}>
        <ComposedChart data={data} margin={{ top: 18, right: 24, left: 8, bottom: 4 }}>
          {bands.map((b, i) => (
            <ReferenceArea key={b.label} y1={b.from} y2={b.to + 1} fill={chart.band[i % 2]} fillOpacity={1} ifOverflow="hidden" />
          ))}
          {streaks.map((s) => (
            <ReferenceArea key={`s${s.start}`} x1={s.start} x2={s.end} fill={chart.streak} fillOpacity={0.1} />
          ))}
          <CartesianGrid stroke={chart.grid} vertical={false} strokeDasharray="3 3" />
          <XAxis dataKey="idx" type="number" domain={[0, Math.max(1, data.length - 1)]} stroke={chart.axis} fontSize={chart.axisFontSize}
            tickFormatter={dayOf} allowDecimals={false} />
          <YAxis domain={domain} stroke={chart.axis} fontSize={chart.axisFontSize} width={64} tickFormatter={(v) => Number(v).toLocaleString()} allowDataOverflow />
          <Tooltip content={<ChartTooltip chars={chars} unit={unit} streakAt={streakAt} />} />
          <Line type="monotone" dataKey="value" stroke={chart.line} strokeWidth={2} dot={false} isAnimationActive={false} />
          <ReferenceDot x={best.idx} y={best.value} r={5} fill={chart.best} stroke="none" />
          <ReferenceDot x={low.idx} y={low.value} r={5} fill={chart.low} stroke="none" />
          <ChartLabels count={data.length} best={best} low={low} streaks={streaks} bands={bands} domain={domain} />
        </ComposedChart>
      </ResponsiveContainer>
    </Box>
  )
}

const RANKED = 1 // BATTLE_TYPES: Rank Match

export type OpponentSortKey = 'character' | 'matches' | 'wins' | 'losses' | 'win_rate'
export interface OpponentSort { key: OpponentSortKey; dir: 'asc' | 'desc' }

const OPPONENT_COLUMNS: { key: OpponentSortKey; label: string }[] = [
  { key: 'character', label: 'Opponent Character' },
  { key: 'matches', label: 'Matches' },
  { key: 'wins', label: 'Wins' },
  { key: 'losses', label: 'Losses' },
  { key: 'win_rate', label: 'Win Rate' },
]

/** Rows in the chosen order; ties fall back to most matches, then name. Rows with no win rate stay last. */
export function sortOpponentRows(rows: WinRateRow[], sort: OpponentSort, chars: CharacterMap): WinRateRow[] {
  const name = (r: WinRateRow) => charName(chars, r.character_id)
  const sign = sort.dir === 'asc' ? 1 : -1
  return [...rows].sort((a, b) => {
    if (sort.key === 'win_rate' && (a.win_rate === null) !== (b.win_rate === null)) return a.win_rate === null ? 1 : -1
    const primary = sort.key === 'character' ? name(a).localeCompare(name(b)) : (a[sort.key] ?? 0) - (b[sort.key] ?? 0)
    return sign * primary || b.matches - a.matches || name(a).localeCompare(name(b))
  })
}

/** The "By opponent character" table; click a column header to sort by it, again to reverse. */
function OpponentTable({ rows, chars }: { rows: WinRateRow[]; chars: CharacterMap }) {
  const [sort, setSort] = useState<OpponentSort>({ key: 'matches', dir: 'desc' })
  const sorted = useMemo(() => sortOpponentRows(rows, sort, chars), [rows, sort, chars])
  const click = (key: OpponentSortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'character' ? 'asc' : 'desc' }))
  return (
    <Table size="small" data-testid="opponent-table">
      <TableHead>
        <TableRow>
          {OPPONENT_COLUMNS.map((c) => (
            <TableCell key={c.key} sortDirection={sort.key === c.key ? sort.dir : false}>
              <TableSortLabel active={sort.key === c.key} direction={sort.key === c.key ? sort.dir : c.key === 'character' ? 'asc' : 'desc'}
                onClick={() => click(c.key)}>
                {c.label}
              </TableSortLabel>
            </TableCell>
          ))}
        </TableRow>
      </TableHead>
      <TableBody>
        {sorted.map((r) => (
          <TableRow key={r.character_id} hover>
            <TableCell>{charName(chars, r.character_id)}</TableCell>
            <TableCell><Num>{r.matches}</Num></TableCell>
            <TableCell><Num>{r.wins}</Num></TableCell>
            <TableCell><Num>{r.losses}</Num></TableCell>
            <TableCell><Num>{pct(r.win_rate)}</Num></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

export default function Journey() {
  const tokens = useTokens()
  const { data: settings } = useSettings()
  const { data: seasons } = useSeasons()
  const { map: chars, list } = useCharacters()
  const [state, setState] = useState<Saved | null>(null)
  const saved = settings ? savedFilters<Saved>(settings, 'journey') : undefined
  const savedChar = saved?.filters?.myCharacter ?? null
  // The climb is always one character's: with none saved, start on the character of your latest ranked match.
  const latest = useQuery({
    queryKey: ['monitor', RANKED, 'journey-default'],
    queryFn: () => api.monitor(RANKED),
    enabled: !!settings && savedChar === null && !state,
  })

  useEffect(() => {
    if (state || !seasons || !settings) return
    if (savedChar === null && !latest.isFetched) return
    const myCharacter = savedChar ?? latest.data?.me.character_id ?? list[0]?.id ?? null
    setState({
      filters: { ...defaultFilters(seasons.current), ...(saved?.filters ?? {}), battleType: RANKED, myCharacter },
      pointType: saved?.pointType ?? 'lp',
    })
  }, [seasons, settings, state, saved, savedChar, latest.isFetched, latest.data, list])
  usePersistedFilters('journey', state, !!state)

  // LP and MR only move in Rank Match, so the climb is always drawn from ranked matches (no Mode chip).
  const filters = useMemo(() => (state ? toApiFilters({ ...state.filters, battleType: RANKED, opponentCharacter: null, classic: true, modern: true }) : null), [state])
  const q = useQuery({
    queryKey: ['points', filters, state?.pointType],
    queryFn: () => api.points(filters!, state!.pointType),
    enabled: !!filters,
  })

  if (!state) return <ScreenLayout title="Rank Journey"><Empty>Loading...</Empty></ScreenLayout>
  const kind = state.pointType
  const unit = kind.toUpperCase()
  const d = q.data
  const chips = (
    <Stack direction="row" sx={{ gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
      <ToggleButtonGroup exclusive size="small" value={kind} onChange={(_, v) => v && setState({ ...state, pointType: v })}
        sx={{ '& .MuiToggleButton-root': { py: 0.25, px: 1.5, fontSize: 12 } }}>
        <ToggleButton value="lp">LP</ToggleButton>
        <ToggleButton value="mr">MR</ToggleButton>
      </ToggleButtonGroup>
      <FilterChips value={state.filters} onChange={(v) => setState({ ...state, filters: v })} characters={list} seasons={seasons}
        showOpponent={false} showInput={false} showBattleType={false} allowAllMine={false} mineLabel="Character" />
    </Stack>
  )
  const charLabel = state.filters.myCharacter === null ? 'All characters' : charName(chars, state.filters.myCharacter)

  return (
    <ScreenLayout title="Rank Journey" subtitle={charLabel} chips={chips}>
      {!d && <Empty>Loading...</Empty>}
      {d && d.series.length === 0 && (
        <Card><Empty>No {unit} data for this selection{kind === 'mr' ? ' (MR is only earned in Master league)' : ''}. Pick another character or phase.</Empty></Card>
      )}
      {d && d.series.length > 0 && (
        <Card accent sx={{ p: 2.25 }}>
          <Stack direction="row" sx={{ gap: 4, alignItems: 'flex-end', flexWrap: 'wrap', mb: 1.5 }}>
            <Box>
              <Typography sx={{ fontSize: 12, color: tokens.text.muted }}>Current</Typography>
              <Num size={34}>{d.stats.current?.toLocaleString()}</Num>
              <Box component="span" sx={{ fontSize: 13, color: tokens.text.muted, ml: 0.75 }}>{unit}</Box>
              <Delta value={d.stats.change} />
              {kind === 'lp' && d.stats.current !== null && tierFor(d.stats.current) && (
                <Typography sx={{ fontSize: 12, color: tokens.text.secondary }}>{tierFor(d.stats.current)!.label}</Typography>
              )}
            </Box>
            <Stat label="Best" sub={dateTime(d.stats.max?.at)}><Num color={tokens.gain}>{d.stats.max?.value.toLocaleString()}</Num></Stat>
            <Stat label="Low" sub={dateTime(d.stats.min?.at)}><Num color={tokens.loss}>{d.stats.min?.value.toLocaleString()}</Num></Stat>
            <Stat label="Average"><Num>{d.stats.avg?.toLocaleString()}</Num></Stat>
            <Stat label="Matches"><Num>{d.summary.matches}</Num> <Box component="span" sx={{ color: tokens.text.muted, fontSize: 13 }}>&middot; {pct(d.summary.win_rate)}</Box></Stat>
            <Stat label="Longest streaks">
              <Box component="span" data-testid="longest-streaks"
                aria-label={`Longest win streak ${d.streaks.max_win_streak}, longest lose streak ${d.streaks.max_lose_streak}`}>
                <Num color={tokens.gain}>{d.streaks.max_win_streak}</Num>
                <Box component="span" sx={{ color: tokens.text.muted, fontSize: 13 }}> W &middot; </Box>
                <Num color={tokens.loss}>{d.streaks.max_lose_streak}</Num>
                <Box component="span" sx={{ color: tokens.text.muted, fontSize: 13 }}> L</Box>
              </Box>
            </Stat>
          </Stack>
          <JourneyChart series={d.series} kind={kind} chars={chars} />
        </Card>
      )}
      {d && d.by_opponent_character.length > 0 && (
        <>
          <SectionTitle>By opponent character</SectionTitle>
          <Card><OpponentTable rows={d.by_opponent_character} chars={chars} /></Card>
        </>
      )}
    </ScreenLayout>
  )
}
