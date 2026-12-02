import CloseIcon from '@mui/icons-material/Close'
import NewReleasesIcon from '@mui/icons-material/NewReleasesOutlined'
import WarningIcon from '@mui/icons-material/WarningAmberOutlined'
import {
  Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, LinearProgress, Stack, Typography,
} from '@mui/material'
import { useState } from 'react'
import type { InstallState, UpdateResult, UpdateStatus } from '../api/types'
import { useInstallUpdate, useUpdateSettings, useUpdateStatus } from '../hooks/data'
import { openExternal } from '../lib/native'
import { useTokens } from '../theme'
import { Markdown } from './Markdown'

const IDLE: InstallState = { state: 'idle', version: null, progress: null, error: null, error_kind: null }

/** True while an install is downloading, verifying or about to restart. */
export function installBusy(install: InstallState | undefined): boolean {
  return !!install && ['downloading', 'verifying', 'ready'].includes(install.state)
}

/** Announce only a newer release the user hasn't skipped or dismissed this run (or one being installed). */
export function shouldAnnounce(status: UpdateStatus | undefined, dismissed: boolean): boolean {
  if (!status || status.state !== 'available' || !status.latest) return false
  if (installBusy(status.install)) return true
  if (dismissed) return false
  return status.latest !== status.skipped_version
}

const mb = (bytes: number) => (bytes / 1_000_000).toFixed(1)

/** "Downloading v0.5.0... 12.3 of 25.0 MB" and friends. */
export function installLabel(install: InstallState): string {
  const v = install.version ? `v${install.version}` : 'the update'
  switch (install.state) {
    case 'downloading': {
      const p = install.progress
      if (!p || !p.done) return `Downloading ${v}...`
      return p.total ? `Downloading ${v}... ${mb(p.done)} of ${mb(p.total)} MB` : `Downloading ${v}... ${mb(p.done)} MB`
    }
    case 'verifying':
      return `Checking ${v}...`
    case 'ready':
      return `Restarting to finish updating to ${v}...`
    case 'failed':
      return `The update to ${v} failed: ${install.error ?? 'unknown error'}`
    default:
      return ''
  }
}

export function ReleaseNotesDialog({ open, onClose, version, notes }: {
  open: boolean
  onClose: () => void
  version: string | null
  notes: string | null
}) {
  const tokens = useTokens()
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>What's new in v{version}</DialogTitle>
      <DialogContent>
        {/* Markdown rendered as React elements: HTML in the notes is shown as text, never rendered. */}
        {notes?.trim() ? (
          <Markdown source={notes} testId="release-notes" />
        ) : (
          <Typography data-testid="release-notes" sx={{ fontSize: 13, color: tokens.text.secondary }}>
            No release notes were published for this version.
          </Typography>
        )}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Close</Button></DialogActions>
    </Dialog>
  )
}

function InstallProgress({ install, onCancel }: { install: InstallState; onCancel: () => void }) {
  const tokens = useTokens()
  const p = install.progress
  const determinate = install.state === 'downloading' && !!p?.total
  return (
    <Stack direction="row" sx={{ alignItems: 'center', gap: 1.5, flex: 1 }}>
      <Typography sx={{ fontSize: 13, whiteSpace: 'nowrap' }} data-testid="install-label">{installLabel(install)}</Typography>
      <LinearProgress
        aria-label="Update progress"
        variant={determinate ? 'determinate' : 'indeterminate'}
        value={determinate && p?.total ? Math.min(100, (p.done / p.total) * 100) : undefined}
        sx={{ flex: 1, minWidth: 120, height: 6, borderRadius: 3, bgcolor: tokens.bg.card }}
      />
      {install.state === 'downloading' && <Button size="small" onClick={onCancel}>Cancel</Button>}
    </Stack>
  )
}

