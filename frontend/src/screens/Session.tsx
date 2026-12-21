import HomeIcon from '@mui/icons-material/HomeOutlined'
import PersonIcon from '@mui/icons-material/PersonOutlined'
import PublicIcon from '@mui/icons-material/Public'
import {
  Box,
  Button,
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
import { useNavigate } from 'react-router-dom'
import { Line, LineChart, ResponsiveContainer, YAxis } from 'recharts'
import { api } from '../api/client'
import type { BattleLogResponse, CharacterUsage, MonitorData, PhasePeak, RecentBattle, RecordStats } from '../api/types'
import { Card, Delta, Empty, FromMatches, GaugeCard, Num, OpponentName, RecordLine, ResultBadge, SectionTitle, SetMarker } from '../components/common'
import { BattleTypeSelect } from '../components/filterControls'
import { FilterChip } from '../components/FilterChips'
import { ScreenLayout } from '../components/ScreenLayout'
import { useCharacters, useMeta, useSettings, useUpdateSettings } from '../hooks/data'
import { clock } from '../lib/datetime'
import { BATTLE_TYPES, charName, dateTime, fromLocalInput, num, pct, points, toLocalInput, type CharacterMap } from '../lib/format'
import { momentum, type Momentum } from '../lib/momentum'
import { useChart, useTokens } from '../theme'

// ---------------------------------------------------------------- headline

/** Trend values: each session match's value, then the current value if it moved since. */
export function sessionTrend(series: number[], current: number | null): number[] {
  const out = [...series]
  if (current !== null && out.length > 0 && out[out.length - 1] !== current) out.push(current)
  return out
}

export function Headline({ value, delta, kind, trend, character, peak, session }: {
  value: number | null
  delta: number | null
  kind: 'lp' | 'mr'
  trend: number[]
  character: string
  peak?: PhasePeak | null
  /** The session's record for the selected battle type (live-monitor "Session headline with trend"). */
  session?: RecordStats
}) {
  const tokens = useTokens()
  const chart = useChart()
  const unit = kind.toUpperCase()
  return (
    <Card accent sx={{ p: 2.25 }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 3 }}>
        <Box sx={{ minWidth: 220 }}>
          <Typography sx={{ fontSize: 12, color: tokens.text.muted }}>{character} &middot; {unit}</Typography>
          <Box sx={{ mt: 0.5 }} data-testid="headline-value">
            <Num size={40}>{points(value, kind)}</Num>
            <Box component="span" sx={{ fontSize: 14, color: tokens.text.muted, ml: 1 }}>{unit}</Box>
          </Box>
          <Typography sx={{ fontSize: 13, color: tokens.text.secondary }} data-testid="headline-delta">
            <Delta value={delta ?? 0} suffix="this session" />
          </Typography>
          {peak ? (
            <Typography sx={{ fontSize: 12, color: tokens.text.secondary, mt: 0.25 }} data-testid="headline-peak">
              Peak this phase <Num size={12}>{num(peak.peak_mr)}</Num> MR
              {peak.source === 'matches' ? <FromMatches /> : null}
            </Typography>
          ) : null}
        </Box>
        <Box sx={{ flex: 1, height: 84, minWidth: 0 }} data-testid="headline-trend" data-points={trend.join(',')}>
          {trend.length >= 2 ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend.map((v, i) => ({ i, v }))} margin={{ top: 6, right: 6, bottom: 6, left: 6 }}>
                <YAxis hide domain={['dataMin - 5', 'dataMax + 5']} />
                <Line type="monotone" dataKey="v" stroke={chart.line} strokeWidth={2.5} dot={{ r: 2.5, fill: chart.line }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <Typography sx={{ fontSize: 12, color: tokens.text.muted, pt: 4 }}>The trend appears after your first match this session.</Typography>
          )}
        </Box>
        {session && (
          <Box sx={{ minWidth: 130, textAlign: 'right' }} data-testid="headline-session">
            <Typography sx={{ fontSize: 12, color: tokens.text.muted }}>This session</Typography>
            <Box sx={{ mt: 0.5 }}>
              <Num size={30} color={tokens.win}>{session.wins}</Num>
              <Num size={30} color={tokens.text.muted}>-</Num>
              <Num size={30} color={tokens.loss}>{session.losses}</Num>
            </Box>
            <Typography sx={{ fontSize: 13, color: tokens.text.secondary }}>
              {session.matches === 0 ? 'No matches yet' : <>{session.matches} {session.matches === 1 ? 'match' : 'matches'} &middot; {pct(session.win_rate)}</>}
            </Typography>
          </Box>
        )}
      </Stack>
    </Card>
  )
}

