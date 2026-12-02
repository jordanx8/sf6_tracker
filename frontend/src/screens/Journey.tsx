import { Box, Stack, Table, TableBody, TableCell, TableHead, TableRow, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { CartesianGrid, ComposedChart, Line, ReferenceArea, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api, type PointType } from '../api/client'
import type { PointSample } from '../api/types'
import { Card, Delta, Empty, Num, SectionTitle } from '../components/common'
import { defaultFilters, toApiFilters, type FilterState } from '../components/filterControls'
import { FilterChips } from '../components/FilterChips'
import { ScreenLayout } from '../components/ScreenLayout'
import { useCharacters, usePersistedFilters, useSeasons, useSettings } from '../hooks/data'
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

function ChartTooltip({ active, payload, chars, unit }: { active?: boolean; payload?: { payload: PointSample }[]; chars: CharacterMap; unit: string }) {
  const tokens = useTokens()
  if (!active || !payload?.length) return null
  const p = payload[0].payload
  return (
    <Box sx={{ bgcolor: tokens.bg.raised, border: `1px solid ${tokens.borderStrong}`, borderRadius: 1, p: 1, fontSize: 12 }}>
      <div style={{ color: tokens.text.secondary }}>{dateTime(p.uploaded_at)}</div>
      <div><Num>{p.value.toLocaleString()}</Num> {unit}{unit === 'LP' && tierFor(p.value) ? ` · ${tierFor(p.value)!.label}` : ''}</div>
      <div style={{ color: resultColor(p.result, tokens) }}>{resultLabel(p.result)} vs {charName(chars, p.opponent_character_id)}</div>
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
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 18, right: 24, left: 8, bottom: 4 }}>
          {bands.map((b, i) => (
            <ReferenceArea key={b.label} y1={b.from} y2={b.to + (kind === 'lp' ? 1 : 1)} fill={chart.band[i % 2]} fillOpacity={1} ifOverflow="hidden"
              label={{ value: b.label, position: 'insideTopLeft', fill: chart.bandLabel, fontSize: 11 }} />
          ))}
          {streaks.map((s) => (
            <ReferenceArea key={`s${s.start}`} x1={s.start} x2={s.end} fill={chart.streak} fillOpacity={0.1}
              label={{ value: `${s.length}-win streak`, position: 'insideTop', fill: chart.streak, fontSize: 11 }} />
          ))}
          <CartesianGrid stroke={chart.grid} vertical={false} strokeDasharray="3 3" />
          <XAxis dataKey="idx" type="number" domain={[0, Math.max(1, data.length - 1)]} stroke={chart.axis} fontSize={chart.axisFontSize}
            tickFormatter={dayOf} allowDecimals={false} />
          <YAxis domain={domain} stroke={chart.axis} fontSize={chart.axisFontSize} width={64} tickFormatter={(v) => Number(v).toLocaleString()} allowDataOverflow />
          <Tooltip content={<ChartTooltip chars={chars} unit={unit} />} />
          <Line type="monotone" dataKey="value" stroke={chart.line} strokeWidth={2} dot={false} isAnimationActive={false} />
          <ReferenceDot x={best.idx} y={best.value} r={5} fill={chart.best} stroke="none"
            label={{ value: `best ${best.value.toLocaleString()}`, position: 'top', fill: chart.best, fontSize: 11 }} />
          <ReferenceDot x={low.idx} y={low.value} r={5} fill={chart.low} stroke="none"
            label={{ value: `low ${low.value.toLocaleString()}`, position: 'bottom', fill: chart.low, fontSize: 11 }} />
        </ComposedChart>
      </ResponsiveContainer>
    </Box>
  )
}

export default function Journey() {
  const tokens = useTokens()
  const { data: settings } = useSettings()
  const { data: seasons } = useSeasons()
  const { map: chars, list } = useCharacters()
  const [state, setState] = useState<Saved | null>(null)

  useEffect(() => {
    if (state || !seasons) return
    const saved = savedFilters<Saved>(settings, 'journey')
    setState({
      filters: { ...defaultFilters(seasons.current, { battleType: null }), ...(saved?.filters ?? {}) },
      pointType: saved?.pointType ?? 'lp',
    })
  }, [seasons, settings, state])
  usePersistedFilters('journey', state, !!state)

  const filters = useMemo(() => (state ? toApiFilters({ ...state.filters, opponentCharacter: null, classic: true, modern: true }) : null), [state])
  const q = useQuery({
    queryKey: ['points', filters, state?.pointType],
    queryFn: () => api.points(filters!, state!.pointType),
    enabled: !!filters,
  })

  if (!state) return <ScreenLayout title="Rank journey"><Empty>Loading...</Empty></ScreenLayout>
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
        showOpponent={false} showInput={false} />
    </Stack>
  )
  const charLabel = state.filters.myCharacter === null ? 'All characters' : charName(chars, state.filters.myCharacter)

  return (
    <ScreenLayout title="Rank journey" subtitle={charLabel} chips={chips}>
      {!d && <Empty>Loading...</Empty>}
      {d && d.series.length === 0 && (
        <Card><Empty>No {unit} data for this selection{kind === 'mr' ? ' (MR is only earned in Master league)' : ''}. Pick a character in the "Me" chip to see one climb.</Empty></Card>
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
          </Stack>
          <JourneyChart series={d.series} kind={kind} chars={chars} />
        </Card>
      )}
      {d && d.by_opponent_character.length > 0 && (
        <>
          <SectionTitle>By opponent character</SectionTitle>
          <Card>
            <Table size="small">
              <TableHead>
                <TableRow>{['Opponent character', 'Matches', 'Wins', 'Losses', 'Win rate'].map((h) => <TableCell key={h}>{h}</TableCell>)}</TableRow>
              </TableHead>
              <TableBody>
                {d.by_opponent_character.map((r) => (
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
          </Card>
        </>
      )}
    </ScreenLayout>
  )
}
