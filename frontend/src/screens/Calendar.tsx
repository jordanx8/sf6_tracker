import { Box, ButtonBase, Stack, Table, TableBody, TableCell, TableHead, TableRow, Tooltip, Typography } from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { api } from '../api/client'
import type { HourRow, TrendRow } from '../api/types'
import { Card, Empty, FromMatches, Num, SectionTitle } from '../components/common'
import { ScreenLayout } from '../components/ScreenLayout'
import { useCharacters, useSeasons } from '../hooks/data'
import { hourLabel, longDate, monthDay } from '../lib/datetime'
import { BATTLE_TYPES, charName, num, pct, points } from '../lib/format'
import { heatCell } from '../lib/heat'
import { useTokens } from '../theme'
import { leagueName } from '../theme/leagues'

const OPEN_END = 2 ** 31 - 1
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function dayKey(d: Date): string {
  const p = (x: number) => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function phaseDate(ts: number): string {
  return ts >= OPEN_END ? 'now' : longDate(ts)
}

export interface DayCell {
  key: string
  date: Date
  col: number
  row: number
  data: TrendRow | null
  future: boolean
}

/** Every day of the phase (unix seconds), laid out as weeks (columns) by weekdays (rows).
 * Days after `nowTs` are included (marked future) so the grid shows the whole phase. */
export function calendarDays(startTs: number, endTs: number, rows: TrendRow[], nowTs = Date.now() / 1000): DayCell[] {
  const byDate = new Map(rows.map((r) => [r.date, r]))
  const start = new Date(startTs * 1000)
  start.setHours(0, 0, 0, 0)
  const end = new Date((endTs >= OPEN_END ? Math.max(nowTs, startTs) : endTs) * 1000)
  const today = new Date(nowTs * 1000)
  today.setHours(23, 59, 59, 999)
  const out: DayCell[] = []
  const offset = start.getDay()
  for (let i = 0, d = new Date(start); d <= end && i < 400; i++, d.setDate(d.getDate() + 1)) {
    const key = dayKey(d)
    out.push({ key, date: new Date(d), col: Math.floor((i + offset) / 7), row: d.getDay(), data: byDate.get(key) ?? null, future: d > today })
  }
  return out
}

export function dayLabel(c: DayCell): string {
  const date = monthDay(c.date)
  if (!c.data || c.data.matches === 0) return `${date} · no matches`
  const r = c.data
  return `${date} · ${r.matches} matches · ${r.wins}-${r.losses} · ${pct(r.win_rate, 0)}`
}

function DayHeatmap({ days }: { days: DayCell[] }) {
  const tokens = useTokens()
  const cols = days.length ? days[days.length - 1].col + 1 : 0
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: `32px repeat(${cols}, 18px)`, gridTemplateRows: 'repeat(7, 18px)', gap: '4px', overflowX: 'auto' }}
      role="grid" aria-label="Days played this phase">
      {WEEKDAYS.map((w, i) => (
        <Typography key={w} sx={{ gridColumn: 1, gridRow: i + 1, fontSize: 10, color: tokens.text.muted, alignSelf: 'center' }}>
          {i % 2 ? w : ''}
        </Typography>
      ))}
      {days.map((c) => {
        const cell = heatCell(c.data?.win_rate ?? null, c.data?.matches ?? 0, tokens)
        const label = c.future ? `${monthDay(c.date)} · upcoming` : dayLabel(c)
        return (
          <Tooltip key={c.key} title={label} disableInteractive>
            <Box
              role="gridcell"
              aria-label={label}
              data-day={c.key}
              sx={{
                gridColumn: c.col + 2,
                gridRow: c.row + 1,
                borderRadius: '3px',
                bgcolor: c.data && c.data.matches > 0 ? cell.background : tokens.bg.card,
                border: `1px ${c.future ? 'dashed' : 'solid'} ${c.data && c.data.matches > 0 ? 'transparent' : tokens.border}`,
                opacity: c.future ? 0.45 : 1,
              }}
            />
          </Tooltip>
        )
      })}
    </Box>
  )
}

