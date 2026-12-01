import { Box, Chip, Paper, Stack, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import type { RecordStats } from '../api/types'
import { colors } from '../theme'
import { resultLabel } from '../lib/format'

export function Card({ title, chips, children, action, sx }: {
  title?: ReactNode
  chips?: (string | null | undefined)[]
  children: ReactNode
  action?: ReactNode
  sx?: object
}) {
  return (
    <Paper variant="outlined" sx={{ p: 1.5, bgcolor: colors.card, display: 'flex', flexDirection: 'column', minWidth: 0, ...sx }}>
      {(title || action) && (
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
          <Box>
            {title && <Typography variant="subtitle2" sx={{ fontSize: 14 }}>{title}</Typography>}
            {chips && chips.filter(Boolean).length > 0 && (
              <Stack direction="row" spacing={0.5} sx={{ mt: 0.5 }}>
                {chips.filter(Boolean).map((c) => <Tag key={c}>{c}</Tag>)}
              </Stack>
            )}
          </Box>
          {action}
        </Stack>
      )}
      {children}
    </Paper>
  )
}

export function Tag({ children }: { children: ReactNode }) {
  return (
    <Box component="span" sx={{ border: '1px solid #444', px: 0.75, fontSize: 11, color: '#ccc', borderRadius: 0.5, whiteSpace: 'nowrap' }}>
      {children}
    </Box>
  )
}

export function ResultBadge({ result }: { result: number }) {
  const label = resultLabel(result)
  const color = label === 'WIN' ? colors.win : label === 'LOSE' ? colors.lose : colors.draw
  return (
    <Chip
      label={label}
      size="small"
      variant="outlined"
      sx={{ height: 18, fontSize: 10, color, borderColor: color, minWidth: 44, '& .MuiChip-label': { px: 0.75 } }}
    />
  )
}

/** Circular win-rate gauge like LPP6's. */
export function RateGauge({ rate, size = 88, label }: { rate: number | null; size?: number; label?: string }) {
  const r = size / 2 - 6
  const c = 2 * Math.PI * r
  const frac = rate === null ? 0 : Math.max(0, Math.min(100, rate)) / 100
  return (
    <Box sx={{ position: 'relative', width: size, height: size }} role="img" aria-label={`win rate ${rate ?? 0}%`}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#333" strokeWidth={6} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="url(#gauge)"
          strokeWidth={6}
          fill="none"
          strokeDasharray={`${c * frac} ${c}`}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
        <defs>
          <linearGradient id="gauge" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#3fa7ff" />
            <stop offset="100%" stopColor="#6b5bff" />
          </linearGradient>
        </defs>
      </svg>
      <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
        <Typography sx={{ fontSize: size / 6 }}>{label ?? (rate === null ? '0%' : `${+rate.toFixed(1)}%`)}</Typography>
      </Box>
    </Box>
  )
}

export function RecordLine({ rec }: { rec: RecordStats }) {
  return (
    <Typography variant="caption" sx={{ color: '#ccc' }}>
      <b>{rec.wins}</b> <small>W</small> &nbsp;<b>{rec.losses}</b> <small>L</small>
      {rec.draws > 0 && <> &nbsp;<b>{rec.draws}</b> <small>D</small></>}
      &nbsp; <b>{rec.matches}</b> <small style={{ color: colors.muted }}>Matches</small>
    </Typography>
  )
}

export function GaugeCard({ title, chips, rec }: { title: ReactNode; chips?: (string | null | undefined)[]; rec: RecordStats | null }) {
  const r = rec ?? { matches: 0, wins: 0, losses: 0, draws: 0, win_rate: null }
  return (
    <Card title={title} chips={chips}>
      <Stack spacing={1} sx={{ alignItems: 'center', py: 1 }}>
        <RateGauge rate={r.win_rate} />
        <RecordLine rec={r} />
      </Stack>
    </Card>
  )
}

export function OpponentName({ name, hidden, onClick }: { name: string | null | undefined; hidden: boolean; onClick?: () => void }) {
  const text = hidden ? '••••••' : name ?? '-'
  return (
    <Box
      component="span"
      data-testid="opponent-name"
      onClick={hidden ? undefined : onClick}
      sx={{ color: colors.accent, cursor: onClick && !hidden ? 'pointer' : 'default', '&:hover': onClick && !hidden ? { textDecoration: 'underline' } : {} }}
    >
      {text}
    </Box>
  )
}

export function Delta({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined) return null
  const color = value > 0 ? colors.positive : value < 0 ? colors.negative : colors.positive
  return <Box component="span" sx={{ color, ml: 1 }}>{(value > 0 ? '+' : '') + value.toLocaleString('en-US')}</Box>
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <Box sx={{ py: 6, textAlign: 'center', color: colors.muted }}>
      <Typography variant="body2">{children}</Typography>
    </Box>
  )
}
