import { ThemeProvider } from '@mui/material'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState, type ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { SeasonList } from '../api/types'
import { theme } from '../theme'
import { OpponentName } from './common'
import { defaultFilters, FilterPanel, toApiFilters, type FilterState } from './FilterPanel'
import { ViewModeSelect } from './ViewModeSelect'
import type { ViewMode } from '../api/client'

const wrap = (ui: ReactNode) => render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>)

const seasons: SeasonList = {
  current: 14,
  phases: [
    { phase_id: 14, start_at: 1793516400, end_at: 1801468799, closed: false, has_snapshot: false },
    { phase_id: 13, start_at: 1785567600, end_at: 1793516399, closed: true, has_snapshot: true },
  ],
}
const characters = [
  { id: 22, name: 'AKUMA' },
  { id: 7, name: 'JP' },
]

function Harness({ onChange }: { onChange: (f: FilterState) => void }) {
  const [value, setValue] = useState(defaultFilters(14))
  return (
    <FilterPanel
      value={value}
      onChange={(v) => {
        setValue(v)
        onChange(v)
      }}
      characters={characters}
      seasons={seasons}
    />
  )
}

async function choose(label: string, option: string) {
  await userEvent.click(screen.getByRole('combobox', { name: new RegExp(`^${label}`) }))
  await userEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: option }))
}

describe('FilterPanel', () => {
  it('defaults to the current phase and Rank Match', () => {
    wrap(<Harness onChange={() => {}} />)
    expect(screen.getByRole('combobox', { name: /^Date/ })).toHaveTextContent('Phase 14 (current)')
    expect(screen.getByRole('combobox', { name: /^Battle Type/ })).toHaveTextContent('Rank Match')
  })

  it('maps selections to API filters', async () => {
    const onChange = vi.fn()
    wrap(<Harness onChange={onChange} />)
    await choose('My Character', 'AKUMA')
    await choose('Opponent Character', 'JP')
    await choose('Date', 'Phase 13')
    await choose('Battle Type', 'Battle Hub')
    await userEvent.click(screen.getByRole('checkbox', { name: 'Classic' }))
    const last: FilterState = onChange.mock.calls.at(-1)![0]
    expect(toApiFilters(last)).toEqual({
      my_character: 22,
      opponent_characters: [7],
      phase: 13,
      date_from: null,
      date_to: null,
      battle_type: 3,
      opponent_input_types: [1],
    })
  })

  it('all time and all battle types send no restriction', async () => {
    const onChange = vi.fn()
    wrap(<Harness onChange={onChange} />)
    await choose('Date', 'All time')
    await choose('Battle Type', 'All Match')
    const api = toApiFilters(onChange.mock.calls.at(-1)![0])
    expect(api.phase).toBeNull()
    expect(api.battle_type).toBeNull()
    expect(api.opponent_input_types).toEqual([])
  })

  it('custom range shows date inputs', async () => {
    wrap(<Harness onChange={() => {}} />)
    await choose('Date', 'Custom range')
    expect(screen.getByLabelText('From')).toBeInTheDocument()
    expect(screen.getByLabelText('To')).toBeInTheDocument()
  })
})

describe('ViewModeSelect', () => {
  it('switches between aggregation modes', async () => {
    const onChange = vi.fn()
    function H() {
      const [v, setV] = useState<ViewMode>('matches')
      return <ViewModeSelect value={v} onChange={(m) => { setV(m); onChange(m) }} />
    }
    wrap(<H />)
    const select = screen.getByRole('combobox', { name: 'Aggregation' })
    expect(select).toHaveTextContent('Individual matches')
    await userEvent.click(select)
    await userEvent.click(screen.getByRole('option', { name: 'Aggregate consecutive matches' }))
    expect(onChange).toHaveBeenLastCalledWith('sets')
    expect(select).toHaveTextContent('Aggregate consecutive matches')
    await userEvent.click(select)
    await userEvent.click(screen.getByRole('option', { name: 'Aggregate by opponent' }))
    expect(onChange).toHaveBeenLastCalledWith('opponents')
  })
})

describe('OpponentName', () => {
  it('shows the name when visible', () => {
    wrap(<OpponentName name="Opponent_A" hidden={false} />)
    expect(screen.getByTestId('opponent-name')).toHaveTextContent('Opponent_A')
  })

  it('masks the name and disables drill-down when hidden', async () => {
    const onClick = vi.fn()
    wrap(<OpponentName name="Opponent_A" hidden onClick={onClick} />)
    const el = screen.getByTestId('opponent-name')
    expect(el).not.toHaveTextContent('Opponent_A')
    expect(el).toHaveTextContent('••••••')
    await userEvent.click(el)
    expect(onClick).not.toHaveBeenCalled()
  })
})