// ---------------------------------------------------------------- battle history

/**
 * One battle history entry: result, the running set score against that opponent, the LP/MR change of a
 * Rank match (per the toggle), the opponent and the time. The round score is in the hover text.
 */
export function HistoryRow({ b, kind, chars, showName }: { b: RecentBattle; kind: 'lp' | 'mr'; chars: CharacterMap; showName: boolean }) {
  const tokens = useTokens()
  const change = kind === 'mr' ? b.mr_change : b.lp_change
  return (
    <Stack direction="row" spacing={1} data-testid="history-row"
      sx={{ py: 0.6, alignItems: 'center', borderBottom: `1px solid ${tokens.border}` }}
      title={`${dateTime(b.uploaded_at)} · rounds ${b.my_round_wins}-${b.opponent_round_wins}`}>
      <ResultBadge result={b.result} />
      <Box data-testid="set-score"><Num>{b.set_wins}-{b.set_losses}</Num></Box>
      <Typography sx={{ flex: 1, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        <OpponentName name={b.opponent_name} hidden={!showName} />
      </Typography>
      <Box data-testid="point-change" sx={{ minWidth: 30, textAlign: 'right', fontSize: 12, '& > span': { ml: 0 } }}>
        <Delta value={change} />
      </Box>
      <Typography sx={{ fontSize: 12, color: tokens.text.muted }}>{charName(chars, b.opponent_character_id)}</Typography>
      <Typography sx={{ fontSize: 11, color: tokens.text.muted, minWidth: 40, textAlign: 'right', whiteSpace: 'nowrap' }}>{clock(b.uploaded_at)}</Typography>
    </Stack>
  )
}

// ---------------------------------------------------------------- set strip / momentum

export function SetStrip({ log }: { log: BattleLogResponse | undefined }) {
  const tokens = useTokens()
  const sets = [...(log?.items ?? [])].reverse() // oldest first
  const rec = log?.group_summary
  return (
    <Card title="Sets this session">
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75, my: 1, minHeight: 16 }} data-testid="set-strip">
        {sets.length === 0 && <Typography sx={{ fontSize: 12, color: tokens.text.muted }}>No sets yet</Typography>}
        {sets.map((s) => (
          <SetMarker key={s.replay_id} result={s.result} title={`${s.wins}-${s.losses} vs ${s.opponent_name}`} />
        ))}
      </Stack>
      <Typography sx={{ fontSize: 14 }} data-testid="set-record">
        <Num>{rec ? `${rec.wins}-${rec.losses}` : '0-0'}</Num>
        <Box component="span" sx={{ color: tokens.text.muted }}> &middot; {pct(rec?.win_rate ?? null, 0)}</Box>
      </Typography>
    </Card>
  )
}

export function MomentumCard({ m }: { m: Momentum }) {
  const tokens = useTokens()
  const color = m.kind === 'hot' ? tokens.gain : m.kind === 'tilting' ? tokens.loss : tokens.text.primary
  return (
    <Card title="Momentum">
      <Typography sx={{ fontSize: 20, fontWeight: 500, color, mt: 0.5 }} data-testid="momentum-label">{m.label}</Typography>
      <Typography sx={{ fontSize: 13, color: tokens.text.secondary }} data-testid="momentum-evidence">{m.evidence}</Typography>
    </Card>
  )
}

// ---------------------------------------------------------------- opponent

