import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography } from '@mui/material'
import { useEffect, useState } from 'react'
import { useMeta, useSettings, useUpdateSettings } from '../hooks/data'

export function SettingsDialog({ open, onClose, onImport }: { open: boolean; onClose: () => void; onImport: () => void }) {
  const { data: settings } = useSettings()
  const { data: meta } = useMeta()
  const update = useUpdateSettings()
  const [interval, setInterval] = useState(45)
  useEffect(() => {
    if (settings) setInterval(settings.sync.interval_sec)
  }, [settings, open])

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Settings</DialogTitle>
      <DialogContent>
        <Stack spacing={3} sx={{ mt: 1 }}>
          <TextField
            label="Sync interval (seconds)"
            type="number"
            size="small"
            value={interval}
            onChange={(e) => setInterval(Number(e.target.value))}
            helperText="How often Buckler is checked for new matches (minimum 30)."
            slotProps={{ htmlInput: { min: 30 } }}
          />
          <Stack spacing={1}>
            <Typography variant="subtitle2">LPP6 data</Typography>
            <Typography variant="body2" color="text.secondary">
              {meta ? `${meta.battle_count.toLocaleString()} matches stored.` : ''} Re-run the import to add matches LPP6
              recorded since the last import.
            </Typography>
            <Button variant="outlined" onClick={() => { onClose(); onImport() }}>Import from LPP6...</Button>
          </Stack>
          <Typography variant="caption" color="text.secondary">SF6 Tracker {meta?.version}</Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={() => { update.mutate({ sync: { interval_sec: Math.max(30, interval || 30) } }); onClose() }}>
          Save
        </Button>
      </DialogActions>
    </Dialog>
  )
}
