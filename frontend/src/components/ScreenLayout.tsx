import ChevronLeftIcon from '@mui/icons-material/ChevronLeft'
import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import { Box, IconButton, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import { useSettings, useUpdateSettings } from '../hooks/data'
import { colors } from '../theme'

/** A screen with LPP6's collapsible left control panel. */
export function ScreenLayout({ title, panel, children }: { title: string; panel: ReactNode; children: ReactNode }) {
  const { data: settings } = useSettings()
  const update = useUpdateSettings()
  const open = settings?.nav.panel_open ?? true
  const toggle = () => update.mutate({ nav: { panel_open: !open } })
  return (
    <Box sx={{ display: 'flex', height: '100%', minHeight: 0 }}>
      {open ? (
        <Box sx={{ width: 230, flexShrink: 0, bgcolor: colors.panel, p: 2, position: 'relative', overflowY: 'auto' }}>
          <IconButton size="small" onClick={toggle} sx={{ position: 'absolute', top: 6, right: 6 }} aria-label="Collapse panel">
            <ChevronLeftIcon fontSize="small" />
          </IconButton>
          <Typography variant="h6" align="center" sx={{ fontSize: 17, fontWeight: 600, mb: 2, mt: 1 }}>{title}</Typography>
          {panel}
        </Box>
      ) : (
        <Box sx={{ width: 28, bgcolor: colors.panel, flexShrink: 0 }}>
          <IconButton size="small" onClick={toggle} aria-label="Expand panel" sx={{ mt: 0.5 }}>
            <ChevronRightIcon fontSize="small" />
          </IconButton>
        </Box>
      )}
      <Box sx={{ flex: 1, minWidth: 0, overflow: 'auto', p: 1.5 }}>{children}</Box>
    </Box>
  )
}
