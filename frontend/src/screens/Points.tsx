import AccessTimeIcon from '@mui/icons-material/AccessTime'
import {
  Box,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tabs,
  Typography,
} from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api, type PointType } from '../api/client'
import type { PointSample } from '../api/types'
import { Empty, RateGauge, Tag } from '../components/common'
import { BattleTypeSelect, CharacterSelect, PhaseSelect, phaseLabel, toApiFilters, defaultFilters, type FilterState } from '../components/FilterPanel'
import { ScreenLayout } from '../components/ScreenLayout'
import { useCharacters, usePersistedFilters, useSeasons, useSettings } from '../hooks/data'
import { charName, dateTime, pct, resultLabel, signed, type CharacterMap } from '../lib/format'
import { colors } from '../theme'

interface Saved {
  filters: FilterState
  pointType: PointType
  tab: number
}

function ChartTooltip({ active, payload, chars, unit }: { active?: boolean; payload?: { payload: PointSample }[]; chars: CharacterMap; unit: string }) {
  if (!active || !payload?.length) return null
  const p = payload[0].payload
  return (
    <Box sx={{ bgcolor: '#222', border: '1px solid #444', p: 1, fontSize: 12 }}>
      <div>{dateTime(p.uploaded_at)}</div>
      <div><b>{p.value.toLocaleString()}</b> {unit}</div>
      <div style={{ color: p.result === 1 ? colors.win : p.result === 2 ? colors.lose : colors.draw }}>
        {resultLabel(p.result)} vs {charName(chars, p.opponent_character_id)}
      </div>
    </Box>
  )
}

function Stat({ label, value, at }: { label: string; value: string; at?: number | null }) {
  return (
    <Box sx={{ textAlign: 'center' }}>
      <Typography>{label}</Typography>
      <Typography sx={{ fontSize: 18 }}>{value}</Typography>
      {at !== undefined && (
        <Typography variant="caption" color="text.secondary">
          <AccessTimeIcon sx={{ fontSize: 11, verticalAlign: 'middle', mr: 0.5 }} />{dateTime(at)}
        </Typography>
      )}
    </Box>
  )
}

