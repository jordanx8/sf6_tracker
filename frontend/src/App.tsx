import BoltIcon from '@mui/icons-material/Bolt'
import CalendarMonthIcon from '@mui/icons-material/CalendarMonthOutlined'
import GridViewIcon from '@mui/icons-material/GridViewOutlined'
import LoginIcon from '@mui/icons-material/Login'
import PeopleIcon from '@mui/icons-material/PeopleOutlined'
import SettingsIcon from '@mui/icons-material/SettingsOutlined'
import SyncIcon from '@mui/icons-material/Sync'
import TrendingUpIcon from '@mui/icons-material/TrendingUp'
import { Box, Button, CircularProgress, IconButton, Stack, Tooltip, Typography } from '@mui/material'
import { useMutation } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { api } from './api/client'
import type { SyncStatus } from './api/types'
import { AppMark } from './components/AppMark'
import { EmptyStoreScreen } from './components/EmptyStore'
import { ImportDialog } from './components/ImportDialog'
import { SettingsDialog } from './components/SettingsDialog'
import { UpdateBanner } from './components/UpdateBanner'
import { useLiveEvents, useMeta, useSettings, useSyncStatus, useUpdateSettings } from './hooks/data'
import { configureTimeFormat } from './lib/datetime'
import { timeOnly } from './lib/format'
import { LEGACY_SCREENS, resolveScreen, SCREEN_LABELS, type ScreenId } from './lib/nav'
import Calendar from './screens/Calendar'
import Friends from './screens/Friends'
import Journey from './screens/Journey'
import Matchups from './screens/Matchups'
import Session from './screens/Session'
import { useTokens } from './theme'

const RAIL: { id: ScreenId; icon: ReactNode }[] = [
  { id: 'session', icon: <BoltIcon /> },
  { id: 'matchups', icon: <GridViewIcon /> },
  { id: 'journey', icon: <TrendingUpIcon /> },
  { id: 'calendar', icon: <CalendarMonthIcon /> },
  { id: 'friends', icon: <PeopleIcon /> },
]

function RailLink({ id, icon }: { id: ScreenId; icon: ReactNode }) {
  const tokens = useTokens()
  return (
    <Tooltip title={SCREEN_LABELS[id]} placement="right">
      <IconButton
        component={NavLink}
        to={`/${id}`}
        aria-label={SCREEN_LABELS[id]}
        sx={{ color: tokens.text.muted, borderRadius: 2, '&.active': { color: tokens.accent, bgcolor: tokens.bg.raised } }}
      >
        {icon}
      </IconButton>
    </Tooltip>
  )
}

function statusText(s: SyncStatus | undefined): string {
  if (!s) return ''
  switch (s.state) {
    case 'disabled':
      return 'Sync disabled'
    case 'logged_out':
      return s.message ?? 'Not logged in to Buckler - showing local data'
    case 'session_expired':
      return 'Session expired - log in to Buckler'
    case 'login_in_progress':
      return (s.message ?? 'Logging in') + (s.progress ? ` ${Math.round(s.progress)}%` : '')
    case 'syncing':
      return 'Fetching data'
    case 'offline':
      return `Offline - showing local data (${s.last_error ?? 'network error'})`
    case 'error':
      return `Fail fetch: ${s.last_error ?? 'unknown error'}`
    default:
      return s.last_success_at ? 'Finish fetch' : 'Ready'
  }
}

function StatusBar({ status }: { status: SyncStatus | undefined }) {
  const tokens = useTokens()
  const at = status?.last_success_at
  const bad = status?.state === 'error' || status?.state === 'session_expired' || status?.state === 'offline'
  const live = status?.logged_in && !bad
  return (
    <Stack direction="row" sx={{ height: 24, px: 1.5, alignItems: 'center', gap: 1, bgcolor: tokens.bg.rail, borderTop: `1px solid ${tokens.border}` }}>
      <Box sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: bad ? tokens.warn : live ? tokens.live : tokens.text.muted }} aria-hidden />
      <Typography variant="caption" sx={{ color: bad ? tokens.warn : tokens.text.secondary }} data-testid="status-bar">
        {at ? `[${timeOnly(at)}] ` : ''}{statusText(status)}
      </Typography>
    </Stack>
  )
}

