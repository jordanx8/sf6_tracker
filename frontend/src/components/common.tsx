import { Box, Stack, Tooltip, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import type { RecordStats } from '../api/types'
import { resultLabel } from '../lib/format'
import { resultColor, useTokens } from '../theme'

/** Fixed-width digits for live numbers (design D2). */
export function Num({ children, size, color, weight = 500 }: {
  children: ReactNode
  size?: number
  color?: string
  weight?: number
}) {
  const tokens = useTokens()
  return (
    <Box
      component="span"
      data-num=""
      sx={{
        fontFamily: tokens.font.mono,
        fontVariantNumeric: 'tabular-nums',
        fontWeight: weight,
        fontSize: size,
        color,
        letterSpacing: '-0.01em',
      }}
    >
      {children}
    </Box>
  )
}

export function Card({ title, chips, children, action, sx, accent, outline, testId }: {
  title?: ReactNode
  chips?: (string | null | undefined)[]
  children: ReactNode
  action?: ReactNode
  sx?: object
  accent?: boolean
  /** Border color override, e.g. tokens.them for the opponent's card. */
  outline?: string
  testId?: string
}) {
  const tokens = useTokens()
  return (
    <Box
      data-testid={testId}
      sx={{
        bgcolor: tokens.bg.card,
        border: `1px solid ${outline ?? (accent ? tokens.borderStrong : tokens.border)}`,
        borderRadius: `${tokens.radius.card}px`,
        p: 1.75,
        display: 'flex',
        flexDirection: 'column',
        minWidth: 0,
        ...sx,
      }}
    >
      {(title || action) && (
        <Stack direction="row" sx={{ mb: 1, alignItems: 'flex-start', justifyContent: 'space-between', gap: 1 }}>
          <Box sx={{ minWidth: 0 }}>
            {title && <Typography sx={{ fontSize: 12, color: tokens.text.muted }}>{title}</Typography>}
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
    </Box>
  )
}

export function Tag({ children }: { children: ReactNode }) {
  const tokens = useTokens()
  return (
    <Box component="span" sx={{ border: `1px solid ${tokens.border}`, px: 0.75, fontSize: 11, color: tokens.text.secondary, borderRadius: '999px', whiteSpace: 'nowrap' }}>
      {children}
    </Box>
  )
}

/** WIN / LOSE / DRAW as text plus color (design D3). */
export function ResultBadge({ result }: { result: number }) {
  const tokens = useTokens()
  const label = resultLabel(result)
  const color = resultColor(result, tokens)
  return (
    <Box
      component="span"
      sx={{ fontSize: 11, fontWeight: 500, color, border: `1px solid ${color}`, borderRadius: '999px', px: 0.9, lineHeight: '18px', minWidth: 44, textAlign: 'center', display: 'inline-block' }}
    >
      {label}
    </Box>
  )
}

/** A set/match marker: filled square = win, hollow = loss, half = draw. */
export function SetMarker({ result, title }: { result: number; title?: string }) {
  const tokens = useTokens()
  const label = resultLabel(result)
  const color = resultColor(result, tokens)
  const fill = result === 1 ? color : result === 0 ? `linear-gradient(90deg, ${color} 50%, transparent 50%)` : 'transparent'
  return (
    <Box
      component="span"
      role="img"
      aria-label={title ? `${label}, ${title}` : label}
      title={title ? `${label} - ${title}` : label}
      data-result={label}
      sx={{ width: 14, height: 14, borderRadius: '3px', border: `2px solid ${color}`, background: fill, display: 'inline-block', flexShrink: 0 }}
    />
  )
}

export function RateGauge({ rate, size = 88, label }: { rate: number | null; size?: number; label?: string }) {
  const tokens = useTokens()
  const r = size / 2 - 6
  const c = 2 * Math.PI * r
  const frac = rate === null ? 0 : Math.max(0, Math.min(100, rate)) / 100
  return (
    <Box sx={{ position: 'relative', width: size, height: size, flexShrink: 0 }} role="img" aria-label={`win rate ${rate ?? 0}%`}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} stroke={tokens.border} strokeWidth={6} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={tokens.accent} strokeWidth={6} fill="none"
          strokeDasharray={`${c * frac} ${c}`} strokeLinecap="round" transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
        <Num size={size / 6}>{label ?? (rate === null ? '-' : `${+rate.toFixed(1)}%`)}</Num>
      </Box>
    </Box>
  )
}

export function RecordLine({ rec }: { rec: RecordStats }) {
  const tokens = useTokens()
  return (
    <Typography variant="caption" sx={{ color: tokens.text.secondary }}>
      <Num color={tokens.text.primary}>{rec.wins}</Num> W &nbsp;<Num color={tokens.text.primary}>{rec.losses}</Num> L
      {rec.draws > 0 && <> &nbsp;<Num color={tokens.text.primary}>{rec.draws}</Num> D</>}
      &nbsp;&middot; <Num color={tokens.text.primary}>{rec.matches}</Num> matches
    </Typography>
  )
}

export function GaugeCard({ title, chips, rec }: { title: ReactNode; chips?: (string | null | undefined)[]; rec: RecordStats | null }) {
  const r = rec ?? { matches: 0, wins: 0, losses: 0, draws: 0, win_rate: null }
  return (
    <Card title={title} chips={chips}>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
        <RateGauge rate={r.win_rate} size={72} />
        <RecordLine rec={r} />
      </Stack>
    </Card>
  )
}

export function OpponentName({ name, hidden, onClick }: { name: string | null | undefined; hidden: boolean; onClick?: () => void }) {
  const tokens = useTokens()
  const text = hidden ? '••••••' : name ?? '-'
  return (
    <Box
      component="span"
      data-testid="opponent-name"
      onClick={hidden ? undefined : onClick}
      sx={{ color: tokens.them, cursor: onClick && !hidden ? 'pointer' : 'default', '&:hover': onClick && !hidden ? { textDecoration: 'underline' } : {} }}
    >
      {text}
    </Box>
  )
}

export function Delta({ value, suffix }: { value: number | null | undefined; suffix?: string }) {
  const tokens = useTokens()
  if (value === null || value === undefined) return null
  const color = value > 0 ? tokens.gain : value < 0 ? tokens.loss : tokens.text.secondary
  return (
    <Box component="span" sx={{ color, ml: 1 }}>
      <Num>{(value > 0 ? '+' : '') + value.toLocaleString('en-US')}</Num>{suffix && <span> {suffix}</span>}
    </Box>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  const tokens = useTokens()
  return (
    <Box sx={{ py: 6, textAlign: 'center', color: tokens.text.muted }}>
      <Typography variant="body2">{children}</Typography>
    </Box>
  )
}

export function SectionTitle({ children }: { children: ReactNode }) {
  const tokens = useTokens()
  return <Typography sx={{ fontSize: 13, color: tokens.text.secondary, mt: 3, mb: 1 }}>{children}</Typography>
}

export const PEAK_FROM_MATCHES_TIP =
  "Buckler didn't report a peak for this phase; this is the highest MR in your stored matches."

/** Marks a peak MR that comes from stored matches rather than Buckler. */
export function FromMatches() {
  const tokens = useTokens()
  return (
    <Tooltip title={PEAK_FROM_MATCHES_TIP}>
      <Box component="span" data-testid="peak-from-matches" tabIndex={0}
        sx={{ fontSize: 11, color: tokens.text.muted, ml: 0.75, borderBottom: `1px dotted ${tokens.text.muted}`, cursor: 'help' }}>
        from matches
      </Box>
    </Tooltip>
  )
}
