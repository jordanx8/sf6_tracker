import {
  Box,
  Checkbox,
  FormControl,
  FormControlLabel,
  FormGroup,
  FormLabel,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  TextField,
} from '@mui/material'
import { useId } from 'react'
import type { Filters } from '../api/client'
import type { SeasonList } from '../api/types'
import { BATTLE_TYPES, fromLocalInput, toLocalInput } from '../lib/format'

export type PhaseChoice = number | 'all' | 'custom'

/** UI-side filter state; converted to the API's Filters with toApiFilters. */
export interface FilterState {
  myCharacter: number | null
  opponentCharacter: number | null
  phase: PhaseChoice
  dateFrom: number | null
  dateTo: number | null
  battleType: number | null
  classic: boolean
  modern: boolean
}

export function defaultFilters(currentPhase: number | null, overrides: Partial<FilterState> = {}): FilterState {
  return {
    myCharacter: null,
    opponentCharacter: null,
    phase: currentPhase ?? 'all',
    dateFrom: null,
    dateTo: null,
    battleType: 1,
    classic: true,
    modern: true,
    ...overrides,
  }
}

export function toApiFilters(f: FilterState, extra: Partial<Filters> = {}): Filters {
  const inputs = f.classic && f.modern ? [] : f.classic ? [0] : f.modern ? [1] : [-1]
  return {
    my_character: f.myCharacter,
    opponent_characters: f.opponentCharacter === null ? [] : [f.opponentCharacter],
    phase: typeof f.phase === 'number' ? f.phase : null,
    date_from: f.phase === 'custom' ? f.dateFrom : null,
    date_to: f.phase === 'custom' ? f.dateTo : null,
    battle_type: f.battleType,
    opponent_input_types: inputs,
    ...extra,
  }
}

export function phaseLabel(p: PhaseChoice): string {
  return p === 'all' ? 'All time' : p === 'custom' ? 'Custom range' : `Phase ${p}`
}

export function CharacterSelect({ label, value, onChange, characters, allLabel = 'All characters' }: {
  label: string
  value: number | null
  onChange: (v: number | null) => void
  characters: { id: number; name: string }[]
  allLabel?: string
}) {
  const labelId = useId()
  return (
    <FormControl size="small" fullWidth>
      <InputLabel id={labelId}>{label}</InputLabel>
      <Select
        labelId={labelId}
        label={label}
        value={value === null ? 'all' : String(value)}
        onChange={(e) => onChange(e.target.value === 'all' ? null : Number(e.target.value))}
        MenuProps={{ slotProps: { paper: { sx: { maxHeight: 420 } } } }}
      >
        <MenuItem value="all">{allLabel}</MenuItem>
        {characters.map((c) => (
          <MenuItem key={c.id} value={String(c.id)}>{c.name}</MenuItem>
        ))}
      </Select>
    </FormControl>
  )
}

export function PhaseSelect({ value, onChange, seasons, dateFrom, dateTo, onDates }: {
  value: PhaseChoice
  onChange: (v: PhaseChoice) => void
  seasons: SeasonList | undefined
  dateFrom: number | null
  dateTo: number | null
  onDates: (from: number | null, to: number | null) => void
}) {
  const labelId = useId()
  return (
    <Stack spacing={1}>
      <FormControl size="small" fullWidth>
        <InputLabel id={labelId}>Date</InputLabel>
        <Select
          labelId={labelId}
          label="Date"
          value={String(value)}
          onChange={(e) => {
            const v = e.target.value
            onChange(v === 'all' || v === 'custom' ? v : Number(v))
          }}
        >
          {(seasons?.phases ?? []).map((p) => (
            <MenuItem key={p.phase_id} value={String(p.phase_id)}>
              Phase {p.phase_id}{p.phase_id === seasons?.current ? ' (current)' : ''}
            </MenuItem>
          ))}
          <MenuItem value="all">All time</MenuItem>
          <MenuItem value="custom">Custom range</MenuItem>
        </Select>
      </FormControl>
      {value === 'custom' && (
        <>
          <TextField size="small" type="datetime-local" label="From" value={toLocalInput(dateFrom)}
            onChange={(e) => onDates(fromLocalInput(e.target.value), dateTo)} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField size="small" type="datetime-local" label="To" value={toLocalInput(dateTo)}
            onChange={(e) => onDates(dateFrom, fromLocalInput(e.target.value))} slotProps={{ inputLabel: { shrink: true } }} />
        </>
      )}
    </Stack>
  )
}

export function BattleTypeSelect({ value, onChange, allowAll = true }: {
  value: number | null
  onChange: (v: number | null) => void
  allowAll?: boolean
}) {
  const labelId = useId()
  return (
    <FormControl size="small" fullWidth>
      <InputLabel id={labelId}>Battle Type</InputLabel>
      <Select
        labelId={labelId}
        label="Battle Type"
        value={value === null ? 'all' : String(value)}
        onChange={(e) => onChange(e.target.value === 'all' ? null : Number(e.target.value))}
      >
        {allowAll && <MenuItem value="all">All Match</MenuItem>}
        {Object.entries(BATTLE_TYPES).map(([id, label]) => (
          <MenuItem key={id} value={id}>{label}</MenuItem>
        ))}
      </Select>
    </FormControl>
  )
}

export function FilterPanel({ value, onChange, characters, seasons, showOpponent = true, showInput = true }: {
  value: FilterState
  onChange: (v: FilterState) => void
  characters: { id: number; name: string }[]
  seasons: SeasonList | undefined
  showOpponent?: boolean
  showInput?: boolean
}) {
  const set = (patch: Partial<FilterState>) => onChange({ ...value, ...patch })
  return (
    <Stack spacing={2.25}>
      <CharacterSelect label="My Character" value={value.myCharacter} characters={characters}
        onChange={(v) => set({ myCharacter: v })} />
      {showOpponent && (
        <CharacterSelect label="Opponent Character" value={value.opponentCharacter} characters={characters}
          onChange={(v) => set({ opponentCharacter: v })} />
      )}
      <PhaseSelect value={value.phase} seasons={seasons} dateFrom={value.dateFrom} dateTo={value.dateTo}
        onChange={(p) => set({ phase: p })} onDates={(dateFrom, dateTo) => set({ dateFrom, dateTo })} />
      <BattleTypeSelect value={value.battleType} onChange={(v) => set({ battleType: v })} />
      {showInput && (
        <Box sx={{ border: '1px solid #444', borderRadius: 1, px: 1.5, py: 0.5 }}>
          <FormLabel sx={{ fontSize: 11 }}>Opponent Input Type</FormLabel>
          <FormGroup>
            <FormControlLabel
              control={<Checkbox size="small" checked={value.classic} onChange={(e) => set({ classic: e.target.checked })} />}
              label="Classic"
            />
            <FormControlLabel
              control={<Checkbox size="small" checked={value.modern} onChange={(e) => set({ modern: e.target.checked })} />}
              label="Modern"
            />
          </FormGroup>
        </Box>
      )}
    </Stack>
  )
}
