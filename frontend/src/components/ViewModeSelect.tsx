import { FormControl, MenuItem, Select } from '@mui/material'
import type { ViewMode } from '../api/client'

export const VIEW_MODES: { value: ViewMode; label: string }[] = [
  { value: 'matches', label: 'Individual matches' },
  { value: 'sets', label: 'Aggregate consecutive matches' },
  { value: 'opponents', label: 'Aggregate by opponent' },
]

export function ViewModeSelect({ value, onChange }: { value: ViewMode; onChange: (v: ViewMode) => void }) {
  return (
    <FormControl size="small" sx={{ minWidth: 240 }}>
      <Select value={value} onChange={(e) => onChange(e.target.value as ViewMode)} inputProps={{ 'aria-label': 'Aggregation' }}>
        {VIEW_MODES.map((m) => (
          <MenuItem key={m.value} value={m.value}>{m.label}</MenuItem>
        ))}
      </Select>
    </FormControl>
  )
}