function HourStrip({ rows }: { rows: HourRow[] }) {
  const tokens = useTokens()
  const byHour = new Map(rows.map((r) => [r.hour, r]))
  const max = Math.max(1, ...rows.map((r) => r.matches))
  return (
    <Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(24, minmax(0, 1fr))', gap: '3px', alignItems: 'end', height: 64 }} data-testid="hour-strip">
        {Array.from({ length: 24 }, (_, h) => {
          const r = byHour.get(h)
          const label = r ? `${hourLabel(h)} · ${r.matches} matches · ${r.wins}-${r.losses} · ${pct(r.win_rate, 0)}` : `${hourLabel(h)} · no matches`
          return (
            <Tooltip key={h} title={label} disableInteractive>
              <Box aria-label={label} data-hour={h} data-matches={r?.matches ?? 0}
                sx={{ height: `${Math.max(3, (100 * (r?.matches ?? 0)) / max)}%`, borderRadius: '3px 3px 0 0',
                  bgcolor: r ? heatCell(r.win_rate, r.matches, tokens).background : tokens.bg.raised }} />
            </Tooltip>
          )
        })}
      </Box>
      <Stack direction="row" sx={{ justifyContent: 'space-between', mt: 0.5 }}>
        {[0, 6, 12, 18, 23].map((h) => <Typography key={h} sx={{ fontSize: 10, color: tokens.text.muted }}>{hourLabel(h)}</Typography>)}
      </Stack>
    </Box>
  )
}

