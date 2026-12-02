import { Box, Stack, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import { useTokens } from '../theme'

/** A screen: title, filter chips row, optional right-hand slot, then content. */
export function ScreenLayout({ title, subtitle, chips, aside, children }: {
  title: string
  subtitle?: ReactNode
  chips?: ReactNode
  aside?: ReactNode
  children: ReactNode
}) {
  const tokens = useTokens()
  return (
    <Box sx={{ height: '100%', overflow: 'auto', bgcolor: tokens.bg.page }}>
      <Box sx={{ maxWidth: 1560, mx: 'auto', px: 3, py: 2.5 }}>
        <Stack direction="row" sx={{ alignItems: 'flex-start', justifyContent: 'space-between', gap: 2, mb: 2 }}>
          <Box sx={{ minWidth: 0 }}>
            <Stack direction="row" sx={{ alignItems: 'baseline', gap: 1.5, mb: chips ? 1.25 : 0 }}>
              <Typography component="h1" sx={{ fontSize: 20, fontWeight: 500 }}>{title}</Typography>
              {subtitle && <Typography sx={{ fontSize: 13, color: tokens.text.muted }}>{subtitle}</Typography>}
            </Stack>
            {chips}
          </Box>
          {aside}
        </Stack>
        {children}
      </Box>
    </Box>
  )
}