export function UpdateBannerView({ status, onSkip, onDismiss, onDownload, onInstall = () => {}, onCancel = () => {} }: {
  status: UpdateStatus
  onSkip: () => void
  onDismiss: () => void
  /** Open the release page in the browser. */
  onDownload: () => void
  /** Start (or retry) the in-app install. */
  onInstall?: () => void
  onCancel?: () => void
}) {
  const tokens = useTokens()
  const [notesOpen, setNotesOpen] = useState(false)
  const install = status.install ?? IDLE
  const busy = installBusy(install)
  const failed = install.state === 'failed'
  const canInstall = !!status.can_self_update
  return (
    <Box role="status" data-testid="update-banner"
      sx={{ bgcolor: tokens.bg.raised, borderBottom: `1px solid ${tokens.borderStrong}`, px: 2, py: 0.75 }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1.5 }}>
        {failed
          ? <WarningIcon sx={{ color: tokens.warn, fontSize: 20 }} aria-hidden />
          : <NewReleasesIcon sx={{ color: tokens.accent, fontSize: 20 }} aria-hidden />}
        {busy ? (
          <InstallProgress install={install} onCancel={onCancel} />
        ) : (
          <Typography sx={{ fontSize: 13, flex: 1 }}>
            {failed ? installLabel(install) : <>
              SF6 Tracker v{status.latest} is available
              <Box component="span" sx={{ color: tokens.text.muted }}> (you have v{status.current})</Box>
            </>}
            {!failed && !canInstall && status.self_update_reason && (
              <Box component="span" data-testid="self-update-reason" sx={{ display: 'block', fontSize: 12, color: tokens.text.muted }}>
                {status.self_update_reason}
              </Box>
            )}
          </Typography>
        )}
        {!busy && (
          <>
            {!failed && <Button size="small" onClick={() => setNotesOpen(true)}>What's new</Button>}
            {failed ? (
              <>
                <Button size="small" variant="contained" onClick={onInstall}>Try again</Button>
                <Button size="small" onClick={onDownload} disabled={!status.url}>Open release page</Button>
              </>
            ) : canInstall ? (
              <Button size="small" variant="contained" onClick={onInstall}>Update now</Button>
            ) : (
              <Button size="small" variant="contained" onClick={onDownload} disabled={!status.url}>Download</Button>
            )}
            {!failed && <Button size="small" onClick={onSkip} sx={{ color: tokens.text.secondary }}>Skip this version</Button>}
            <IconButton size="small" aria-label="Dismiss until next launch" onClick={onDismiss}>
              <CloseIcon fontSize="small" />
            </IconButton>
          </>
        )}
      </Stack>
      <ReleaseNotesDialog open={notesOpen} onClose={() => setNotesOpen(false)} version={status.latest} notes={status.notes} />
    </Box>
  )
}

/** One-time notice after an update that didn't start and was rolled back (design D5). */
export function UpdateFailedNotice({ result, current, onOpen, onDismiss }: {
  result: UpdateResult
  current: string
  onOpen: () => void
  onDismiss: () => void
}) {
  const tokens = useTokens()
  return (
    <Box role="alert" data-testid="update-failed-notice"
      sx={{ bgcolor: tokens.bg.raised, borderBottom: `1px solid ${tokens.borderStrong}`, px: 2, py: 0.75 }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1.5 }}>
        <WarningIcon sx={{ color: tokens.warn, fontSize: 20 }} aria-hidden />
        <Typography sx={{ fontSize: 13, flex: 1 }}>
          The update to v{result.to} didn't start, so v{current} was restored.
        </Typography>
        {result.url && <Button size="small" onClick={onOpen}>Open release page</Button>}
        <IconButton size="small" aria-label="Dismiss" onClick={onDismiss}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </Stack>
    </Box>
  )
}

/** Banner wired to /api/update and settings. Dismissal lasts for this run only. */
export function UpdateBanner() {
  const { data: status } = useUpdateStatus()
  const update = useUpdateSettings()
  const { install, cancel } = useInstallUpdate()
  const [dismissed, setDismissed] = useState(false)
  const [failedDismissed, setFailedDismissed] = useState(false)
  if (!status) return null
  const failed = status.failed_update
  return (
    <>
      {failed && !failedDismissed && (
        <UpdateFailedNotice
          result={failed}
          current={status.current}
          onOpen={() => failed.url && openExternal(failed.url)}
          onDismiss={() => setFailedDismissed(true)}
        />
      )}
      {shouldAnnounce(status, dismissed) && (
        <UpdateBannerView
          status={status}
          onDismiss={() => setDismissed(true)}
          onDownload={() => status.url && openExternal(status.url)}
          onInstall={() => install.mutate()}
          onCancel={() => cancel.mutate()}
          onSkip={() => {
            update.mutate({ update: { skipped_version: status.latest } })
            setDismissed(true)
          }}
        />
      )}
    </>
  )
}

export function updateSummary(status: UpdateStatus | undefined): string {
  if (!status) return 'Checking...'
  switch (status.state) {
    case 'available':
      return status.latest === status.skipped_version
        ? `v${status.latest} is available (skipped)`
        : `v${status.latest} is available`
    case 'up_to_date':
      return "You're up to date"
    case 'failed':
      return `Couldn't check for updates${status.error ? `: ${status.error}` : ''}`
    case 'disabled':
      return 'Not checked (turned off)'
    case 'checking':
      return 'Checking...'
    default:
      return 'Not checked yet'
  }
}

/** Settings line for the last in-app update, e.g. "Last update: v0.4.0 to v0.5.0 (done)". */
export function lastUpdateSummary(result: UpdateResult | null | undefined): string | null {
  if (!result) return null
  return result.ok
    ? `Last update: v${result.from} to v${result.to}`
    : `Last update: v${result.from} to v${result.to} didn't start${result.detail ? ` (${result.detail})` : ''}`
}
