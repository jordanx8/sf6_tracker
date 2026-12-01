import { Box } from '@mui/material'
import appIcon from '../assets/app-icon.svg'

/** The app icon (win-rate ring) shown at the top of the left rail. */
export function AppMark({ size = 28 }: { size?: number }) {
  return <Box component="img" src={appIcon} alt="SF6 Tracker" width={size} height={size} sx={{ display: 'block', mb: 1 }} />
}
