import CloseIcon from '@mui/icons-material/Close'
import { Alert, Box, Button, IconButton, Stack, Tab, Tabs, Typography } from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api, type Filters, type ViewMode } from '../api/client'
import { BattleLogTab, DetailedTab, LeagueTab, TimeTab, TrendTab, WinRateByCharacter } from '../components/analyticsTabs'
import { Card, Empty, Num, RateGauge, RecordLine, ResultBadge, SectionTitle } from '../components/common'
import { defaultFilters, toApiFilters, type FilterState } from '../components/filterControls'
import { FilterChips } from '../components/FilterChips'
import { HeatGrid, type Selection } from '../components/HeatGrid'
import { ScreenLayout } from '../components/ScreenLayout'
import { useCharacters, usePersistedFilters, useSeasons, useSettings } from '../hooks/data'
import { charName, pct, type CharacterMap } from '../lib/format'
import { savedFilters } from '../lib/nav'
import { useTokens } from '../theme'

/** The battle-log filters with a selected matchup applied (or unchanged). */
export function narrowFilters(filters: Filters, sel: Selection | null): Filters {
  return sel ? { ...filters, my_character: sel.my, opponent_characters: [sel.opp] } : filters
}

const TABS = ['Battle Log', 'By Character', 'By League', 'Trend', 'Time of Day', 'Detailed'] as const

interface Saved {
  filters: FilterState
  mode: ViewMode
  tab: number
}

/** The one-off view opened from a friend's record: every phase and battle type, on the battle log. */
export function allTimeView(saved: { mode: ViewMode }): Saved {
  return { filters: defaultFilters(null, { phase: 'all', battleType: null }), mode: saved.mode, tab: 0 }
}

