import type { Character, FriendLocation } from '../api/types'
import { clockWithSeconds, dateAndTime } from './datetime'

export const RESULT = { DRAW: 0, WIN: 1, LOSE: 2 } as const

export function resultLabel(r: number): 'WIN' | 'LOSE' | 'DRAW' {
  return r === RESULT.WIN ? 'WIN' : r === RESULT.LOSE ? 'LOSE' : 'DRAW'
}

export const BATTLE_TYPES: Record<number, string> = {
  1: 'Rank Match',
  2: 'Casual Match',
  3: 'Battle Hub',
  4: 'Custom Room',
}

export function inputTypeLabel(t: number | null | undefined): string {
  return t === 1 ? 'MODERN' : t === 0 ? 'CLASSIC' : '-'
}

/** Date and time in the user's Windows format (see lib/datetime.ts). */
export function dateTime(ts: number | null | undefined): string {
  return dateAndTime(ts)
}

/** Time with seconds in the user's Windows format (status line). */
export function timeOnly(ts: number | null | undefined): string {
  return clockWithSeconds(ts)
}

export function num(n: number | null | undefined): string {
  return n === null || n === undefined ? '-' : n.toLocaleString('en-US')
}

export function signed(n: number | null | undefined): string {
  if (n === null || n === undefined) return '-'
  return (n > 0 ? '+' : '') + n.toLocaleString('en-US')
}

export function pct(n: number | null | undefined, digits = 2): string {
  if (n === null || n === undefined) return '-'
  const s = n.toFixed(digits)
  // Trim trailing decimal zeros only (never the zeros of a whole number like 100).
  return `${s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s}%`
}

/** Placeholder LP (-1) / MR (0) values are shown as a dash. */
export function points(n: number | null | undefined, kind: 'lp' | 'mr'): string {
  if (n === null || n === undefined) return '-'
  if (kind === 'lp' ? n < 0 : n <= 0) return '-'
  return n.toLocaleString('en-US')
}

export type CharacterMap = Map<number, Character>

/** Buckler's character id when a player chose Random on character select. */
export const RANDOM_CHARACTER_ID = 254

export function charName(map: CharacterMap | undefined, id: number | null | undefined): string {
  if (id === null || id === undefined) return '-'
  if (id === RANDOM_CHARACTER_ID) return 'Random'
  return map?.get(id)?.name ?? `#${id}`
}

export function toUnix(d: Date): number {
  return Math.floor(d.getTime() / 1000)
}

/** Value for <input type="datetime-local"> */
export function toLocalInput(ts: number | null | undefined): string {
  if (!ts) return ''
  const d = new Date(ts * 1000)
  const pad = (x: number) => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function fromLocalInput(v: string): number | null {
  if (!v) return null
  const t = new Date(v).getTime()
  return Number.isNaN(t) ? null : Math.floor(t / 1000)
}

/** Where an online friend is, e.g. "Battle Hub · North America, server 0042" or "Custom room · passcode". */
export function locationText(loc: FriendLocation | null): string | null {
  if (!loc) return null
  if (loc.kind === 'hub') {
    const parts = [loc.region, loc.server ? `server ${loc.server}` : null].filter(Boolean)
    return parts.length ? `Battle Hub · ${parts.join(', ')}` : 'Battle Hub'
  }
  return loc.passcode ? 'Custom room · passcode' : 'Custom room · open'
}
