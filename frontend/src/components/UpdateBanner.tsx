import CloseIcon from '@mui/icons-material/Close'
import NewReleasesIcon from '@mui/icons-material/NewReleasesOutlined'
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Stack, Typography } from '@mui/material'
import { useState } from 'react'
import type { UpdateStatus } from '../api/types'
import { useUpdateSettings, useUpdateStatus } from '../hooks/data'
import { openExternal } from '../lib/native'
import { useTokens } from '../theme'
import { Markdown } from './Markdown'

/** Announce only a newer release the user hasn't skipped or dismissed this run. */
export function shouldAnnounce(status: UpdateStatus | undefined, dismissed: boolean): boolean {
  if (!status || dismissed || status.state !== 'available' || !status.latest) return false
  return status.latest !== status.skipped_version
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

export function UpdateBannerView({ status, onSkip, onDismiss, onDownload }: {
  status: UpdateStatus
  onSkip: () => void
  onDismiss: () => void
  onDownload: () => void
}) {
  const tokens = useTokens()
  const [notesOpen, setNotesOpen] = useState(false)
  return (
    <Box role="status" data-testid="update-banner"
      sx={{ bgcolor: tokens.bg.raised, borderBottom: `1px solid ${tokens.borderStrong}`, px: 2, py: 0.75 }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1.5 }}>
        <NewReleasesIcon sx={{ color: tokens.accent, fontSize: 20 }} aria-hidden />
        <Typography sx={{ fontSize: 13, flex: 1 }}>
          SF6 Tracker v{status.latest} is available
          <Box component="span" sx={{ color: tokens.text.muted }}> (you have v{status.current})</Box>
        </Typography>
        <Button size="small" onClick={() => setNotesOpen(true)}>What's new</Button>
        <Button size="small" variant="contained" onClick={onDownload} disabled={!status.url}>Download</Button>
        <Button size="small" onClick={onSkip} sx={{ color: tokens.text.secondary }}>Skip this version</Button>
        <IconButton size="small" aria-label="Dismiss until next launch" onClick={onDismiss}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </Stack>
      <ReleaseNotesDialog open={notesOpen} onClose={() => setNotesOpen(false)} version={status.latest} notes={status.notes} />
    </Box>
  )
}

/** Banner wired to /api/update and settings. Dismissal lasts for this run only. */
export function UpdateBanner() {
  const { data: status } = useUpdateStatus()
  const update = useUpdateSettings()
  const [dismissed, setDismissed] = useState(false)
  if (!status || !shouldAnnounce(status, dismissed)) return null
  return (
    <UpdateBannerView
      status={status}
      onDismiss={() => setDismissed(true)}
      onDownload={() => status.url && openExternal(status.url)}
      onSkip={() => {
        update.mutate({ update: { skipped_version: status.latest } })
        setDismissed(true)
      }}
    />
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
