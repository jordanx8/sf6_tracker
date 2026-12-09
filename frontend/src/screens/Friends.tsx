// Friends: who is on, where, when they last played, and your record against them (friends-list spec).
import ClearIcon from '@mui/icons-material/Clear'
import LoginIcon from '@mui/icons-material/Login'
import RefreshIcon from '@mui/icons-material/Refresh'
import SearchIcon from '@mui/icons-material/Search'
import { Box, Button, ButtonBase, CircularProgress, IconButton, InputAdornment, Stack, TextField, Tooltip, Typography } from '@mui/material'
import { useMutation } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import type { Friend, FriendRecord, FriendsResponse } from '../api/types'
import { Card, Empty, Num } from '../components/common'
import { ScreenLayout } from '../components/ScreenLayout'
import { useFriends, useRefreshFriends } from '../hooks/data'
import { ago, shortDate } from '../lib/datetime'
import { BATTLE_TYPES, locationText, pct, points } from '../lib/format'
import { useTokens } from '../theme'

/** Fighter, status, activity, main, record - narrow enough for a ~720 px window. */
const COLUMNS = 'minmax(120px, 1.4fr) minmax(110px, 1.2fr) minmax(100px, 0.9fr) minmax(110px, 1fr) minmax(80px, 0.7fr)'

/** Re-render every 15 s so "checked 2m ago" and "last played" stay current. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now() / 1000)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() / 1000), 15_000)
    return () => clearInterval(t)
  }, [])
  return now
}

function StatusCell({ f }: { f: Friend }) {
  const tokens = useTokens()
  const where = locationText(f.location)
  return (
    <Stack sx={{ minWidth: 0 }}>
      <Typography sx={{ fontSize: 13, color: f.online ? tokens.live : tokens.text.secondary }} data-testid="friend-status">
        {f.status_name}
      </Typography>
      {where && <Typography sx={{ fontSize: 12, color: tokens.text.muted }} data-testid="friend-location">{where}</Typography>}
    </Stack>
  )
}

/** Matchups battle log for one opponent over all time and battle types (friends-list "Record opens the head-to-head battle log"). */
export function headToHeadPath(f: Pick<Friend, 'short_id' | 'fighter_id'>): string {
  const q = new URLSearchParams({ opponent: String(f.short_id), name: f.fighter_id, scope: 'all' })
  return `/matchups?${q.toString()}`
}

/** Friends whose fighter name contains `query`, ignoring case; order is kept. */
export function filterFriends(friends: Friend[], query: string): Friend[] {
  const q = query.trim().toLowerCase()
  return q ? friends.filter((f) => f.fighter_id.toLowerCase().includes(q)) : friends
}

function RecordCell({ f }: { f: Friend }) {
  const tokens = useTokens()
  const navigate = useNavigate()
  const rec: FriendRecord | null = f.record
  if (!rec || rec.total.matches === 0) {
    return <Typography sx={{ fontSize: 13, color: tokens.text.muted }} data-testid="friend-record">No matches</Typography>
  }
  const t = rec.total
  const breakdown = Object.entries(rec.by_type).map(([bt, r]) => (
    <Box key={bt}>
      {BATTLE_TYPES[Number(bt)] ?? `Type ${bt}`}: {r.wins}-{r.losses}{r.draws ? `-${r.draws}` : ''}
    </Box>
  ))
  return (
    <Tooltip title={<Box data-testid="friend-record-breakdown">{breakdown}</Box>} placement="left">
      <ButtonBase
        onClick={() => navigate(headToHeadPath(f))}
        aria-label={`Show matches vs ${f.fighter_id}`}
        data-testid="friend-record-link"
        sx={{
          justifyContent: 'flex-start', borderRadius: 0.5, px: 0.5, mx: -0.5,
          '&:hover .record-text, &.Mui-focusVisible .record-text': { textDecoration: 'underline' },
          '&.Mui-focusVisible': { outline: `2px solid ${tokens.accent}` },
        }}
      >
        <Typography component="span" className="record-text" sx={{ fontSize: 13, color: tokens.text.secondary }} data-testid="friend-record">
          <Num color={tokens.text.primary}>{t.wins}</Num>-<Num color={tokens.text.primary}>{t.losses}</Num>
          {t.draws > 0 && <>-<Num color={tokens.text.primary}>{t.draws}</Num></>}
          {t.win_rate !== null && <Box component="span" sx={{ color: tokens.text.muted }}> · {pct(t.win_rate, 0)}</Box>}
        </Typography>
      </ButtonBase>
    </Tooltip>
  )
}