function PlayCountBar({ counts }: { counts: { rank: number | null; hub: number | null; custom: number | null; casual: number | null } }) {
  const tokens = useTokens()
  const chart = useChart()
  const segs = [
    ['Rank', counts.rank ?? 0, chart.series[1]],
    ['Casual', counts.casual ?? 0, chart.series[2]],
    ['Hub', counts.hub ?? 0, chart.series[0]],
    ['Room', counts.custom ?? 0, chart.series[5]],
  ] as const
  const total = segs.reduce((a, [, v]) => a + v, 0)
  if (!total) return null
  return (
    <Box sx={{ mt: 1.5 }}>
      <Box sx={{ display: 'flex', height: 6, borderRadius: 3, overflow: 'hidden' }}>
        {segs.filter(([, v]) => v > 0).map(([label, v, color]) => (
          <Box key={label} sx={{ width: `${(100 * v) / total}%`, bgcolor: color }} />
        ))}
      </Box>
      <Stack direction="row" sx={{ gap: 1.5, mt: 0.75, flexWrap: 'wrap' }}>
        {segs.filter(([, v]) => v > 0).map(([label, v, color]) => (
          <Typography key={label} sx={{ fontSize: 11, color: tokens.text.secondary }}>
            <Box component="span" sx={{ display: 'inline-block', width: 7, height: 7, borderRadius: '2px', bgcolor: color, mr: 0.5 }} />
            {label} <Num>{v.toLocaleString()}</Num>
          </Typography>
        ))}
      </Stack>
    </Box>
  )
}

export function topMains(usage: CharacterUsage[] | null | undefined, phase: number | null, n = 3): CharacterUsage[] {
  const rows = (usage ?? []).filter((u) => phase === null || u.season_id === phase)
  return [...rows].sort((a, b) => b.battle_count - a.battle_count).slice(0, n)
}

export function ScoutingCard({ data, chars, showName, onOpen }: {
  data: MonitorData
  chars: CharacterMap
  showName: boolean
  onOpen?: () => void
}) {
  const tokens = useTokens()
  const o = data.opponent
  if (!o) return <Card title="Last opponent"><Empty>No matches yet.</Empty></Card>
  const mains = topMains(o.character_usage, data.phase)
  return (
    <Card title="Last opponent" outline={tokens.them} testId="scouting-card">
      <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 2 }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontSize: 17, fontWeight: 500 }}>
            <OpponentName name={o.name} hidden={!showName} onClick={onOpen} />
          </Typography>
          <Typography sx={{ fontSize: 13, color: tokens.text.secondary, mt: 0.25 }}>
            {charName(chars, o.character_id)} &middot; <Num>{points(o.lp, 'lp')}</Num> LP &middot; <Num>{points(o.mr, 'mr')}</Num> MR
          </Typography>
        </Box>
        <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
          <Typography sx={{ fontSize: 12, color: tokens.text.muted }}>Overall record</Typography>
          <Num size={24}>
            <span data-testid="scouting-record">
              <Box component="span" sx={{ color: tokens.you }} data-testid="record-you">{o.head_to_head.wins}</Box>
              {' - '}
              <Box component="span" sx={{ color: tokens.them }} data-testid="record-them">{o.head_to_head.losses}</Box>
            </span>
          </Num>
        </Box>
      </Stack>
      <Typography sx={{ fontSize: 12, color: tokens.text.muted, mt: 1.5 }}>Mains this phase</Typography>
      {mains.length === 0 ? (
        <Typography sx={{ fontSize: 13, color: tokens.text.secondary }} data-testid="scouting-mains">
          {o.profile_fetched_at ? 'No phase data for this opponent.' : 'Fetched after the next sync.'}
        </Typography>
      ) : (
        <Stack direction="row" sx={{ gap: 2.5, flexWrap: 'wrap' }} data-testid="scouting-mains">
          {mains.map((m) => (
            <Typography key={m.character_id} sx={{ fontSize: 13 }}>
              {charName(chars, m.character_id)} <Num>{points(m.master_rating, 'mr')}</Num>
              <Box component="span" sx={{ color: tokens.text.muted }}> (peak <Num>{points(m.max_master_rating, 'mr')}</Num>)</Box>
            </Typography>
          ))}
        </Stack>
      )}
      {o.profile?.play_counts && <PlayCountBar counts={o.profile.play_counts} />}
    </Card>
  )
}

// ---------------------------------------------------------------- below the fold

