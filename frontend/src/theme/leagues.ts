// SF6 League Point tiers (design D8). Confirmed against the league rank Buckler
// recorded for players in the imported history (e.g. rank 31 = Diamond 1 spans
// 19,000-20,170). Values between thresholds belong to the lower tier.

export interface Tier {
  league: string
  tier: number // 1-5, or 0 for Master
  label: string
  min: number
  max: number // inclusive upper bound; Infinity for Master
}

const LEAGUES: [string, number, number][] = [
  // name, start LP, LP per tier
  ['Rookie', 0, 200],
  ['Iron', 1000, 400],
  ['Bronze', 3000, 400],
  ['Silver', 5000, 800],
  ['Gold', 9000, 800],
  ['Platinum', 13000, 1200],
  ['Diamond', 19000, 1200],
]
export const MASTER_LP = 25000

export const TIERS: Tier[] = (() => {
  const out: Tier[] = []
  for (const [league, start, step] of LEAGUES) {
    for (let i = 0; i < 5; i++) {
      out.push({ league, tier: i + 1, label: `${league} ${i + 1}`, min: start + i * step, max: 0 })
    }
  }
  out.push({ league: 'Master', tier: 0, label: 'Master', min: MASTER_LP, max: Infinity })
  for (let i = 0; i < out.length - 1; i++) out[i].max = out[i + 1].min - 1
  return out
})()

export function tierFor(lp: number): Tier | null {
  if (lp < 0) return null
  for (let i = TIERS.length - 1; i >= 0; i--) if (lp >= TIERS[i].min) return TIERS[i]
  return TIERS[0]
}

/** Name for Buckler's league_rank number (1-35 = Rookie 1 .. Diamond 5, 36 = Master). */
export function leagueName(rank: number | null | undefined): string {
  if (rank === null || rank === undefined) return '-'
  if (rank === 36) return 'Master'
  if (rank < 1 || rank > 36) return `Rank ${rank}`
  return TIERS[rank - 1].label
}

export interface Band {
  label: string
  from: number
  to: number
}

/** Tier bands overlapping [lo, hi] (LP), clipped to that range. */
export function lpBands(lo: number, hi: number): Band[] {
  return TIERS.filter((t) => t.max >= lo && t.min <= hi).map((t) => ({
    label: t.label,
    from: Math.max(t.min, lo),
    to: Math.min(t.max, hi),
  }))
}

/** 100-MR bands overlapping [lo, hi]. */
export function mrBands(lo: number, hi: number): Band[] {
  const out: Band[] = []
  for (let b = Math.floor(lo / 100) * 100; b <= hi; b += 100) {
    out.push({ label: `${b} MR`, from: Math.max(b, lo), to: Math.min(b + 99, hi) })
  }
  return out
}