export default function Points() {
  const { data: settings } = useSettings()
  const { data: seasons } = useSeasons()
  const { map: chars, list } = useCharacters()
  const saved = settings?.filters.points as Partial<Saved> | undefined
  const [state, setState] = useState<Saved | null>(null)

  useEffect(() => {
    if (state || !seasons) return
    setState({
      filters: { ...defaultFilters(seasons.current, { battleType: null }), ...(saved?.filters ?? {}) },
      pointType: saved?.pointType ?? 'lp',
      tab: saved?.tab ?? 0,
    })
  }, [seasons, saved, state])
  usePersistedFilters('points', state, !!state)

  const filters = useMemo(() => (state ? toApiFilters({ ...state.filters, opponentCharacter: null, classic: true, modern: true }) : null), [state])
  const q = useQuery({
    queryKey: ['points', filters, state?.pointType],
    queryFn: () => api.points(filters!, state!.pointType),
    enabled: !!filters,
  })

  if (!state) return <ScreenLayout title="Points" panel={null}><Empty>Loading...</Empty></ScreenLayout>
  const f = state.filters
  const setF = (patch: Partial<FilterState>) => setState({ ...state, filters: { ...f, ...patch } })
  const unit = state.pointType === 'lp' ? 'LP' : 'MR'
  const d = q.data

  const panel = (
    <Stack spacing={2.25}>
      <CharacterSelect label="My Character" value={f.myCharacter} characters={list} onChange={(v) => setF({ myCharacter: v })} />
      <PhaseSelect value={f.phase} seasons={seasons} dateFrom={f.dateFrom} dateTo={f.dateTo}
        onChange={(p) => setF({ phase: p })} onDates={(dateFrom, dateTo) => setF({ dateFrom, dateTo })} />
      <BattleTypeSelect value={f.battleType} onChange={(v) => setF({ battleType: v })} />
      <FormControl size="small" fullWidth>
        <InputLabel>Point Type</InputLabel>
        <Select label="Point Type" value={state.pointType} onChange={(e) => setState({ ...state, pointType: e.target.value as PointType })}>
          <MenuItem value="lp">League Point</MenuItem>
          <MenuItem value="mr">Master Rating</MenuItem>
        </Select>
      </FormControl>
    </Stack>
  )

  return (
    <ScreenLayout title="Points" panel={panel}>
      <Stack direction="row" sx={{ alignItems: 'center' }}>
        <Box sx={{ flex: 1 }}>
          <Typography variant="h6" sx={{ fontSize: 18, fontWeight: 600 }}>
            {f.myCharacter === null ? 'All characters' : charName(chars, f.myCharacter)} vs All characters
          </Typography>
          <Stack direction="row" spacing={0.5} sx={{ mt: 0.5 }}>
            <Tag>{phaseLabel(f.phase)}</Tag>
            {f.battleType !== null && <Tag>{['', 'Rank Match', 'Casual Match', 'Battle Hub', 'Custom Room'][f.battleType]}</Tag>}
          </Stack>
        </Box>
        <Typography sx={{ mr: 1.5 }}>{d ? d.summary.matches.toLocaleString() : '-'} Battles</Typography>
        <RateGauge rate={d?.summary.win_rate ?? null} size={56} label={pct(d?.summary.win_rate ?? null)} />
      </Stack>
      <Tabs value={state.tab} onChange={(_, t) => setState({ ...state, tab: t })} sx={{ borderBottom: '1px solid #333', my: 1 }}>
        <Tab label="Chart" sx={{ textTransform: 'none', minWidth: 200 }} />
        <Tab label="Count by character" sx={{ textTransform: 'none', minWidth: 200 }} />
      </Tabs>
      {!d && <Empty>Loading...</Empty>}
      {d && state.tab === 0 && (d.series.length === 0 ? (
        <Empty>No {unit} data for this selection{state.pointType === 'mr' ? ' (MR is only earned in Master league)' : ''}.</Empty>
      ) : (
        <Box>
          <Box sx={{ textAlign: 'center', my: 2 }}>
            <Typography sx={{ fontSize: 22 }}>{d.stats.current?.toLocaleString()}<small style={{ fontSize: 12 }}>{unit}</small></Typography>
            <Typography sx={{ color: (d.stats.change ?? 0) >= 0 ? colors.positive : colors.negative }}>{signed(d.stats.change)}</Typography>
          </Box>
          <Stack direction="row" sx={{ justifyContent: 'space-around', mb: 3 }}>
            <Stat label="Min" value={`${d.stats.min?.value.toLocaleString()} ${unit}`} at={d.stats.min?.at} />
            <Stat label="Average" value={`${d.stats.avg?.toLocaleString()} ${unit}`} />
            <Stat label="Max" value={`${d.stats.max?.value.toLocaleString()} ${unit}`} at={d.stats.max?.at} />
          </Stack>
          <ResponsiveContainer width="100%" height={380}>
            <AreaChart data={d.series} margin={{ top: 8, right: 24, left: 8, bottom: 0 }}>
              <defs>
                <linearGradient id="pts" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3b3f8f" stopOpacity={0.9} />
                  <stop offset="100%" stopColor="#1e5a8f" stopOpacity={0.6} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#2a2a2a" vertical={false} />
              <XAxis dataKey="uploaded_at" type="number" scale="time" domain={['dataMin', 'dataMax']} stroke="#888" fontSize={11}
                tickFormatter={(t) => new Date(t * 1000).toLocaleDateString('en-US', { month: '2-digit', day: '2-digit' })} />
              <YAxis stroke="#888" fontSize={11} domain={['auto', 'auto']} tickFormatter={(v) => v.toLocaleString()} width={64} />
              <Tooltip content={<ChartTooltip chars={chars} unit={unit} />} />
              <Area type="monotone" dataKey="value" stroke={colors.accent} fill="url(#pts)" isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </Box>
      ))}
      {d && state.tab === 1 && (
        d.by_opponent_character.length === 0 ? <Empty>No matches for this selection.</Empty> : (
          <Table size="small">
            <TableHead>
              <TableRow>{['Opponent Character', 'Matches', 'Wins', 'Losses', 'Win Rate'].map((h) => <TableCell key={h}>{h}</TableCell>)}</TableRow>
            </TableHead>
            <TableBody>
              {d.by_opponent_character.map((r) => (
                <TableRow key={r.character_id} hover>
                  <TableCell>{charName(chars, r.character_id)}</TableCell>
                  <TableCell>{r.matches}</TableCell>
                  <TableCell>{r.wins}</TableCell>
                  <TableCell>{r.losses}</TableCell>
                  <TableCell>{pct(r.win_rate)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )
      )}
    </ScreenLayout>
  )
}