function LoginButton({ status }: { status: SyncStatus | undefined }) {
  const tokens = useTokens()
  const login = useMutation({ mutationFn: api.login })
  if (!status || status.state === 'disabled') return null
  if (status.state === 'login_in_progress') {
    return (
      <Tooltip title={status.message ?? 'Logging in'} placement="right">
        <Box sx={{ p: 1 }}><CircularProgress size={20} /></Box>
      </Tooltip>
    )
  }
  if (status.logged_in) return null
  return (
    <Tooltip title={status.state === 'session_expired' ? 'Session expired - log in to Buckler' : 'Log in to Buckler'} placement="right">
      <IconButton aria-label="Log in to Buckler" onClick={() => login.mutate()} sx={{ color: tokens.warn }}>
        <LoginIcon />
      </IconButton>
    </Tooltip>
  )
}

export default function App() {
  const tokens = useTokens()
  useLiveEvents()
  const { data: meta } = useMeta()
  const { data: settings } = useSettings()
  const { data: sync } = useSyncStatus()
  const update = useUpdateSettings()
  const location = useLocation()
  const refresh = useMutation({ mutationFn: api.refresh })
  const [importOpen, setImportOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)

  useEffect(() => {
    const screen = location.pathname.replace('/', '')
    if (settings && screen in SCREEN_LABELS && settings.nav.last_screen !== screen) {
      update.mutate({ nav: { last_screen: screen } })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname])

  const start = `/${resolveScreen(settings?.nav.last_screen)}`
  // Format every time and date the way Windows is set up; remount screens if that changes.
  const timeKey = configureTimeFormat(meta?.time_format)
  // No matches stored: each screen says so and points to the import in Settings (it never opens by itself).
  const empty = meta?.battle_count === 0
  const screen = (id: ScreenId, element: ReactNode) =>
    empty ? <EmptyStoreScreen screen={id} onOpenSettings={() => setSettingsOpen(true)} /> : element

  return (
    <Box sx={{ height: '100vh', display: 'flex', flexDirection: 'column', bgcolor: tokens.bg.page }}>
      <UpdateBanner />
      <Box sx={{ flex: 1, display: 'flex', minHeight: 0 }}>
        <Stack sx={{ width: 56, bgcolor: tokens.bg.rail, alignItems: 'center', py: 1.5, borderRight: `1px solid ${tokens.border}` }} spacing={1}>
          <AppMark />
          {RAIL.map((s) => <RailLink key={s.id} id={s.id} icon={s.icon} />)}
          <Box sx={{ flex: 1 }} />
          <LoginButton status={sync} />
          {sync?.logged_in && (
            <Tooltip title="Refresh now" placement="right">
              <IconButton aria-label="Refresh now" onClick={() => refresh.mutate()} sx={{ color: tokens.text.muted }}>
                {sync.state === 'syncing' ? <CircularProgress size={20} /> : <SyncIcon />}
              </IconButton>
            </Tooltip>
          )}
          <Tooltip title="Settings" placement="right">
            <IconButton aria-label="Settings" onClick={() => setSettingsOpen(true)} sx={{ color: tokens.text.muted }}>
              <SettingsIcon />
            </IconButton>
          </Tooltip>
        </Stack>
        <Box key={timeKey} sx={{ flex: 1, minWidth: 0 }}>
          {settings ? (
            <Routes>
              <Route path="/session" element={screen('session', <Session />)} />
              <Route path="/matchups" element={screen('matchups', <Matchups />)} />
              <Route path="/journey" element={screen('journey', <Journey />)} />
              <Route path="/calendar" element={screen('calendar', <Calendar />)} />
              {/* Friends come from Buckler, not the match store, so an empty store doesn't hide them. */}
              <Route path="/friends" element={<Friends />} />
              {Object.entries(LEGACY_SCREENS).map(([old, id]) => (
                <Route key={old} path={`/${old}`} element={<Navigate to={`/${id}${location.search}`} replace />} />
              ))}
              <Route path="*" element={<Navigate to={start} replace />} />
            </Routes>
          ) : (
            <Box sx={{ display: 'grid', placeItems: 'center', height: '100%' }}><CircularProgress /></Box>
          )}
        </Box>
      </Box>
      {sync && !sync.logged_in && sync.state !== 'disabled' && sync.state !== 'login_in_progress' && (
        <Box sx={{ position: 'fixed', right: 20, bottom: 36 }}>
          <Button variant="contained" startIcon={<LoginIcon />} onClick={() => api.login()}>
            {sync.state === 'session_expired' ? 'Session expired - log in' : 'Log in to Buckler'}
          </Button>
        </Box>
      )}
      <StatusBar status={sync} />
      <ImportDialog open={importOpen} onClose={() => setImportOpen(false)} />
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} onImport={() => setImportOpen(true)} />
    </Box>
  )
}