export default function Calendar() {
  const tokens = useTokens()
  const { data: seasons } = useSeasons()
  const { map: chars } = useCharacters()
  const [phase, setPhase] = useState<number | null>(null)
  useEffect(() => {
    if (phase === null && seasons?.phases.length) setPhase(seasons.current ?? seasons.phases[0].phase_id)
  }, [seasons, phase])
  const filters = useMemo(() => ({ phase }), [phase])
  const trend = useQuery({ queryKey: ['cal-trend', phase], queryFn: () => api.winRateTrend(filters), enabled: phase !== null })
  const hours = useQuery({ queryKey: ['cal-hours', phase], queryFn: () => api.winRatesByHour(filters), enabled: phase !== null })
  const detail = useQuery({ queryKey: ['season', phase], queryFn: () => api.season(phase!), enabled: phase !== null })
  const meta = seasons?.phases.find((p) => p.phase_id === phase)
  const days = useMemo(() => (meta ? calendarDays(meta.start_at, meta.end_at, trend.data ?? []) : []), [meta, trend.data])
  const d = detail.data
  const played = days.filter((c) => c.data && c.data.matches > 0).length
  const elapsed = days.filter((c) => !c.future).length

  const timeline = (
    <Stack direction="row" sx={{ gap: 0.75, flexWrap: 'wrap' }} role="tablist" aria-label="Phase">
      {seasons?.phases.map((p) => (
        <ButtonBase key={p.phase_id} role="tab" aria-selected={p.phase_id === phase} onClick={() => setPhase(p.phase_id)}
          sx={{
            px: 1.25, py: 0.4, borderRadius: '999px', fontSize: 12,
            border: `1px solid ${p.phase_id === phase ? tokens.accent : tokens.border}`,
            bgcolor: p.phase_id === phase ? tokens.bg.raised : 'transparent',
            color: p.phase_id === phase ? tokens.text.primary : tokens.text.secondary,
          }}>
          {p.phase_id === seasons.current ? `Phase ${p.phase_id} · now` : `Phase ${p.phase_id}`}
        </ButtonBase>
      ))}
    </Stack>
  )

  return (
    <ScreenLayout title="Calendar" subtitle={meta ? `${phaseDate(meta.start_at)} - ${phaseDate(meta.end_at)}` : undefined} chips={timeline}>
      {!d || !meta ? <Empty>Loading...</Empty> : (
        <>
          <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: 'minmax(0, 1.7fr) minmax(280px, 1fr)', alignItems: 'stretch' }}>
            <Card title={`Days played · ${played} of ${elapsed}${elapsed < days.length ? ' so far' : ''}`} accent>
              <DayHeatmap days={days} />
              <Typography sx={{ fontSize: 11, color: tokens.text.muted, mt: 1 }}>Color = win rate (blue winning, red losing) · fainter = fewer games · hover a day for details</Typography>
              <Typography sx={{ fontSize: 12, color: tokens.text.muted, mt: 2, mb: 0.75 }}>Hour of day</Typography>
              <HourStrip rows={hours.data ?? []} />
            </Card>
            <Card title="This phase">
              <Num size={28}>{d.totals.matches.toLocaleString()}</Num>
              <Typography sx={{ fontSize: 12, color: tokens.text.muted, mb: 1.5 }}>matches &middot; {pct(d.totals.win_rate)} win rate</Typography>
              {d.by_battle_type.map((r) => (
                <Stack key={r.battle_type} direction="row" sx={{ justifyContent: 'space-between', fontSize: 13, py: 0.3 }}>
                  <span>{BATTLE_TYPES[r.battle_type] ?? r.battle_type}</span>
                  <span><Num>{r.wins}-{r.losses}</Num> <Box component="span" sx={{ color: tokens.text.muted }}>{pct(r.win_rate, 0)}</Box></span>
                </Stack>
              ))}
              <Typography sx={{ fontSize: 12, color: tokens.text.muted, mt: 1.5, mb: 0.5 }}>By character</Typography>
              {d.by_character.slice(0, 6).map((r) => (
                <Stack key={r.character_id} direction="row" sx={{ justifyContent: 'space-between', fontSize: 13, py: 0.3 }}>
                  <span>{charName(chars, r.character_id)}</span>
                  <span><Num>{r.wins}-{r.losses}</Num> <Box component="span" sx={{ color: tokens.text.muted }}>{pct(r.win_rate, 0)}</Box></span>
                </Stack>
              ))}
            </Card>
          </Box>
          <SectionTitle>Final league results {d.snapshot_source ? `· from ${d.snapshot_source === 'lpp6' ? 'LPP6' : 'Buckler'}` : ''}</SectionTitle>
          <Card>
            {d.snapshot.length === 0 ? (
              <Typography sx={{ fontSize: 13, color: tokens.text.muted }} data-testid="snapshot-note">
                {meta.closed ? 'No end-of-phase snapshot was recorded for this phase.' : 'Recorded when this phase ends.'}
              </Typography>
            ) : (
              <Table size="small">
                <TableHead>
                  <TableRow>{['Character', 'League', 'LP', 'MR', 'Peak MR', 'MR rank'].map((h) => <TableCell key={h}>{h}</TableCell>)}</TableRow>
                </TableHead>
                <TableBody>
                  {d.snapshot.map((s) => (
                    <TableRow key={`${s.type_id}-${s.character_id}`}>
                      <TableCell>{charName(chars, s.character_id)}</TableCell>
                      <TableCell>{leagueName(s.league_rank)}</TableCell>
                      <TableCell><Num>{points(s.league_point, 'lp')}</Num></TableCell>
                      <TableCell><Num>{points(s.master_rating, 'mr')}</Num></TableCell>
                      <TableCell data-testid="peak-mr">
                        <Num>{points(s.peak_mr, 'mr')}</Num>
                        {s.peak_mr && s.peak_source === 'matches' ? <FromMatches /> : null}
                      </TableCell>
                      <TableCell><Num>{s.master_rating_ranking ? num(s.master_rating_ranking) : '-'}</Num></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </>
      )}
    </ScreenLayout>
  )
}