function DrillDown({ filters, sel, chars, onClear }: { filters: Filters; sel: Selection; chars: CharacterMap; onClear: () => void }) {
  const tokens = useTokens()
  const f = { ...filters, my_character: sel.my, opponent_characters: [sel.opp] }
  const sets = useQuery({ queryKey: ['drill-sets', f], queryFn: () => api.battles(f, 'sets', 0, 1) })
  const recent = useQuery({ queryKey: ['drill-recent', f], queryFn: () => api.battles(f, 'matches', 0, 10) })
  const rec = sets.data?.summary
  const setRec = sets.data?.group_summary
  return (
    <Card
      title="Selected matchup"
      accent
      action={<IconButton size="small" aria-label="Clear matchup" onClick={onClear}><CloseIcon fontSize="small" /></IconButton>}
      sx={{ height: '100%' }}
    >
      <Typography sx={{ fontSize: 17, fontWeight: 500 }} data-testid="drill-title">
        {charName(chars, sel.my)} vs {charName(chars, sel.opp)}
      </Typography>
      <Stack direction="row" sx={{ gap: 3, my: 1.5, alignItems: 'center' }}>
        <RateGauge rate={rec?.win_rate ?? null} size={64} />
        <Box>
          <Num size={20}>{rec ? `${rec.wins}-${rec.losses}` : '-'}</Num>
          <Typography sx={{ fontSize: 12, color: tokens.text.muted }}>matches</Typography>
        </Box>
        <Box>
          <Num size={20}>{setRec ? `${setRec.wins}-${setRec.losses}` : '-'}</Num>
          <Typography sx={{ fontSize: 12, color: tokens.text.muted }}>sets</Typography>
        </Box>
      </Stack>
      <Typography sx={{ fontSize: 12, color: tokens.text.muted, mb: 0.5 }}>Recent</Typography>
      {(recent.data?.items ?? []).map((b) => (
        <Stack key={b.replay_id} direction="row" spacing={1} sx={{ alignItems: 'center', py: 0.4 }}>
          <ResultBadge result={b.result} />
          <Num>{b.my_round_wins}-{b.opponent_round_wins}</Num>
          <Typography sx={{ fontSize: 13, color: tokens.them, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.opponent_name}</Typography>
        </Stack>
      ))}
    </Card>
  )
}

function Overview({ rec }: { rec: { matches: number; wins: number; losses: number; draws: number; win_rate: number | null } | undefined }) {
  const tokens = useTokens()
  return (
    <Card title="Filtered matches" sx={{ height: '100%' }}>
      <Stack direction="row" sx={{ gap: 2, alignItems: 'center', my: 1 }}>
        <RateGauge rate={rec?.win_rate ?? null} size={64} />
        {rec && <RecordLine rec={rec} />}
      </Stack>
      <Typography sx={{ fontSize: 12, color: tokens.text.muted }}>
        Pick a cell to see that matchup's record, sets and latest games, and to narrow the battle log.
      </Typography>
    </Card>
  )
}

export default function Matchups() {
  const tokens = useTokens()
  const { data: settings } = useSettings()
  const { data: seasons } = useSeasons()
  const { map: chars, list } = useCharacters()
  const [params, setParams] = useSearchParams()
  const [state, setState] = useState<Saved | null>(null)
  const [selected, setSelected] = useState<Selection | null>(null)
  const [showAll, setShowAll] = useState(false)

  useEffect(() => {
    if (state || !seasons) return
    const saved = savedFilters<Saved>(settings, 'matchups')
    setState({
      filters: { ...defaultFilters(seasons.current), ...(saved?.filters ?? {}) },
      mode: saved?.mode ?? 'matches',
      tab: Math.min(saved?.tab ?? 0, TABS.length - 1),
    })
  }, [seasons, settings, state])
  // Only the saved state is persisted; the one-off view below never reaches settings (design D2).
  usePersistedFilters('matchups', state, !!state)

  const opponentId = params.get('opponent') ? Number(params.get('opponent')) : null
  // Opened from a friend's record: all time and every battle type, so the record matches the Friends screen.
  const oneOffKey = opponentId && params.get('scope') === 'all' ? String(opponentId) : null
  const [oneOff, setOneOff] = useState<{ key: string; view: Saved } | null>(null)
  const view = useMemo<Saved | null>(
    () => (!state ? null : !oneOffKey ? state : oneOff?.key === oneOffKey ? oneOff.view : allTimeView(state)),
    [state, oneOffKey, oneOff],
  )
  const filters = useMemo(
    () => (view ? toApiFilters(view.filters, opponentId ? { opponent_short_id: opponentId } : {}) : null),
    [view, opponentId],
  )
  const grid = useQuery({ queryKey: ['matchups', filters], queryFn: () => api.matchups(filters!), enabled: !!filters })
  const summary = useQuery({ queryKey: ['battles-summary', filters], queryFn: () => api.battles(filters!, 'matches', 0, 1), enabled: !!filters })
  useEffect(() => setSelected(null), [JSON.stringify(filters)])

  if (!state || !view || !filters) return <ScreenLayout title="Matchups"><Empty>Loading...</Empty></ScreenLayout>
  const set = (patch: Partial<Saved>) =>
    oneOffKey ? setOneOff({ key: oneOffKey, view: { ...view, ...patch } }) : setState({ ...state, ...patch })
  const logFilters = narrowFilters(filters, selected)
  const rec = summary.data?.summary
  const opponentName = opponentId ? (params.get('name') ?? summary.data?.items[0]?.opponent_name ?? `#${opponentId}`) : null

  return (
    <ScreenLayout
      title="Matchups"
      chips={<FilterChips value={view.filters} onChange={(v) => set({ filters: v })} characters={list} seasons={seasons} />}
      aside={
        <Box sx={{ textAlign: 'right' }}>
          <Num size={20}>{rec ? rec.matches.toLocaleString() : '-'}</Num>
          <Typography sx={{ fontSize: 12, color: tokens.text.muted }}>Battles &middot; {pct(rec?.win_rate ?? null)}</Typography>
        </Box>
      }
    >
      {opponentId && rec && (
        <Alert severity="info" sx={{ mb: 1.5 }}
          action={<IconButton size="small" aria-label="Clear opponent" onClick={() => setParams({})}><CloseIcon fontSize="small" /></IconButton>}>
          Head-to-head vs <Box component="b" sx={{ color: tokens.them }}>{opponentName}</Box>: {rec.wins} W - {rec.losses} L{rec.draws ? ` - ${rec.draws} D` : ''} ({pct(rec.win_rate)}) {oneOffKey ? 'across all your matches' : 'in the selected range'}
        </Alert>
      )}
      <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: 'minmax(0, 1.7fr) minmax(300px, 1fr)', alignItems: 'stretch' }}>
        <Card
          title="Win rate by matchup"
          action={
            <Button size="small" onClick={() => setShowAll(!showAll)} sx={{ fontSize: 11 }}>
              {showAll ? 'Played only' : 'Show all characters'}
            </Button>
          }
        >
          <HeatGrid pairs={grid.data?.pairs ?? []} chars={chars} selected={selected} onSelect={setSelected} showAll={showAll} />
          <Stack direction="row" sx={{ gap: 2, mt: 1.25, fontSize: 11, color: tokens.text.muted, alignItems: 'center' }}>
            <span><Box component="span" sx={{ display: 'inline-block', width: 10, height: 10, borderRadius: '2px', bgcolor: tokens.win, mr: 0.5 }} />winning</span>
            <span><Box component="span" sx={{ display: 'inline-block', width: 10, height: 10, borderRadius: '2px', bgcolor: tokens.loss, mr: 0.5 }} />losing</span>
            <span>Fainter = fewer games &middot; number = win %</span>
          </Stack>
        </Card>
        {selected ? (
          <DrillDown filters={filters} sel={selected} chars={chars} onClear={() => setSelected(null)} />
        ) : (
          <Overview rec={rec} />
        )}
      </Box>
      <SectionTitle>
        {selected ? `Battles: ${charName(chars, selected.my)} vs ${charName(chars, selected.opp)}` : 'Battles'}
      </SectionTitle>
      <Tabs value={view.tab} onChange={(_, t) => set({ tab: t })} sx={{ borderBottom: `1px solid ${tokens.border}`, mb: 1.5 }}>
        {TABS.map((t) => <Tab key={t} label={t} />)}
      </Tabs>
      <Box sx={{ minHeight: 420 }}>
        {view.tab === 0 && (
          <Box sx={{ height: 620 }}>
            <BattleLogTab filters={logFilters} mode={view.mode} setMode={(m) => set({ mode: m })} chars={chars}
              onOpponent={(id, name) => setParams({ opponent: String(id), name })} />
          </Box>
        )}
        {view.tab === 1 && <WinRateByCharacter filters={logFilters} chars={chars} />}
        {view.tab === 2 && <LeagueTab filters={logFilters} />}
        {view.tab === 3 && <TrendTab filters={logFilters} />}
        {view.tab === 4 && <TimeTab filters={logFilters} />}
        {view.tab === 5 && <DetailedTab filters={logFilters} chars={chars} />}
      </Box>
    </ScreenLayout>
  )
}
