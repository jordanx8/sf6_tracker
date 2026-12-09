// Rank Journey label placement (point-history "Win streaks highlighted").
import { describe, expect, it } from 'vitest'
import { journeyLabelRequests, labelWidth, placeBandLabels, placedRect, placeLabels, streakLengths, streakText, type PlacedLabel } from './chartLabels'
import type { Streak } from './momentum'

const W = 1400
const streak = (start: number, length: number): Streak => ({ start, end: start + length - 1, length })
const overlaps = (labels: PlacedLabel[]) => {
  const spans = labels.filter((l) => l.row === 'top').map((l) => {
    const w = Math.min(labelWidth(l.text), W)
    const left = l.anchor === 'start' ? l.textX : l.anchor === 'end' ? l.textX - w : l.textX - w / 2
    return [left, left + w] as const
  }).sort((a, b) => a[0] - b[0])
  return spans.some((s, i) => i > 0 && s[0] < spans[i - 1][1])
}

describe('placeLabels', () => {
  it('keeps the longest of crowded streaks and never overlaps', () => {
    // 831 matches on 1,400 px: one match is under 2 px, a label is ~80 px wide.
    const streaks = [streak(300, 4), streak(306, 4), streak(312, 12), streak(330, 5), streak(338, 4), streak(700, 6)]
    const placed = placeLabels(journeyLabelRequests({ idx: 10, text: 'best 1,750' }, { idx: 200, text: 'low 1,500' }, streaks, 831, W), W)
    const ids = placed.map((l) => l.id)
    expect(ids).toContain('s312')  // the 12-win streak
    expect(ids).toContain('s700')  // far from the rest
    expect(ids).not.toContain('s306')  // squeezed out by the 12-win label
    expect(overlaps(placed)).toBe(false)
    expect(placed.find((l) => l.id === 's312')!.text).toBe('12-win streak')
  })

  it('keeps the best label when a streak ends at the best value', () => {
    const placed = placeLabels(journeyLabelRequests({ idx: 803, text: 'best 1,641' }, { idx: 5, text: 'low 1,500' }, [streak(800, 4)], 831, W), W)
    expect(placed.map((l) => l.id)).toEqual(['best', 'low'])
  })

  it('aligns a label at the right edge to that edge', () => {
    const placed = placeLabels(journeyLabelRequests({ idx: 0, text: 'best 1,641' }, { idx: 400, text: 'low 1,500' }, [streak(827, 4)], 831, W), W)
    const s = placed.find((l) => l.id === 's827')!
    expect(s.anchor).toBe('end')
    expect(s.textX).toBe(W)
    const best = placed.find((l) => l.id === 'best')!
    expect(best.anchor).toBe('start')
    expect(best.textX).toBe(0)
  })

  it('centers labels with room on both sides', () => {
    const [l] = placeLabels([{ id: 'a', text: '5-win streak', x: 700, row: 'top' }], W)
    expect(l).toMatchObject({ anchor: 'middle', textX: 700 })
  })

  it('places top and bottom rows independently', () => {
    const placed = placeLabels([
      { id: 'best', text: 'best 1,750', x: 500, row: 'top' },
      { id: 'low', text: 'low 1,500', x: 500, row: 'bottom' },
    ], W)
    expect(placed.map((l) => l.id)).toEqual(['best', 'low'])
  })
})

describe('placeBandLabels', () => {
  const RESERVED = 16 // below the streak row

  it('puts a band starting at the top of the plot below the streak row', () => {
    expect(placeBandLabels([{ text: 'Master', top: 0, bottom: 300 }], RESERVED, [])).toEqual([{ text: 'Master', y: 26 }])
  })

  it('puts a lower band at its own top', () => {
    expect(placeBandLabels([{ text: 'Diamond 5', top: 120, bottom: 300 }], RESERVED, [])[0].y).toBe(133)
  })

  it('leaves out a band too thin for its label, so labels never pile up', () => {
    // A 6 px sliver of 2300 MR above 2200 MR (the crowded top-left corner).
    const out = placeBandLabels([{ text: '2300 MR', top: 0, bottom: 6 }, { text: '2200 MR', top: 6, bottom: 200 }], RESERVED, [])
    expect(out.map((b) => b.text)).toEqual(['2200 MR'])
  })

  it('leaves out a band label that would cover the best label', () => {
    const best: PlacedLabel = { id: 'best', text: 'best 2,274', x: 0, row: 'top', textX: 0, anchor: 'start' }
    expect(placeBandLabels([{ text: 'Master', top: 0, bottom: 300 }], RESERVED, [placedRect(best, 26)])).toEqual([])
    expect(placeBandLabels([{ text: 'Master', top: 0, bottom: 300 }], RESERVED, [placedRect(best, 200)])).toHaveLength(1)
  })
})

describe('streak helpers', () => {
  it('maps each match in a streak to its length', () => {
    const m = streakLengths([streak(2, 4)])
    expect([1, 2, 5, 6].map((i) => m.get(i))).toEqual([undefined, 4, 4, undefined])
    expect(streakText(4)).toBe('4-win streak')
  })
})
