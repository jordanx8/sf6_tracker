import {
  FormControl,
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
  return p === 'all' ? 'All Time' : p === 'custom' ? 'Custom Range' : `Phase ${p}`
}

export function CharacterSelect({ label, value, onChange, characters, allLabel = 'All Characters', allowAll = true }: {
  label: string
  value: number | null
  onChange: (v: number | null) => void
  characters: { id: number; name: string }[]
  allLabel?: string
  /** false: one character must be picked, with no "All" entry. */
  allowAll?: boolean
}) {
  const labelId = useId()
  return (
    <FormControl size="small" fullWidth>
      <InputLabel id={labelId}>{label}</InputLabel>
      <Select
        labelId={labelId}
        label={label}
        value={value === null ? (allowAll ? 'all' : '') : String(value)}
        onChange={(e) => onChange(e.target.value === 'all' ? null : Number(e.target.value))}
        MenuProps={{ slotProps: { paper: { sx: { maxHeight: 420 } } } }}
      >
        {allowAll && <MenuItem value="all">{allLabel}</MenuItem>}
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
          <MenuItem value="all">All Time</MenuItem>
          <MenuItem value="custom">Custom Range</MenuItem>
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
