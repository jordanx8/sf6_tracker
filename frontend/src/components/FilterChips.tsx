import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import { Box, ButtonBase, Checkbox, FormControlLabel, Popover, Stack } from '@mui/material'
import { useState, type ReactNode } from 'react'
import type { SeasonList } from '../api/types'
import { BATTLE_TYPES } from '../lib/format'
import { useTokens } from '../theme'
import { BattleTypeSelect, CharacterSelect, PhaseSelect, phaseLabel, type FilterState } from './filterControls'

/** A pill that opens a popover with its control (design D5). */
export function FilterChip({ label, value, children, active }: {
  label: string
  value: ReactNode
  children: ReactNode
  active?: boolean
}) {
  const tokens = useTokens()
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  return (
    <>
      <ButtonBase
        onClick={(e) => setAnchor(e.currentTarget)}
        aria-label={`${label}: ${typeof value === 'string' ? value : ''}`.trim()}
        aria-haspopup="dialog"
        sx={{
          border: `1px solid ${active ? tokens.accent : tokens.borderStrong}`,
          borderRadius: '999px',
          px: 1.25,
          py: 0.4,
          fontSize: 12,
          color: tokens.text.primary,
          gap: 0.5,
          bgcolor: active ? tokens.bg.raised : 'transparent',
          '&:hover': { bgcolor: tokens.bg.raised },
        }}
      >
        <Box component="span" sx={{ color: tokens.text.muted }}>{label}</Box>
        <Box component="span">{value}</Box>
        <ExpandMoreIcon sx={{ fontSize: 14, color: tokens.text.muted }} />
      </ButtonBase>
      <Popover
        open={!!anchor}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        slotProps={{ paper: { sx: { p: 2, mt: 0.5, width: 260 }, role: 'dialog', 'aria-label': label } }}
      >
        {children}
      </Popover>
    </>
  )
}

export function FilterChips({ value, onChange, characters, seasons, showOpponent = true, showInput = true, showBattleType = true, allowAllMine = true, mineLabel = 'Me' }: {
  value: FilterState
  onChange: (v: FilterState) => void
  characters: { id: number; name: string }[]
  seasons: SeasonList | undefined
  showOpponent?: boolean
  showInput?: boolean
  showBattleType?: boolean
  /** false: the Me chip needs one character (no "All Characters"). */
  allowAllMine?: boolean
  /** Label of the user's character chip: "Me" beside the "vs" chip, "Character" where it stands alone. */
  mineLabel?: string
}) {
  const set = (patch: Partial<FilterState>) => onChange({ ...value, ...patch })
  const name = (id: number | null) => (id === null ? 'All' : characters.find((c) => c.id === id)?.name ?? `#${id}`)
  const inputLabel = value.classic && value.modern ? 'Classic + Modern' : value.classic ? 'Classic' : value.modern ? 'Modern' : 'None'
  return (
    <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }} data-testid="filter-chips">
      <FilterChip label={mineLabel} value={name(value.myCharacter)} active={value.myCharacter !== null}>
        <CharacterSelect label="My Character" value={value.myCharacter} characters={characters} allowAll={allowAllMine}
          onChange={(v) => set({ myCharacter: v })} />
      </FilterChip>
      {showOpponent && (
        <FilterChip label="vs" value={name(value.opponentCharacter)} active={value.opponentCharacter !== null}>
          <CharacterSelect label="Opponent Character" value={value.opponentCharacter} characters={characters}
            onChange={(v) => set({ opponentCharacter: v })} />
        </FilterChip>
      )}
      <FilterChip label="When" value={phaseLabel(value.phase)}>
        <PhaseSelect value={value.phase} seasons={seasons} dateFrom={value.dateFrom} dateTo={value.dateTo}
          onChange={(p) => set({ phase: p })} onDates={(dateFrom, dateTo) => set({ dateFrom, dateTo })} />
      </FilterChip>
      {showBattleType && (
        <FilterChip label="Mode" value={value.battleType === null ? 'All Match' : BATTLE_TYPES[value.battleType]}>
          <BattleTypeSelect value={value.battleType} onChange={(v) => set({ battleType: v })} />
        </FilterChip>
      )}
      {showInput && (
        <FilterChip label="Their Input" value={inputLabel} active={!(value.classic && value.modern)}>
          <Stack>
            <FormControlLabel control={<Checkbox size="small" checked={value.classic} onChange={(e) => set({ classic: e.target.checked })} />} label="Classic" />
            <FormControlLabel control={<Checkbox size="small" checked={value.modern} onChange={(e) => set({ modern: e.target.checked })} />} label="Modern" />
          </Stack>
        </FilterChip>
      )}
    </Stack>
  )
}
