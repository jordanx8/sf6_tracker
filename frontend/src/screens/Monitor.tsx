import ExpandLessIcon from '@mui/icons-material/ExpandLess'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import PublicIcon from '@mui/icons-material/Public'
import HomeIcon from '@mui/icons-material/Home'
import PersonIcon from '@mui/icons-material/Person'
import {
  Box,
  Button,
  FormControlLabel,
  IconButton,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import type { CharacterUsage, MonitorData } from '../api/types'
import { Card, Delta, Empty, GaugeCard, OpponentName, ResultBadge } from '../components/common'
import { BattleTypeSelect } from '../components/FilterPanel'
import { ScreenLayout } from '../components/ScreenLayout'
import { useCharacters, useMeta, useSettings, useUpdateSettings } from '../hooks/data'
import { BATTLE_TYPES, charName, dateTime, fromLocalInput, num, pct, points, toLocalInput, type CharacterMap } from '../lib/format'
import { colors } from '../theme'

const DRIVE_PARTS: [string, string, string][] = [
  ['Parry', 'gauge_rate_drive_guard', '#3fa7ff'],
  ['Impact', 'gauge_rate_drive_impact', '#ff5d5d'],
  ['Arts', 'gauge_rate_drive_arts', '#ffc83d'],
  ['Rush from Parry', 'gauge_rate_drive_rush_from_parry', '#2ee6a8'],
  ['Rush from Cancel', 'gauge_rate_drive_rush_from_cancel', '#52d0ff'],
  ['Reversal', 'gauge_rate_drive_reversal', '#c38bff'],
  ['Other', 'gauge_rate_drive_other', '#777'],
]
const SA_PARTS: [string, string, string][] = [
  ['SA1', 'gauge_rate_sa_lv1', '#ffc83d'],
  ['SA2', 'gauge_rate_sa_lv2', '#ff5d5d'],
  ['SA3', 'gauge_rate_sa_lv3', '#3fa7ff'],
  ['CA', 'gauge_rate_ca', '#52d0ff'],
]

type Stats = Record<string, number | string> | null

function n(stats: Stats, key: string): number | null {
  const v = stats?.[key]
  return typeof v === 'number' ? v : null
}

function ratio(a: number | null, b: number | null): number | null {
  if (a === null || b === null) return null
  return b === 0 ? 0 : (100 * a) / b
}

export function averages(stats: Stats): [string, string][] {
  const fixed = (v: number | null) => (v === null ? '-' : String(+v.toFixed(2)))
  const rate = (v: number | null) => (v === null ? '-' : `${v.toFixed(2)}%`)
  return [
    ['Time Spent Cornering Opponents', fixed(n(stats, 'corner_time'))],
    ['Time Spent Being Cornered', fixed(n(stats, 'cornered_time'))],
    ['Throw escape rate', rate(ratio(n(stats, 'throw_tech'), n(stats, 'received_throw_count')))],
    ['Drive Parry Successful Uses', fixed(n(stats, 'drive_parry'))],
    ['Just parry rate', rate(ratio(n(stats, 'just_parry'), n(stats, 'drive_parry')))],
    ['Opponent drive impacts countered', rate(ratio(n(stats, 'drive_impact_to_drive_impact'), n(stats, 'received_drive_impact')))],
    ["Countered by opponent's drive impacts", rate(ratio(n(stats, 'received_drive_impact_to_drive_impact'), n(stats, 'drive_impact')))],
  ]
}

function Donut({ parts, stats, label }: { parts: [string, string, string][]; stats: Stats; label: string }) {
  const values = parts.map(([, k]) => n(stats, k) ?? 0)
  const total = values.reduce((a, b) => a + b, 0) || 1
  const r = 32
  const c = 2 * Math.PI * r
  let offset = 0
  return (
    <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
      <svg width={84} height={84} role="img" aria-label={`${label} usage`}>
        {parts.map(([name, , color], i) => {
          const len = (values[i] / total) * c
          const el = (
            <circle key={name} cx={42} cy={42} r={r} fill="none" stroke={color} strokeWidth={7}
              strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset} transform="rotate(-90 42 42)" />
          )
          offset += len
          return el
        })}
        <text x={42} y={47} textAnchor="middle" fill="#ddd" fontSize={14}>{label}</text>
      </svg>
      <Box sx={{ flex: 1 }}>
        {parts.map(([name, key, color]) => (
          <Stack key={name} direction="row" sx={{ justifyContent: 'space-between', fontSize: 12 }}>
            <span><Box component="span" sx={{ display: 'inline-block', width: 3, height: 10, bgcolor: color, mr: 0.75 }} />{name}</span>
            <span>{n(stats, key) === null ? '-' : (100 * (n(stats, key) as number)).toFixed(2)}</span>
          </Stack>
        ))}
      </Box>
    </Stack>
  )
}