function FriendRow({ f, now }: { f: Friend; now: number }) {
  const tokens = useTokens()
  const mr = points(f.master_rating, 'mr')
  const lp = points(f.league_point, 'lp')  // Buckler sends -1 LP / 0 MR as placeholders
  return (
    <Box
      data-testid="friend-row"
      sx={{
        display: 'grid',
        gridTemplateColumns: COLUMNS,
        alignItems: 'center',
        gap: 2,
        py: 1,
        px: 0.5,
        borderTop: `1px solid ${tokens.border}`,
      }}
    >
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1, minWidth: 0 }}>
        <Box
          aria-label={f.online ? 'online' : 'offline'}
          sx={{ width: 8, height: 8, flex: 'none', borderRadius: '50%', bgcolor: f.online ? tokens.live : tokens.text.muted }}
        />
        <Box sx={{ minWidth: 0 }}>
          <Typography noWrap sx={{ fontSize: 14 }} data-testid="friend-name">{f.fighter_id}</Typography>
          {f.platform && <Typography noWrap sx={{ fontSize: 11, color: tokens.text.muted }}>{f.platform}</Typography>}
        </Box>
      </Stack>
      <StatusCell f={f} />
      <Tooltip title={f.last_play_at ? shortDate(f.last_play_at) : ''} placement="top">
        <Typography sx={{ fontSize: 13, color: tokens.text.secondary }} data-testid="friend-last-played">
          {f.last_play_at ? `Last played ${ago(f.last_play_at, now)}` : 'Last played -'}
        </Typography>
      </Tooltip>
      <Box sx={{ minWidth: 0 }}>
        <Typography noWrap sx={{ fontSize: 13 }} data-testid="friend-main">{f.character_name ?? '-'}</Typography>
        <Typography noWrap sx={{ fontSize: 12, color: tokens.text.muted }}>
          {mr !== '-' ? <><Num>{mr}</Num> MR</> : lp !== '-' ? <><Num>{lp}</Num> LP</> : 'Unranked'}
        </Typography>
      </Box>
      <RecordCell f={f} />
    </Box>
  )
}

/** Why the list is missing or not fresh; null when all is well. */
function Notice({ data }: { data: FriendsResponse }) {
  const tokens = useTokens()
  const login = useMutation({ mutationFn: api.login })
  const hasList = data.friends.length > 0
  let text: string | null = null
  let canLogin = false
  switch (data.state) {
    case 'logged_out':
      text = 'Log in to Buckler to see your friends.'
      canLogin = true
      break
    case 'session_expired':
      text = 'Your Buckler session expired - log in to see your friends.'
      canLogin = true
      break
    case 'disabled':
      text = 'Buckler sync is turned off, so the friend list is not available.'
      break
    case 'offline':
      text = hasList ? "Couldn't reach Buckler - showing the last list." : "Couldn't reach Buckler."
      break
    case 'error':
      text = `Couldn't refresh the friend list${data.error ? ` (${data.error})` : ''}${hasList ? ' - showing the last list.' : '.'}`
      break
    default:
      return null
  }
  return (
    <Card sx={{ mb: 2 }} outline={tokens.warn} testId="friends-notice">
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
        <Typography sx={{ fontSize: 13, color: tokens.text.secondary }}>{text}</Typography>
        {canLogin && (
          <Button size="small" variant="contained" startIcon={<LoginIcon />} onClick={() => login.mutate()}>
            Log in
          </Button>
        )}
      </Stack>
    </Card>
  )
}

export default function Friends() {
  const tokens = useTokens()
  const now = useNow()
  const { data, isLoading, isFetching, error } = useFriends()
  const refresh = useRefreshFriends()
  const busy = isFetching || refresh.isPending
  const friends = useMemo(() => data?.friends ?? [], [data])
  const online = friends.filter((f) => f.online).length
  const [query, setQuery] = useState('')
  const shown = useMemo(() => filterFriends(friends, query), [friends, query])
  const searching = query.trim() !== ''

  const aside = (
    <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
      {friends.length > 0 && (
        <TextField
          size="small"
          placeholder="Search friends"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          slotProps={{
            htmlInput: { 'aria-label': 'Search friends' },
            input: {
              startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment>,
              endAdornment: query ? (
                <InputAdornment position="end">
                  <IconButton size="small" aria-label="Clear search" onClick={() => setQuery('')} edge="end">
                    <ClearIcon fontSize="small" />
                  </IconButton>
                </InputAdornment>
              ) : undefined,
            },
          }}
          sx={{ width: 220, '& .MuiInputBase-input': { fontSize: 13, py: 0.75 } }}
        />
      )}
      {data?.fetched_at && (
        <Typography sx={{ fontSize: 12, color: tokens.text.muted }} data-testid="friends-age">
          Checked {ago(data.fetched_at, now)}
        </Typography>
      )}
      <Tooltip title="Refresh from Buckler">
        <span>
          <IconButton aria-label="Refresh friends" disabled={busy} onClick={() => refresh.mutate()} size="small">
            {busy ? <CircularProgress size={18} /> : <RefreshIcon fontSize="small" />}
          </IconButton>
        </span>
      </Tooltip>
    </Stack>
  )

  return (
    <ScreenLayout
      title="Friends"
      subtitle={data && friends.length > 0
        ? searching ? `${shown.length} of ${friends.length} friends` : `${online} online · ${friends.length} friends`
        : undefined}
      aside={aside}
    >
      {isLoading && <Box sx={{ display: 'grid', placeItems: 'center', py: 6 }}><CircularProgress /></Box>}
      {error && <Empty>Couldn't load the friend list: {String((error as Error).message)}</Empty>}
      {data && <Notice data={data} />}
      {data && data.state === 'ok' && friends.length === 0 && <Empty>You have no friends on Buckler yet.</Empty>}
      {friends.length > 0 && (
        <Card testId="friends-list">
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: COLUMNS,
              gap: 2,
              px: 0.5,
              pb: 0.75,
              fontSize: 12,
              color: tokens.text.muted,
            }}
          >
            <span>Fighter</span><span>Status</span><span>Activity</span><span>Main</span><span>Your record</span>
          </Box>
          {shown.map((f) => <FriendRow key={f.short_id} f={f} now={now} />)}
          {shown.length === 0 && (
            <Typography sx={{ fontSize: 13, color: tokens.text.muted, py: 2, px: 0.5, borderTop: `1px solid ${tokens.border}` }} data-testid="friends-no-match">
              No friends match "{query.trim()}".
            </Typography>
          )}
        </Card>
      )}
    </ScreenLayout>
  )
}
