import { describe, expect, it } from 'vitest'
import type { PointSample, SettingsData, TrendRow } from '../api/types'
import { calendarDays, dayLabel } from '../screens/Calendar'
import { bandsFor, journeyStreaks } from '../screens/Journey'
import { narrowFilters } from '../screens/Matchups'
import { sessionTrend, topMains } from '../screens/Session'
import { tokens } from '../theme'
import { chart } from '../theme/chart'
import { leagueName, lpBands, mrBands, tierFor } from '../theme/leagues'
import { contrastRatio, isHexColor, mix } from './contrast'
import { confidenceFor, heatCell } from './heat'
import { momentum, winStreaks } from './momentum'
import { pct } from './format'
import { resolveScreen, savedFilters } from './nav'

const W = 1
const L = 2
const D = 0

// ------------------------------------------------------------ 1.1 / 1.2 / 1.4 theme

function flatten(obj: object, prefix = ''): [string, unknown][] {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object' ? flatten(v, `${prefix}${k}.`) : [[`${prefix}${k}`, v] as [string, unknown]],
  )
}

describe('Versus tokens', () => {
  it('defines every color role as a valid hex color', () => {
    const colors = flatten(tokens).filter(([k]) => !k.startsWith('font.') && !k.startsWith('radius.'))
    expect(colors.length).toBeGreaterThan(15)
    for (const [k, v] of colors) expect(isHexColor(String(v)), k).toBe(true)
  })

  it('keeps text at 4.5:1 or more on page, card and raised surfaces', () => {
    for (const surface of Object.values(tokens.bg)) {
      for (const text of [...Object.values(tokens.text), tokens.win, tokens.loss, tokens.you, tokens.them, tokens.gain, tokens.draw, tokens.warn, tokens.highlight]) {
        expect(contrastRatio(text, surface), `${text} on ${surface}`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('keeps data marks at 3:1 or more on cards', () => {
    for (const mark of [tokens.win, tokens.loss, tokens.gain, tokens.accent]) {
      expect(contrastRatio(mark, tokens.bg.card)).toBeGreaterThanOrEqual(3)
    }
  })

  it('keeps every chart series color at 3:1 or more on the chart background', () => {
    for (const c of [...chart.series, chart.line, chart.lineSecondary]) {
      for (const bg of [tokens.bg.card, ...chart.band]) {
        expect(contrastRatio(c, bg), `${c} on ${bg}`).toBeGreaterThanOrEqual(3)
      }
    }
  })

  it('pairs you with the win color and them with the loss color', () => {
    expect(tokens.you).toBe(tokens.win)
    expect(tokens.them).toBe(tokens.loss)
  })

  it('has no hard-coded colors in screens or components', () => {
    const files = import.meta.glob(['../screens/*.tsx', '../components/*.tsx', '../App.tsx', '!**/*.test.tsx'], {
      query: '?raw',
      import: 'default',
      eager: true,
    }) as Record<string, string>
    expect(Object.keys(files).length).toBeGreaterThan(8)
    for (const [file, text] of Object.entries(files)) {
      expect(text.match(/['"`]#[0-9a-fA-F]{3,8}\b/g), file).toBeNull()
    }
  })
})

// ------------------------------------------------------------ 5.1 leagues

describe('league tiers', () => {
  it('maps LP to tiers confirmed from recorded league ranks', () => {
    expect(tierFor(18920)!.label).toBe('Platinum 5')
    expect(tierFor(19263)!.label).toBe('Diamond 1')
    expect(tierFor(19000)!.label).toBe('Diamond 1')
    expect(tierFor(20200)!.label).toBe('Diamond 2')
    expect(tierFor(25000)!.label).toBe('Master')
    expect(tierFor(9484)!.label).toBe('Gold 1')
    expect(tierFor(0)!.label).toBe('Rookie 1')
    expect(tierFor(-1)).toBeNull()
  })

  it('names Buckler league_rank numbers', () => {
    expect(leagueName(31)).toBe('Diamond 1')
    expect(leagueName(30)).toBe('Platinum 5')
    expect(leagueName(36)).toBe('Master')
    expect(leagueName(39)).toBe('Rank 39')
  })

  it('builds LP bands across a tier boundary and MR bands by 100', () => {
    expect(lpBands(18920, 19448).map((b) => b.label)).toEqual(['Platinum 5', 'Diamond 1'])
    expect(bandsFor('lp', 18820, 19548).map((b) => b.label)).toEqual(['Platinum 5', 'Diamond 1'])
    expect(mrBands(1592, 1619).map((b) => b.label)).toEqual(['1500 MR', '1600 MR'])
  })
})

// ------------------------------------------------------------ 4.1 heat scale

describe('heat scale', () => {
  it('leans toward the you color when favorable and the them color when not', () => {
    expect(heatCell(100, 200).background).toBe(mix(tokens.bg.raised, tokens.you, 0.6))
    expect(heatCell(0, 200).background).toBe(mix(tokens.bg.raised, tokens.them, 0.6))
  })

  it('is neutral at 50% and leans either way', () => {
    expect(heatCell(50, 30).lean).toBe(0)
    expect(heatCell(30, 30).lean).toBeLessThan(0)
    expect(heatCell(70, 30).lean).toBeGreaterThan(0)
    expect(heatCell(70, 30).background).not.toBe(heatCell(30, 30).background)
  })

  it('draws cells with more matches more strongly', () => {
    expect(confidenceFor(1)).toBeLessThan(confidenceFor(10))
    expect(confidenceFor(10)).toBeLessThan(confidenceFor(30))
    const few = heatCell(75, 1)
    const many = heatCell(75, 30)
    expect(contrastRatio(few.background, tokens.bg.card)).toBeLessThan(contrastRatio(many.background, tokens.bg.card))
  })

  it('keeps the printed number readable on any fill', () => {
    for (const rate of [0, 20, 40, 50, 60, 80, 100]) {
      for (const n of [1, 5, 30, 200]) {
        const c = heatCell(rate, n)
        expect(contrastRatio(c.color, c.background), `${rate}% / ${n}`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('marks empty cells', () => {
    expect(heatCell(null, 0)).toMatchObject({ confidence: 0, background: tokens.bg.card })
  })
})

// ------------------------------------------------------------ 3.3 momentum / 5.3 streaks

describe('momentum', () => {
  it('reads warming up under 3 matches', () => {
    expect(momentum([W, W]).label).toBe('Warming up')
  })
  it('reads on a roll after 3 straight wins, with evidence', () => {
    expect(momentum([L, W, W, W])).toMatchObject({ label: 'On a roll', evidence: '3 wins in a row' })
  })
  it('reads tilting after 3 straight losses', () => {
    expect(momentum([W, L, L, L])).toMatchObject({ label: 'Tilting', evidence: '3 losses in a row' })
  })
  it('counts 4 of the last 5', () => {
    expect(momentum([W, W, L, W, W])).toMatchObject({ label: 'On a roll', evidence: '4 of the last 5 won' })
    expect(momentum([L, L, W, L, L])).toMatchObject({ label: 'Tilting', evidence: '4 of the last 5 lost' })
  })
  it('is steady otherwise', () => {
    expect(momentum([W, L, W, L, D])).toMatchObject({ label: 'Steady' })
  })
})

describe('win streaks', () => {
  it('finds runs of 4 or more', () => {
    expect(winStreaks([L, W, W, W, W, W, L, W, W])).toEqual([{ start: 1, end: 5, length: 5 }])
    expect(winStreaks([W, W, W, W])).toEqual([{ start: 0, end: 3, length: 4 }])
  })
  it('finds none when no run reaches 4', () => {
    expect(winStreaks([W, W, W, L, W, W, W, D])).toEqual([])
  })
  it('works on a point series', () => {
    const s = [L, W, W, W, W, W].map((result, i) => ({ uploaded_at: i, value: 1000 + i, result, opponent_character_id: 1, my_character_id: 1 }) as PointSample)
    expect(journeyStreaks(s).map((x) => x.length)).toEqual([5])
  })
})

// ------------------------------------------------------------ 2.2 screen rename

describe('saved screen migration', () => {
  const settings = {
    nav: { last_screen: 'analytics', panel_open: true },
    filters: { analytics: { filters: { phase: 13, battleType: 1 }, mode: 'sets', tab: 0 } },
  } as unknown as SettingsData

  it('opens the new screen for an old saved name', () => {
    expect(resolveScreen('analytics')).toBe('matchups')
    expect(resolveScreen('monitor')).toBe('session')
    expect(resolveScreen('points')).toBe('journey')
    expect(resolveScreen('seasons')).toBe('calendar')
    expect(resolveScreen('journey')).toBe('journey')
    expect(resolveScreen(null)).toBe('session')
    expect(resolveScreen('bogus')).toBe('session')
  })

  it("keeps the old screen's saved filters", () => {
    expect(resolveScreen(settings.nav.last_screen)).toBe('matchups')
    expect(savedFilters<{ mode: string }>(settings, 'matchups')).toMatchObject({ mode: 'sets', filters: { phase: 13 } })
  })

  it('prefers filters saved under the new name', () => {
    const s = { ...settings, filters: { ...settings.filters, matchups: { mode: 'opponents' } } } as unknown as SettingsData
    expect(savedFilters<{ mode: string }>(s, 'matchups')).toMatchObject({ mode: 'opponents' })
  })
})

// ------------------------------------------------------------ 3.1 headline trend / 3.4 mains / 4.3 narrowing

describe('session helpers', () => {
  it('appends the current value to the session trend when it moved', () => {
    expect(sessionTrend([1600, 1610, 1602], 1619)).toEqual([1600, 1610, 1602, 1619])
    expect(sessionTrend([1600, 1619], 1619)).toEqual([1600, 1619])
    expect(sessionTrend([], 1619)).toEqual([])
  })

  it("picks the opponent's mains for the current phase", () => {
    const u = [
      { season_id: 14, character_id: 7, battle_count: 96, master_rating: 1591, max_master_rating: 1648 },
      { season_id: 14, character_id: 32, battle_count: 233, master_rating: 1718, max_master_rating: 1740 },
      { season_id: 13, character_id: 32, battle_count: 499, master_rating: 1807, max_master_rating: 1830 },
    ] as never
    expect(topMains(u, 14).map((m) => m.character_id)).toEqual([32, 7])
  })

  it('narrows the battle log to a selected matchup and restores it', () => {
    const f = { phase: 13, battle_type: 1, opponent_characters: [] }
    expect(narrowFilters(f, { my: 22, opp: 7 })).toMatchObject({ my_character: 22, opponent_characters: [7], phase: 13 })
    expect(narrowFilters(f, null)).toBe(f)
  })
})

// ------------------------------------------------------------ 6.2 calendar

describe('calendar layout', () => {
  const start = new Date(2026, 10, 1, 9).getTime() / 1000 // Sun Nov 1 2026
  const end = new Date(2026, 10, 30, 23).getTime() / 1000
  const rows: TrendRow[] = [{ date: '2026-11-30', matches: 9, wins: 6, losses: 3, draws: 0, win_rate: 66.67, cumulative_win_rate: null }]

  it('lays out every day as weeks by weekdays', () => {
    const days = calendarDays(start, end, rows, end)
    expect(days).toHaveLength(30)
    expect(days[0]).toMatchObject({ key: '2026-11-01', row: 0, col: 0 })
    expect(days[29]).toMatchObject({ key: '2026-11-30', row: 1, col: 4 })
  })

  it('marks days after today as upcoming', () => {
    const days = calendarDays(start, end, rows, new Date(2026, 10, 15, 12).getTime() / 1000)
    expect(days).toHaveLength(30)
    expect(days[13].future).toBe(false) // Nov 14
    expect(days[15].future).toBe(true) // Nov 16
  })

  it('describes a played day and a rest day', () => {
    const days = calendarDays(start, end, rows, end)
    expect(dayLabel(days[29])).toBe('Nov 30 · 9 matches · 6-3 · 67%')
    expect(dayLabel(days[3])).toBe('Nov 4 · no matches')
  })
})

describe('pct', () => {
  it('keeps whole-number zeros and trims decimal zeros', () => {
    expect(pct(100, 0)).toBe('100%')
    expect(pct(60, 0)).toBe('60%')
    expect(pct(50.07)).toBe('50.07%')
    expect(pct(50.1)).toBe('50.1%')
    expect(pct(50)).toBe('50%')
    expect(pct(null)).toBe('-')
  })
})