function PlayCountBar({ counts }: { counts: { rank: number | null; hub: number | null; custom: number | null; casual: number | null } }) {
  const segs = [
    ['RANK', counts.rank ?? 0, '#c2185b'],
    ['CASUAL', counts.casual ?? 0, '#f57c00'],
    ['HUB', counts.hub ?? 0, '#1976d2'],
    ['ROOM', counts.custom ?? 0, '#5e35b1'],
  ] as const
  const total = segs.reduce((a, [, v]) => a + v, 0)
  if (!total) return null
  return (
    <Box sx={{ display: 'flex', height: 16, fontSize: 10, mt: 1, overflow: 'hidden', borderRadius: 0.5 }}>
      {segs.filter(([, v]) => v > 0).map(([label, v, color]) => (
        <Box key={label} title={`${label} ${v}`} sx={{ width: `${(100 * v) / total}%`, bgcolor: color, px: 0.5, whiteSpace: 'nowrap', overflow: 'hidden', lineHeight: '16px' }}>
          {label} - {v.toLocaleString()}
        </Box>
      ))}
    </Box>
  )
}

function UsageTable({ phase, rows, chars }: { phase: number; rows: CharacterUsage[]; chars: CharacterMap }) {
  const [expanded, setExpanded] = useState(false)
  const shown = expanded ? rows : rows.slice(0, 4)
  return (
    <Box sx={{ mt: 1.5 }}>
      <Box sx={{ mb: 0.5 }}><Box component="span" sx={{ border: '1px solid #444', px: 0.75, fontSize: 11 }}>Phase {phase}</Box></Box>
      <Table size="small">
        <TableHead>
          <TableRow>
            {['Character', 'MR | Peak MR', 'Total Battles', 'Win Rate'].map((h) => (
              <TableCell key={h} sx={{ fontSize: 11, color: colors.muted }}>{h}</TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {shown.map((u) => (
            <TableRow key={u.character_id}>
              <TableCell>{charName(chars, u.character_id)}</TableCell>
              <TableCell>{points(u.master_rating, 'mr')} | {points(u.max_master_rating, 'mr')}</TableCell>
              <TableCell>{u.battle_count}</TableCell>
              <TableCell>{u.win_rate === null ? '-' : `${Math.round(u.win_rate)}%`}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {rows.length > 4 && (
        <Box sx={{ textAlign: 'center' }}>
          <IconButton size="small" onClick={() => setExpanded(!expanded)} aria-label={expanded ? 'Show less' : 'Show more'}>
            {expanded ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
          </IconButton>
        </Box>
      )}
    </Box>
  )
}

function OpponentPanel({ data, chars, showName }: { data: MonitorData; chars: CharacterMap; showName: boolean }) {
  const navigate = useNavigate()
  const o = data.opponent
  if (!o) return <Card title="Opponent Data"><Empty>No matches yet.</Empty></Card>
  const usage = o.character_usage ?? []
  const phases = [...new Set(usage.map((u) => u.season_id))].sort((a, b) => b - a)
  const openHistory = () => navigate(`/analytics?opponent=${o.short_id}`)
  return (
    <Card title="Opponent Data">
      <Typography variant="h6" sx={{ fontSize: 18, mb: 1 }}>
        <OpponentName name={o.name} hidden={!showName} onClick={openHistory} />
      </Typography>
      <Stack direction="row" spacing={3} sx={{ fontSize: 14 }}>
        <span>{charName(chars, o.character_id)}</span>
        <span>{points(o.lp, 'lp')}<small> LP</small></span>
        <span>{points(o.mr, 'mr')}<small> MR</small></span>
      </Stack>
      {o.profile?.play_counts && <PlayCountBar counts={o.profile.play_counts} />}
      <Typography variant="subtitle2" sx={{ mt: 2 }}>Records</Typography>
      <Stack direction="row" sx={{ border: '1px solid #333', mt: 0.5, py: 1 }}>
        <Box sx={{ flex: 1, textAlign: 'center' }}>
          <Typography variant="caption">{data.me.fighter_id ?? 'You'}</Typography>
          <Typography variant="h6">{o.head_to_head.wins}</Typography>
        </Box>
        <Box sx={{ flex: 1, textAlign: 'center' }}>
          <Typography variant="caption"><OpponentName name={o.name} hidden={!showName} /></Typography>
          <Typography variant="h6">{o.head_to_head.losses}</Typography>
        </Box>
      </Stack>
      <Typography variant="subtitle2" sx={{ mt: 2 }}>Character Usage</Typography>
      {phases.length === 0 && (
        <Typography variant="caption" color="text.secondary">
          {o.profile_fetched_at ? 'No phase data available for this opponent.' : 'Opponent profile not fetched yet.'}
        </Typography>
      )}
      {phases.map((p) => <UsageTable key={p} phase={p} rows={usage.filter((u) => u.season_id === p)} chars={chars} />)}
    </Card>
  )
}

function RankingCard({ data, chars }: { data: MonitorData; chars: CharacterMap }) {
  const icon = { region: <HomeIcon fontSize="small" />, character: <PublicIcon fontSize="small" />, all: <PersonIcon fontSize="small" /> }
  return (
    <Card title="Master Rating Ranking">
      {!data.ranking?.length && <Typography variant="caption" color="text.secondary">Ranking appears after the first sync.</Typography>}
      {data.ranking?.map((r) => (
        <Stack key={r.scope} direction="row" spacing={1} sx={{ alignItems: 'center', py: 0.5 }}>
          {icon[r.scope]}
          <Typography sx={{ flex: 1 }}>{r.scope === 'all' ? 'All' : charName(chars, r.character_id)}
            {r.scope === 'region' && <Typography component="span" variant="caption" color="text.secondary"> ({r.label})</Typography>}</Typography>
          <Typography>{num(r.rank)}</Typography>
          <Typography variant="caption" sx={{ width: 64, textAlign: 'right' }}>/ {r.total ? num(r.total) : '-'}</Typography>
        </Stack>
      ))}
    </Card>
  )
}

function BattleHistory({ data, chars, showName }: { data: MonitorData; chars: CharacterMap; showName: boolean }) {
  return (
    <Card
      title="Battle History"
      chips={[data.battle_type ? BATTLE_TYPES[data.battle_type] : 'All Match']}
      sx={{ height: '100%' }}
      action={
        <Stack direction="row" spacing={2} sx={{ fontSize: 11, color: '#bbb' }}>
          <span>Max win streak <b style={{ fontSize: 15, color: '#fff' }}>{data.session.max_win_streak}</b></span>
          <span>Max lose streak <b style={{ fontSize: 15, color: '#fff' }}>{data.session.max_lose_streak}</b></span>
        </Stack>
      }
    >
      {data.recent.length === 0 && <Empty>No matches.</Empty>}
      <Box sx={{ overflowY: 'auto', flex: 1 }}>
        {data.recent.map((b) => (
          <Stack key={b.replay_id} direction="row" spacing={1.5} sx={{ alignItems: 'center', py: 0.9 }} title={dateTime(b.uploaded_at)}>
            <ResultBadge result={b.result} />
            <Typography sx={{ width: 40 }}>{b.my_round_wins} - {b.opponent_round_wins}</Typography>
            <Typography sx={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              <OpponentName name={b.opponent_name} hidden={!showName} />
            </Typography>
            <Typography variant="caption" color="text.secondary">{charName(chars, b.opponent_character_id)}</Typography>
          </Stack>
        ))}
      </Box>
    </Card>
  )
}

export default function Monitor() {
  const { data: settings } = useSettings()
  const { data: meta } = useMeta()
  const { map: chars } = useCharacters()
  const update = useUpdateSettings()
  const ms = settings!.monitor
  const sessionStart = ms.session_start ?? meta?.app_started_at ?? null
  const q = useQuery({
    queryKey: ['monitor', ms.battle_type, sessionStart],
    queryFn: () => api.monitor(ms.battle_type, sessionStart),
    enabled: !!meta,
    refetchInterval: 60_000,
  })
  const data = q.data
  const pointType = ms.point_type
  const setMonitor = (patch: Partial<typeof ms>) => update.mutate({ monitor: patch })

  const panel = (
    <Stack spacing={2.5} sx={{ alignItems: 'stretch' }}>
      <Box sx={{ textAlign: 'center' }}>
        <Typography>{data?.me.fighter_id ?? '-'}</Typography>
        <Typography>{charName(chars, data?.me.character_id)}</Typography>
        <Typography variant="caption" color="text.secondary">{dateTime(sessionStart)} ~</Typography>
      </Box>
      <ToggleButtonGroup exclusive size="small" value={pointType} onChange={(_, v) => v && setMonitor({ point_type: v })} fullWidth>
        <ToggleButton value="lp">LP</ToggleButton>
        <ToggleButton value="mr">MR</ToggleButton>
      </ToggleButtonGroup>
      <BattleTypeSelect value={ms.battle_type} allowAll={false} onChange={(v) => setMonitor({ battle_type: v ?? 1 })} />
      <Stack spacing={1}>
        <Typography variant="caption" color="text.secondary">Start time for stats</Typography>
        <TextField size="small" type="datetime-local" value={toLocalInput(sessionStart)}
          onChange={(e) => { const t = fromLocalInput(e.target.value); if (t) setMonitor({ session_start: t }) }} />
        <Button size="small" variant="outlined" onClick={() => setMonitor({ session_start: Math.floor(Date.now() / 1000) })}>
          Reset to now
        </Button>
      </Stack>
      <FormControlLabel
        control={<Switch checked={ms.show_opponent_name} onChange={(e) => setMonitor({ show_opponent_name: e.target.checked })} />}
        label="Opponent Name"
      />
    </Stack>
  )

  if (!data) return <ScreenLayout title="Monitor" panel={panel}><Empty>{q.isError ? 'Could not load data.' : 'Loading...'}</Empty></ScreenLayout>

  const myChar = charName(chars, data.me.character_id)
  const current = pointType === 'lp' ? data.me.lp : data.me.mr
  const delta = pointType === 'lp' ? data.me.lp_delta : data.me.mr_delta
  const phaseChip = data.phase !== null ? `Phase ${data.phase}` : null
  const showName = ms.show_opponent_name

  return (
    <ScreenLayout title="Monitor" panel={panel}>
      <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: 'minmax(200px, 1fr) minmax(280px, 2fr) minmax(320px, 2fr) minmax(300px, 2fr)', alignItems: 'stretch' }}>
        <Stack spacing={1}>
          <GaugeCard title="Recent Win Rate" chips={[data.battle_type ? BATTLE_TYPES[data.battle_type] : 'All Match']} rec={data.session} />
          <GaugeCard title={`${myChar} Last 100`} chips={[data.battle_type ? BATTLE_TYPES[data.battle_type] : 'All Match']} rec={data.last_100} />
          <GaugeCard title={data.matchup ? `${myChar} vs ${charName(chars, data.matchup.opponent_character_id)}` : `${myChar} vs -`}
            chips={[phaseChip, 'All Match']} rec={data.matchup} />
          <GaugeCard title={`${myChar} vs All`} chips={[phaseChip, 'All Match']} rec={data.vs_all} />
        </Stack>
        <Stack spacing={1}>
          <Card title={pointType.toUpperCase()}>
            <Typography align="center" sx={{ fontSize: 22, py: 1 }} data-testid="current-points">
              {points(current, pointType)}<small style={{ fontSize: 13 }}>{pointType.toUpperCase()}</small>
              <Delta value={delta} />
            </Typography>
          </Card>
          <RankingCard data={data} chars={chars} />
          <Card title="Average Over Last 100 Matches">
            {!data.battle_stats && <Typography variant="caption" color="text.secondary">Appears after the first sync.</Typography>}
            {data.battle_stats && averages(data.battle_stats).map(([label, value]) => (
              <Stack key={label} direction="row" sx={{ justifyContent: 'space-between', fontSize: 12, py: 0.25 }}>
                <span>{label}</span><span>{value}</span>
              </Stack>
            ))}
          </Card>
          <Card title="Drive Gauge Usage">
            {data.battle_stats ? <Donut parts={DRIVE_PARTS} stats={data.battle_stats} label="Drive" /> : <Typography variant="caption" color="text.secondary">-</Typography>}
          </Card>
          <Card title="SA Gauge Usage">
            {data.battle_stats ? <Donut parts={SA_PARTS} stats={data.battle_stats} label="SA" /> : <Typography variant="caption" color="text.secondary">-</Typography>}
          </Card>
        </Stack>
        <OpponentPanel data={data} chars={chars} showName={showName} />
        <BattleHistory data={data} chars={chars} showName={showName} />
      </Box>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
        Session: {data.session.matches} matches · win rate {pct(data.session.win_rate)}
      </Typography>
    </ScreenLayout>
  )
}
