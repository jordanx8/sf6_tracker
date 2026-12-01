import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { api } from '../api/client'
import type { ImportSummary } from '../api/types'
import { dateTime } from '../lib/format'
import { pickFolder, hasNativeBridge } from '../lib/native'

export function ImportDialog({ open, onClose, firstRun }: { open: boolean; onClose: () => void; firstRun: boolean }) {
  const qc = useQueryClient()
  const status = useQuery({ queryKey: ['importStatus'], queryFn: api.importStatus, enabled: open })
  const [path, setPath] = useState('')
  const [summary, setSummary] = useState<ImportSummary | null>(null)

  useEffect(() => {
    if (open && !path && status.data?.default_path) setPath(status.data.default_path)
  }, [open, path, status.data])

  const run = useMutation({
    mutationFn: () => api.runImport(path.trim()),
    onSuccess: (s) => {
      setSummary(s)
      qc.invalidateQueries()
    },
  })

  const close = () => {
    setSummary(null)
    run.reset()
    onClose()
  }

  return (
    <Dialog open={open} onClose={run.isPending ? undefined : close} maxWidth="sm" fullWidth>
      <DialogTitle>{firstRun ? 'Import your LPP6 history' : 'Import from LPP6'}</DialogTitle>
      <DialogContent>
        {!summary && (
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Typography variant="body2" color="text.secondary">
              Your LPP6 folder is backed up first and is never modified. Running the import again only adds matches
              that are not already stored.
            </Typography>
            <Stack direction="row" spacing={1}>
              <TextField fullWidth size="small" label="LPP6 folder" value={path} onChange={(e) => setPath(e.target.value)}
                placeholder="C:\Users\you\Desktop\lpp6" disabled={run.isPending} />
              {hasNativeBridge() && (
                <Button variant="outlined" disabled={run.isPending}
                  onClick={async () => { const p = await pickFolder(); if (p) setPath(p) }}>
                  Browse
                </Button>
              )}
            </Stack>
            {run.isPending && (
              <Box>
                <Typography variant="caption">Backing up, importing and verifying...</Typography>
                <LinearProgress />
              </Box>
            )}
            {run.isError && <Alert severity="error">{(run.error as Error).message}</Alert>}
          </Stack>
        )}
        {summary && (
          <Stack spacing={1} sx={{ mt: 1 }}>
            <Alert severity="success">Import verified: every match was checked field by field.</Alert>
            <Typography variant="body2">Battles imported: <b>{summary.battles_added.toLocaleString()}</b>
              {summary.battles_skipped > 0 && <> ({summary.battles_skipped.toLocaleString()} already present)</>}</Typography>
            <Typography variant="body2">Wins / Losses / Draws: <b>{summary.wins}</b> / <b>{summary.losses}</b> / <b>{summary.draws}</b></Typography>
            <Typography variant="body2">Matches from <b>{dateTime(summary.first_match_at)}</b> to <b>{dateTime(summary.last_match_at)}</b></Typography>
            <Typography variant="body2">Season snapshots: <b>{summary.snapshots_added}</b> of {summary.snapshots_in_source}</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ wordBreak: 'break-all' }}>Backup: {summary.backup_path}</Typography>
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        {!summary && <Button onClick={close} disabled={run.isPending}>{firstRun ? 'Skip' : 'Cancel'}</Button>}
        {!summary && (
          <Button variant="contained" onClick={() => run.mutate()} disabled={!path.trim() || run.isPending}>Import</Button>
        )}
        {summary && <Button variant="contained" onClick={close}>Done</Button>}
      </DialogActions>
    </Dialog>
  )
}
