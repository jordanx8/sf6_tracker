import BarChartIcon from '@mui/icons-material/BarChart'
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents'
import LoginIcon from '@mui/icons-material/Login'
import MonitorIcon from '@mui/icons-material/DesktopWindowsOutlined'
import SettingsIcon from '@mui/icons-material/Settings'
import ShowChartIcon from '@mui/icons-material/ShowChart'
import SyncIcon from '@mui/icons-material/Sync'
import { Box, Button, CircularProgress, IconButton, Stack, Tooltip, Typography } from '@mui/material'
import { useMutation } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { api } from './api/client'
import type { SyncStatus } from './api/types'
import { ImportDialog } from './components/ImportDialog'
import { SettingsDialog } from './components/SettingsDialog'
import { useLiveEvents, useMeta, useSettings, useSyncStatus, useUpdateSettings } from './hooks/data'
import { timeOnly } from './lib/format'
import Analytics from './screens/Analytics'
import Monitor from './screens/Monitor'
import Points from './screens/Points'
import Seasons from './screens/Seasons'
import { colors } from './theme'

const SCREENS = [
  { path: '/monitor', label: 'Monitor', icon: <MonitorIcon /> },
  { path: '/analytics', label: 'Analytics', icon: <BarChartIcon /> },
  { path: '/points', label: 'Points', icon: <ShowChartIcon /> },
  { path: '/seasons', label: 'Season History', icon: <EmojiEventsIcon /> },
]

function RailLink({ to, label, icon }: { to: string; label: string; icon: ReactNode }) {
  return (
    <Tooltip title={label} placement="right">
      <IconButton
        component={NavLink}
        to={to}
        aria-label={label}
        sx={{ color: '#bbb', borderRadius: 1, '&.active': { color: '#fff', bgcolor: '#333' } }}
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
      return s.last_success_at ? `Finish fetch` : 'Ready'
  }
}

function StatusBar({ status }: { status: SyncStatus | undefined }) {
  const at = status?.last_success_at
  const error = status?.state === 'error' || status?.state === 'session_expired' || status?.state === 'offline'
  return (
    <Box sx={{ height: 22, px: 1, display: 'flex', alignItems: 'center', bgcolor: '#101010', borderTop: '1px solid #2a2a2a' }}>
      <Typography variant="caption" sx={{ color: error ? colors.lose : '#aaa' }} data-testid="status-bar">
        {at ? `[${timeOnly(at)}] ` : ''}{statusText(status)}
      </Typography>
    </Box>
  )
}

function LoginButton({ status }: { status: SyncStatus | undefined }) {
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
      <IconButton aria-label="Log in to Buckler" onClick={() => login.mutate()} sx={{ color: colors.accent }}>
        <LoginIcon />
      </IconButton>
    </Tooltip>
  )
}

export default function App() {
  useLiveEvents()
  const { data: meta } = useMeta()
  const { data: settings } = useSettings()
  const { data: sync } = useSyncStatus()
  const update = useUpdateSettings()
  const location = useLocation()
  const refresh = useMutation({ mutationFn: api.refresh })
  const [importOpen, setImportOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [firstRunShown, setFirstRunShown] = useState(false)
  const [importFirstRun, setImportFirstRun] = useState(false)

  // First run: offer the LPP6 import when the store is empty.
  useEffect(() => {
    if (meta && meta.battle_count === 0 && !firstRunShown) {
      setFirstRunShown(true)
      setImportFirstRun(true)
      setImportOpen(true)
    }
  }, [meta, firstRunShown])

  // Remember the last screen.
  useEffect(() => {
    const screen = location.pathname.replace('/', '')
    if (settings && screen && settings.nav.last_screen !== screen) update.mutate({ nav: { last_screen: screen } })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname])

  const start = settings?.nav.last_screen && SCREENS.some((s) => s.path === `/${settings.nav.last_screen}`)
    ? `/${settings.nav.last_screen}` : '/monitor'

  return (
    <Box sx={{ height: '100vh', display: 'flex', flexDirection: 'column', bgcolor: colors.bg }}>
      <Box sx={{ flex: 1, display: 'flex', minHeight: 0 }}>
        <Stack sx={{ width: 52, bgcolor: colors.rail, alignItems: 'center', py: 1 }} spacing={0.5}>
          {SCREENS.map((s) => <RailLink key={s.path} to={s.path} label={s.label} icon={s.icon} />)}
          <Box sx={{ flex: 1 }} />
          <LoginButton status={sync} />
          {sync?.logged_in && (
            <Tooltip title="Refresh now" placement="right">
              <IconButton aria-label="Refresh now" onClick={() => refresh.mutate()} sx={{ color: '#bbb' }}>
                {sync.state === 'syncing' ? <CircularProgress size={20} /> : <SyncIcon />}
              </IconButton>
            </Tooltip>
          )}
          <Tooltip title="Settings" placement="right">
            <IconButton aria-label="Settings" onClick={() => setSettingsOpen(true)} sx={{ color: '#bbb' }}>
              <SettingsIcon />
            </IconButton>
          </Tooltip>
        </Stack>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          {settings ? (
            <Routes>
              <Route path="/monitor" element={<Monitor />} />
              <Route path="/analytics" element={<Analytics />} />
              <Route path="/points" element={<Points />} />
              <Route path="/seasons" element={<Seasons />} />
              <Route path="*" element={<Navigate to={start} replace />} />
            </Routes>
          ) : (
            <Box sx={{ display: 'grid', placeItems: 'center', height: '100%' }}><CircularProgress /></Box>
          )}
        </Box>
      </Box>
      {sync && !sync.logged_in && sync.state !== 'disabled' && sync.state !== 'login_in_progress' && (
        <Box sx={{ position: 'fixed', right: 16, bottom: 32 }}>
          <Button variant="contained" startIcon={<LoginIcon />} onClick={() => api.login()}>
            {sync.state === 'session_expired' ? 'Session expired - log in' : 'Log in to Buckler'}
          </Button>
        </Box>
      )}
      <StatusBar status={sync} />
      <ImportDialog open={importOpen} onClose={() => setImportOpen(false)} firstRun={importFirstRun} />
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} onImport={() => { setImportFirstRun(false); setImportOpen(true) }} />
    </Box>
  )
}
