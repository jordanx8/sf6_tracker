// Session momentum (design D7) and win-streak detection.
import { RESULT } from './format'

export type MomentumKind = 'warming' | 'hot' | 'tilting' | 'steady'

export interface Momentum {
  kind: MomentumKind
  label: string
  evidence: string
}

function currentRun(results: number[], value: number): number {
  let n = 0
  for (let i = results.length - 1; i >= 0 && results[i] === value; i--) n++
  return n
}

/** `results` are match results in time order (oldest first). */
export function momentum(results: number[]): Momentum {
  if (results.length < 3) {
    return { kind: 'warming', label: 'Warming up', evidence: `${results.length} of 3 matches played` }
  }
  const wins = currentRun(results, RESULT.WIN)
  const losses = currentRun(results, RESULT.LOSE)
  const last5 = results.slice(-5)
  const w5 = last5.filter((r) => r === RESULT.WIN).length
  const l5 = last5.filter((r) => r === RESULT.LOSE).length
  if (wins >= 3) return { kind: 'hot', label: 'On a roll', evidence: `${wins} wins in a row` }
  if (losses >= 3) return { kind: 'tilting', label: 'Tilting', evidence: `${losses} losses in a row` }
  if (last5.length === 5 && w5 >= 4) return { kind: 'hot', label: 'On a roll', evidence: `${w5} of the last 5 won` }
  if (last5.length === 5 && l5 >= 4) return { kind: 'tilting', label: 'Tilting', evidence: `${l5} of the last 5 lost` }
  return { kind: 'steady', label: 'Steady', evidence: `${w5}-${l5} over the last ${last5.length}` }
}

export interface Streak {
  start: number // index into the input
  end: number // inclusive
  length: number
}

/** Runs of at least `min` consecutive wins in `results` (time order). */
export function winStreaks(results: number[], min = 4): Streak[] {
  const out: Streak[] = []
  let start = -1
  results.forEach((r, i) => {
    if (r === RESULT.WIN) {
      if (start < 0) start = i
    } else if (start >= 0) {
      if (i - start >= min) out.push({ start, end: i - 1, length: i - start })
      start = -1
    }
  })
  if (start >= 0 && results.length - start >= min) {
    out.push({ start, end: results.length - 1, length: results.length - start })
  }
  return out
}
