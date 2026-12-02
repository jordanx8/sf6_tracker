import { Box, ButtonBase, Typography } from '@mui/material'
import type { RecordStats } from '../api/types'
import { heatCell } from '../lib/heat'
import { charName, type CharacterMap } from '../lib/format'
import { useTokens } from '../theme'

export type Pair = RecordStats & { my_character_id: number; opponent_character_id: number }

export interface Selection {
  my: number
  opp: number
}

/** Rows/columns ordered by total matches; optionally include every character. */
export function gridAxes(pairs: Pair[], allIds: number[] = []) {
  const rowTotals = new Map<number, number>()
  const colTotals = new Map<number, number>()
  for (const p of pairs) {
    rowTotals.set(p.my_character_id, (rowTotals.get(p.my_character_id) ?? 0) + p.matches)
    colTotals.set(p.opponent_character_id, (colTotals.get(p.opponent_character_id) ?? 0) + p.matches)
  }
  for (const id of allIds) {
    if (!colTotals.has(id)) colTotals.set(id, 0)
  }
  const order = (m: Map<number, number>) => [...m.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([id]) => id)
  return { rows: order(rowTotals), cols: order(colTotals) }
}

export function HeatGrid({ pairs, chars, selected, onSelect, showAll = false }: {
  pairs: Pair[]
  chars: CharacterMap
  selected: Selection | null
  onSelect: (s: Selection | null) => void
  showAll?: boolean
}) {
  const tokens = useTokens()
  const { rows, cols } = gridAxes(pairs, showAll ? [...chars.keys()] : [])
  const byKey = new Map(pairs.map((p) => [`${p.my_character_id}:${p.opponent_character_id}`, p]))
  if (rows.length === 0) {
    return <Typography sx={{ color: tokens.text.muted, fontSize: 13, py: 4, textAlign: 'center' }}>No matches for these filters.</Typography>
  }
  return (
    <Box sx={{ overflowX: 'auto' }}>
      <Box
        role="grid"
        aria-label="Win rate by matchup"
        sx={{ display: 'grid', gridTemplateColumns: `88px repeat(${cols.length}, minmax(38px, 1fr))`, gap: '3px', minWidth: 88 + cols.length * 41 }}
      >
        <Box sx={{ position: 'sticky', left: 0, zIndex: 1, bgcolor: tokens.bg.card }} />
        {cols.map((c) => (
          <Typography key={c} sx={{ fontSize: 10, color: tokens.text.muted, textAlign: 'center', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={charName(chars, c)}>
            {charName(chars, c)}
          </Typography>
        ))}
        {rows.map((r) => (
          <Box key={r} role="row" sx={{ display: 'contents' }}>
            <Typography sx={{ fontSize: 12, color: tokens.text.secondary, alignSelf: 'stretch', display: 'flex', alignItems: 'center', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', position: 'sticky', left: 0, zIndex: 1, bgcolor: tokens.bg.card, pr: 1 }}>
              {charName(chars, r)}
            </Typography>
            {cols.map((c) => {
              const p = byKey.get(`${r}:${c}`)
              const cell = heatCell(p?.win_rate ?? null, p?.matches ?? 0, tokens)
              const isSel = selected?.my === r && selected?.opp === c
              const label = p ? `${charName(chars, r)} vs ${charName(chars, c)}: ${p.wins}-${p.losses}, ${p.win_rate === null ? 'no decided matches' : `${Math.round(p.win_rate)}%`}` : `${charName(chars, r)} vs ${charName(chars, c)}: no matches`
              return (
                <ButtonBase
                  key={c}
                  role="gridcell"
                  aria-label={label}
                  aria-selected={isSel}
                  title={label}
                  disabled={!p}
                  data-cell={`${r}:${c}`}
                  onClick={() => onSelect(isSel ? null : { my: r, opp: c })}
                  sx={{
                    height: 30,
                    borderRadius: '5px',
                    bgcolor: cell.background,
                    color: cell.color,
                    fontFamily: tokens.font.mono,
                    fontSize: 12,
                    outline: isSel ? `2px solid ${tokens.text.primary}` : 'none',
                    outlineOffset: -1,
                    '&.Mui-disabled': { color: tokens.text.muted, bgcolor: tokens.bg.card },
                  }}
                >
                  {p && p.win_rate !== null ? Math.round(p.win_rate) : p ? '·' : '--'}
                </ButtonBase>
              )
            })}
          </Box>
        ))}
      </Box>
    </Box>
  )
}