const DRIVE_PARTS: [string, string][] = [
  ['Parry', 'gauge_rate_drive_guard'],
  ['Impact', 'gauge_rate_drive_impact'],
  ['Arts', 'gauge_rate_drive_arts'],
  ['Rush from parry', 'gauge_rate_drive_rush_from_parry'],
  ['Rush from cancel', 'gauge_rate_drive_rush_from_cancel'],
  ['Reversal', 'gauge_rate_drive_reversal'],
  ['Other', 'gauge_rate_drive_other'],
]
const SA_PARTS: [string, string][] = [
  ['SA1', 'gauge_rate_sa_lv1'],
  ['SA2', 'gauge_rate_sa_lv2'],
  ['SA3', 'gauge_rate_sa_lv3'],
  ['CA', 'gauge_rate_ca'],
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
    ['Time spent cornering opponents', fixed(n(stats, 'corner_time'))],
    ['Time spent being cornered', fixed(n(stats, 'cornered_time'))],
    ['Throw escape rate', rate(ratio(n(stats, 'throw_tech'), n(stats, 'received_throw_count')))],
    ['Drive parry successful uses', fixed(n(stats, 'drive_parry'))],
    ['Just parry rate', rate(ratio(n(stats, 'just_parry'), n(stats, 'drive_parry')))],
    ['Opponent drive impacts countered', rate(ratio(n(stats, 'drive_impact_to_drive_impact'), n(stats, 'received_drive_impact')))],
    ["Countered by opponent's drive impacts", rate(ratio(n(stats, 'received_drive_impact_to_drive_impact'), n(stats, 'drive_impact')))],
  ]
}

function GaugeBreakdown({ parts, stats, label }: { parts: [string, string][]; stats: Stats; label: string }) {
  const chart = useChart()
  const values = parts.map(([, k]) => n(stats, k) ?? 0)
  const total = values.reduce((a, b) => a + b, 0) || 1
  return (
    <Box>
      <Box sx={{ display: 'flex', height: 8, borderRadius: 4, overflow: 'hidden', mb: 1 }} role="img" aria-label={`${label} usage`}>
        {parts.map(([name], i) => (
          <Box key={name} sx={{ width: `${(100 * values[i]) / total}%`, bgcolor: chart.series[i % chart.series.length] }} />
        ))}
      </Box>
      {parts.map(([name, key], i) => (
        <Stack key={name} direction="row" sx={{ justifyContent: 'space-between', fontSize: 12, py: 0.2 }}>
          <span><Box component="span" sx={{ display: 'inline-block', width: 7, height: 7, borderRadius: '2px', bgcolor: chart.series[i % chart.series.length], mr: 0.75 }} />{name}</span>
          <Num>{n(stats, key) === null ? '-' : (100 * (n(stats, key) as number)).toFixed(2)}</Num>
        </Stack>
      ))}
    </Box>
  )
}

