// Shown instead of a screen while no matches are stored (legacy-data-migration
// "Import available on demand"): the import lives in Settings and never opens by itself.
import { Link, Typography } from '@mui/material'
import { SCREEN_LABELS, type ScreenId } from '../lib/nav'
import { useTokens } from '../theme'
import { Card } from './common'
import { ScreenLayout } from './ScreenLayout'

export function NoMatchesYet({ onOpenSettings }: { onOpenSettings: () => void }) {
  const tokens = useTokens()
  return (
    <Typography sx={{ fontSize: 14, color: tokens.text.secondary }} data-testid="empty-store">
      No matches yet. Play a ranked match, or import your LPP6 history from{' '}
      <Link component="button" type="button" onClick={onOpenSettings}
        sx={{ fontSize: 'inherit', verticalAlign: 'baseline', color: tokens.accent }}>
        Settings
      </Link>
      .
    </Typography>
  )
}

export function EmptyStoreScreen({ screen, onOpenSettings }: { screen: ScreenId; onOpenSettings: () => void }) {
  return (
    <ScreenLayout title={SCREEN_LABELS[screen]}>
      <Card sx={{ p: 3 }}>
        <NoMatchesYet onOpenSettings={onOpenSettings} />
      </Card>
    </ScreenLayout>
  )
}
