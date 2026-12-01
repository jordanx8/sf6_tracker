import {
  Box,
  List,
  ListItemButton,
  ListItemText,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { api } from '../api/client'
import { Card, Empty } from '../components/common'
import { ScreenLayout } from '../components/ScreenLayout'
import { useCharacters, useSeasons } from '../hooks/data'
import { BATTLE_TYPES, charName, num, pct, points } from '../lib/format'
import { leagueName } from './Analytics'

function day(ts: number): string {
  return ts >= 2 ** 31 - 1 ? 'now' : new Date(ts * 1000).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
}

export default function Seasons() {
  const { data: seasons } = useSeasons()
  const { map: chars } = useCharacters()
  const [phase, setPhase] = useState<number | null>(null)
  useEffect(() => {
    if (phase === null && seasons?.phases.length) setPhase(seasons.current ?? seasons.phases[0].phase_id)
  }, [seasons, phase])
  const q = useQuery({ queryKey: ['season', phase], queryFn: () => api.season(phase!), enabled: phase !== null })
  const meta = seasons?.phases.find((p) => p.phase_id === phase)
  const d = q.data

  const panel = (
    <List dense disablePadding>
      {seasons?.phases.map((p) => (
        <ListItemButton key={p.phase_id} selected={p.phase_id === phase} onClick={() => setPhase(p.phase_id)}>
          <ListItemText
            primary={`Phase ${p.phase_id}${p.phase_id === seasons.current ? ' (current)' : ''}`}
            secondary={`${day(p.start_at)} - ${day(p.end_at)}`}
          />
        </ListItemButton>
      ))}
    </List>
  )

  return (
    <ScreenLayout title="Season History" panel={panel}>
      {!d || !meta ? <Empty>Loading...</Empty> : (
        <Stack spacing={1.5}>
          <Box>
            <Typography variant="h6" sx={{ fontSize: 18, fontWeight: 600 }}>Phase {d.phase_id}</Typography>
            <Typography variant="caption" color="text.secondary">
              {day(meta.start_at)} - {day(meta.end_at)} {meta.closed ? '' : '(in progress)'}
            </Typography>
          </Box>
          <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', alignItems: 'start' }}>
            <Card title="Final league results" chips={[d.snapshot_source ? `from ${d.snapshot_source === 'lpp6' ? 'LPP6' : 'Buckler'}` : null]}>
              {d.snapshot.length === 0 ? (
                <Typography variant="caption" color="text.secondary">
                  {meta.closed ? 'No end-of-phase snapshot was recorded for this phase.' : 'Recorded when this phase ends.'}
                </Typography>
              ) : (
                <Table size="small">
                  <TableHead>
                    <TableRow>{['Character', 'League', 'LP', 'MR', 'MR Rank'].map((h) => <TableCell key={h}>{h}</TableCell>)}</TableRow>
                  </TableHead>
                  <TableBody>
                    {d.snapshot.map((s) => (
                      <TableRow key={`${s.type_id}-${s.character_id}`}>
                        <TableCell>{charName(chars, s.character_id)}</TableCell>
                        <TableCell>{leagueName(s.league_rank)}</TableCell>
                        <TableCell>{points(s.league_point, 'lp')}</TableCell>
                        <TableCell>{points(s.master_rating, 'mr')}</TableCell>
                        <TableCell>{s.master_rating_ranking ? num(s.master_rating_ranking) : '-'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Card>
            <Card title="Your matches this phase" chips={[`${d.totals.matches.toLocaleString()} matches`, `${pct(d.totals.win_rate)} win rate`]}>
              {d.totals.matches === 0 ? <Typography variant="caption" color="text.secondary">No recorded matches.</Typography> : (
                <>
                  <Table size="small">
                    <TableHead>
                      <TableRow>{['Battle Type', 'Matches', 'Wins', 'Losses', 'Win Rate'].map((h) => <TableCell key={h}>{h}</TableCell>)}</TableRow>
                    </TableHead>
                    <TableBody>
                      {d.by_battle_type.map((r) => (
                        <TableRow key={r.battle_type}>
                          <TableCell>{BATTLE_TYPES[r.battle_type] ?? r.battle_type}</TableCell>
                          <TableCell>{r.matches}</TableCell><TableCell>{r.wins}</TableCell><TableCell>{r.losses}</TableCell>
                          <TableCell>{pct(r.win_rate)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  <Table size="small" sx={{ mt: 2 }}>
                    <TableHead>
                      <TableRow>{['Character', 'Matches', 'Wins', 'Losses', 'Win Rate'].map((h) => <TableCell key={h}>{h}</TableCell>)}</TableRow>
                    </TableHead>
                    <TableBody>
                      {d.by_character.map((r) => (
                        <TableRow key={r.character_id}>
                          <TableCell>{charName(chars, r.character_id)}</TableCell>
                          <TableCell>{r.matches}</TableCell><TableCell>{r.wins}</TableCell><TableCell>{r.losses}</TableCell>
                          <TableCell>{pct(r.win_rate)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </>
              )}
            </Card>
          </Box>
        </Stack>
      )}
    </ScreenLayout>
  )
}