function UsageTable({ rows, chars }: { rows: CharacterUsage[]; chars: CharacterMap }) {
  return (
    <Table size="small">
      <TableHead>
        <TableRow>{['Character', 'MR | Peak', 'Battles', 'Win rate'].map((h) => <TableCell key={h}>{h}</TableCell>)}</TableRow>
      </TableHead>
      <TableBody>
        {rows.map((u) => (
          <TableRow key={`${u.season_id}-${u.character_id}`}>
            <TableCell>{charName(chars, u.character_id)}</TableCell>
            <TableCell><Num>{points(u.master_rating, 'mr')} | {points(u.max_master_rating, 'mr')}</Num></TableCell>
            <TableCell><Num>{u.battle_count}</Num></TableCell>
            <TableCell><Num>{u.win_rate === null ? '-' : `${Math.round(u.win_rate)}%`}</Num></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

function Details({ data, chars, showName, kind }: { data: MonitorData; chars: CharacterMap; showName: boolean; kind: 'lp' | 'mr' }) {
  const tokens = useTokens()
  const myChar = charName(chars, data.me.character_id)
  const phaseChip = data.phase !== null ? `Phase ${data.phase}` : null
  const usage = data.opponent?.character_usage ?? []
  const phases = [...new Set(usage.map((u) => u.season_id))].sort((a, b) => b - a)
  const icon = { region: <HomeIcon fontSize="small" />, character: <PublicIcon fontSize="small" />, all: <PersonIcon fontSize="small" /> }
  return (
    <>
      <SectionTitle>More from this session</SectionTitle>
      <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: 'minmax(0, 3fr) minmax(320px, 1fr)', alignItems: 'start' }}>
      <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', alignItems: 'start' }}>
        <GaugeCard title={`${myChar} last 100`} chips={[data.battle_type ? BATTLE_TYPES[data.battle_type] : 'All Match']} rec={data.last_100} />
        <GaugeCard title={`${myChar} vs all`} chips={[phaseChip, 'All Match']} rec={data.vs_all} />
        <Card title="Master Rating ranking">
          {!data.ranking?.length && <Typography sx={{ fontSize: 12, color: tokens.text.muted }}>Appears after the first sync.</Typography>}
          {data.ranking?.map((r) => (
            <Stack key={r.scope} direction="row" spacing={1} sx={{ py: 0.5, alignItems: 'center' }}>
              <Box sx={{ color: tokens.text.muted, display: 'flex' }}>{icon[r.scope]}</Box>
              <Typography sx={{ flex: 1, fontSize: 13 }}>
                {r.scope === 'all' ? 'All characters' : charName(chars, r.character_id)}
                {r.scope === 'region' && <Box component="span" sx={{ color: tokens.text.muted }}> &middot; {r.label}</Box>}
              </Typography>
              <Num>{num(r.rank)}</Num>
              <Typography sx={{ width: 76, textAlign: 'right', fontSize: 12, color: tokens.text.muted }}>/ {r.total ? num(r.total) : '-'}</Typography>
            </Stack>
          ))}
        </Card>
        <Card title="Average over last 100 matches">
          {!data.battle_stats && <Typography sx={{ fontSize: 12, color: tokens.text.muted }}>Appears after the first sync.</Typography>}
          {data.battle_stats && averages(data.battle_stats).map(([label, value]) => (
            <Stack key={label} direction="row" sx={{ justifyContent: 'space-between', fontSize: 12, py: 0.3 }}>
              <span>{label}</span><Num>{value}</Num>
            </Stack>
          ))}
        </Card>
        <Card title="Drive gauge usage">
          {data.battle_stats ? <GaugeBreakdown parts={DRIVE_PARTS} stats={data.battle_stats} label="Drive" /> : <Typography sx={{ fontSize: 12, color: tokens.text.muted }}>-</Typography>}
        </Card>
        <Card title="SA gauge usage">
          {data.battle_stats ? <GaugeBreakdown parts={SA_PARTS} stats={data.battle_stats} label="SA" /> : <Typography sx={{ fontSize: 12, color: tokens.text.muted }}>-</Typography>}
        </Card>
        {phases.length > 0 && (
          <Card title={<>Character usage &middot; <OpponentName name={data.opponent?.name} hidden={!showName} /></>}>
            {phases.map((p) => (
              <Box key={p} sx={{ mb: 1 }}>
                <Typography sx={{ fontSize: 12, color: tokens.text.muted, mb: 0.5 }}>Phase {p}</Typography>
                <UsageTable rows={usage.filter((u) => u.season_id === p)} chars={chars} />
              </Box>
            ))}
          </Card>
        )}
      </Box>
        <Card
          title="Battle history"
          chips={[data.battle_type ? BATTLE_TYPES[data.battle_type] : 'All Match']}
          action={
            <Typography sx={{ fontSize: 12, color: tokens.text.secondary, textAlign: 'right' }}>
              Best streak <Num color={tokens.win}>{data.session.max_win_streak}</Num> &middot; Worst <Num color={tokens.loss}>{data.session.max_lose_streak}</Num>
            </Typography>
          }
        >
          {data.recent.length === 0 && <Empty>No matches.</Empty>}
          {data.recent.slice(0, 15).map((b) => (
            <HistoryRow key={b.replay_id} b={b} kind={kind} chars={chars} showName={showName} />
          ))}
        </Card>
      </Box>
    </>
  )
}

// ---------------------------------------------------------------- screen

export default function Session() {
  const tokens = useTokens()
  const { data: settings } = useSettings()
  const { data: meta } = useMeta()
  const { map: chars } = useCharacters()
  const update = useUpdateSettings()
  const navigate = useNavigate()
  const ms = settings!.monitor
  const sessionStart = ms.session_start ?? meta?.app_started_at ?? null
  const setMonitor = (patch: Partial<typeof ms>) => update.mutate({ monitor: patch })

  const q = useQuery({
    queryKey: ['monitor', ms.battle_type, sessionStart],
    queryFn: () => api.monitor(ms.battle_type, sessionStart),
    enabled: !!meta,
    refetchInterval: 60_000,
  })
  const data = q.data
  const myChar = data?.me.character_id ?? null
  const sessionFilters = { battle_type: ms.battle_type, date_from: sessionStart }
  const pts = useQuery({
    queryKey: ['session-points', myChar, sessionStart, ms.battle_type, ms.point_type],
    queryFn: () => api.points({ ...sessionFilters, my_character: myChar }, ms.point_type),
    enabled: !!data && myChar !== null,
  })
  const sets = useQuery({
    queryKey: ['session-sets', sessionStart, ms.battle_type],
    queryFn: () => api.battles(sessionFilters, 'sets', 0, 200),
    enabled: !!meta,
  })

  const chips = (
    <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
      <ToggleButtonGroup exclusive size="small" value={ms.point_type} onChange={(_, v) => v && setMonitor({ point_type: v })}
        sx={{ '& .MuiToggleButton-root': { py: 0.25, px: 1.5, fontSize: 12 } }}>
        <ToggleButton value="lp">LP</ToggleButton>
        <ToggleButton value="mr">MR</ToggleButton>
      </ToggleButtonGroup>
      <FilterChip label="Mode" value={BATTLE_TYPES[ms.battle_type]}>
        <BattleTypeSelect value={ms.battle_type} allowAll={false} onChange={(v) => setMonitor({ battle_type: v ?? 1 })} />
      </FilterChip>
      <FilterChip label="Since" value={dateTime(sessionStart)}>
        <Stack spacing={1.5}>
          <TextField size="small" type="datetime-local" label="Session start" value={toLocalInput(sessionStart)}
            onChange={(e) => { const t = fromLocalInput(e.target.value); if (t) setMonitor({ session_start: t }) }}
            slotProps={{ inputLabel: { shrink: true } }} />
          <Button size="small" variant="outlined" onClick={() => setMonitor({ session_start: Math.floor(Date.now() / 1000) })}>Start a new session now</Button>
        </Stack>
      </FilterChip>
      <Stack direction="row" sx={{ alignItems: 'center', ml: 0.5 }}>
        <Switch size="small" checked={ms.show_opponent_name} onChange={(e) => setMonitor({ show_opponent_name: e.target.checked })}
          slotProps={{ input: { 'aria-label': 'Show opponent names' } }} />
        <Typography sx={{ fontSize: 12, color: tokens.text.secondary }}>Opponent names</Typography>
      </Stack>
    </Stack>
  )

  if (!data) {
    return <ScreenLayout title="Session" chips={chips}><Empty>{q.isError ? 'Could not load data.' : 'Loading...'}</Empty></ScreenLayout>
  }

  const kind = ms.point_type
  const current = kind === 'lp' ? data.me.lp : data.me.mr
  const delta = kind === 'lp' ? data.me.lp_delta : data.me.mr_delta
  const trend = sessionTrend((pts.data?.series ?? []).map((p) => p.value), current)
  const sessionResults = [...data.recent].filter((b) => b.uploaded_at >= data.session_start).reverse().map((b) => b.result)
  const myCharName = charName(chars, myChar)
  const matchup = data.matchup

  return (
    <ScreenLayout
      title="Session"
      subtitle={<>{data.me.fighter_id ?? ''} &middot; {myCharName}</>}
      chips={chips}
    >
      <Stack spacing={1.25}>
        <Headline value={current} delta={delta} kind={kind} trend={trend} character={myCharName} peak={data.me.phase_peak} session={data.session} />
        <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
          <SetStrip log={sets.data} />
          <MomentumCard m={momentum(sessionResults)} />
          <Card title={matchup ? `${myCharName} vs ${charName(chars, matchup.opponent_character_id)}` : 'Current matchup'}
            chips={[data.phase !== null ? `Phase ${data.phase}` : null]}>
            <Num size={20}>{pct(matchup?.win_rate ?? null, 1)}</Num>
            {matchup ? <RecordLine rec={matchup} /> : <Typography sx={{ fontSize: 12, color: tokens.text.muted }}>No matches yet</Typography>}
          </Card>
        </Box>
        <ScoutingCard data={data} chars={chars} showName={ms.show_opponent_name}
          onOpen={data.opponent ? () => navigate(`/matchups?opponent=${data.opponent!.short_id}`) : undefined} />
      </Stack>
      <Details data={data} chars={chars} showName={ms.show_opponent_name} kind={kind} />
    </ScreenLayout>
  )
}
