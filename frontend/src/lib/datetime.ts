// Time and date formatting from the user's Windows regional settings (time-format spec).
//
// WebView2 ignores Windows Region overrides (e.g. a 24-hour clock on English (US)), so the
// backend reads the user's patterns ("h:mm tt", "dd/MM/yyyy", ...) and we format with them.
// Without them (dev browser, unreadable registry) we fall back to the language's defaults.
// Everything is local time.
import type { TimeFormat } from '../api/types'

let cfg: TimeFormat | null = null

/** Use the user's format from /api/meta. Returns a key that changes when the format does. */
export function configureTimeFormat(tf: TimeFormat | null | undefined): string {
  cfg = tf ?? null
  return JSON.stringify(cfg)
}

export function locale(): string | undefined {
  const l = cfg?.locale || (typeof navigator !== 'undefined' ? navigator.language : undefined)
  try {
    return l ? Intl.getCanonicalLocales(l)[0] : undefined
  } catch {
    return undefined
  }
}

/** 12-hour clock? From Windows when known, else the language default. */
export function uses12Hour(): boolean {
  if (typeof cfg?.hour12 === 'boolean') return cfg.hour12
  return Boolean(new Intl.DateTimeFormat(locale(), { hour: 'numeric' }).resolvedOptions().hour12)
}

const TOKEN = /'[^']*'|d{1,4}|M{1,4}|y{1,5}|g{1,2}|h{1,2}|H{1,2}|m{1,2}|s{1,2}|t{1,2}|[^'dMyghHmst]+|./g

function tokens(pattern: string): string[] {
  return pattern.match(TOKEN) ?? []
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0')

function name(d: Date, opts: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(locale(), opts).format(d)
}

/** Format a date with a Windows pattern (d, dd, M, MMM, yyyy, h, HH, mm, ss, tt, 'literal'). */
export function formatPattern(pattern: string, d: Date): string {
  const am = cfg?.am || 'AM'
  const pm = cfg?.pm || 'PM'
  return tokens(pattern)
    .map((t) => {
      const h = d.getHours()
      switch (t) {
        case 'd': return String(d.getDate())
        case 'dd': return pad(d.getDate())
        case 'ddd': return name(d, { weekday: 'short' })
        case 'dddd': return name(d, { weekday: 'long' })
        case 'M': return String(d.getMonth() + 1)
        case 'MM': return pad(d.getMonth() + 1)
        case 'MMM': return name(d, { month: 'short' })
        case 'MMMM': return name(d, { month: 'long' })
        case 'y': return String(d.getFullYear() % 100)
        case 'yy': return pad(d.getFullYear() % 100)
        case 'yyy': case 'yyyy': case 'yyyyy': return String(d.getFullYear())
        case 'g': case 'gg': return ''
        case 'h': return String(h % 12 || 12)
        case 'hh': return pad(h % 12 || 12)
        case 'H': return String(h)
        case 'HH': return pad(h)
        case 'm': return String(d.getMinutes())
        case 'mm': return pad(d.getMinutes())
        case 's': return String(d.getSeconds())
        case 'ss': return pad(d.getSeconds())
        case 't': return (h < 12 ? am : pm).slice(0, 1)
        case 'tt': return h < 12 ? am : pm
        default: return t.startsWith("'") ? t.slice(1, -1) : t
      }
    })
    .join('')
    .trim()
}

/** The short date pattern without its year: "M/d/yyyy" -> "M/d", "dd.MM.yyyy" -> "dd.MM". */
export function withoutYear(pattern: string): string {
  const parts = tokens(pattern)
  const isField = (t: string) => /^[dM]/.test(t)
  const keep = parts.filter((t) => !t.startsWith('y'))
  // Drop separators left dangling at either end or doubled where the year was.
  const out: string[] = []
  for (const t of keep) {
    if (!isField(t) && (out.length === 0 || !isField(out[out.length - 1]))) continue
    out.push(t)
  }
  while (out.length && !isField(out[out.length - 1])) out.pop()
  return out.join('')
}

const toDate = (ts: number) => new Date(ts * 1000)

/** Hours and minutes, e.g. "7:38 PM" or "19:38". */
export function clock(ts: number | null | undefined): string {
  if (!ts) return '-'
  if (cfg?.short_time) return formatPattern(cfg.short_time, toDate(ts))
  return toDate(ts).toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' })
}

/** Time with seconds, e.g. "7:38:05 PM" or "19:38:05". */
export function clockWithSeconds(ts: number | null | undefined): string {
  if (!ts) return '-'
  if (cfg?.long_time) return formatPattern(cfg.long_time, toDate(ts))
  return toDate(ts).toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit', second: '2-digit' })
}

/** Numeric short date, e.g. "11/30/2026" or "30/11/2026". */
export function shortDate(ts: number | null | undefined): string {
  if (!ts) return '-'
  if (cfg?.short_date) return formatPattern(cfg.short_date, toDate(ts))
  return toDate(ts).toLocaleDateString(locale(), { year: 'numeric', month: '2-digit', day: '2-digit' })
}

/** Short date and time, e.g. "11/30/2026 7:38 PM". */
export function dateAndTime(ts: number | null | undefined): string {
  if (!ts) return '-'
  return `${shortDate(ts)} ${clock(ts)}`
}

/** Numeric month and day without the year, e.g. "11/30" or "30/11". */
export function numericMonthDay(ts: number | null | undefined): string {
  if (!ts) return '-'
  if (cfg?.short_date) return formatPattern(withoutYear(cfg.short_date), toDate(ts))
  return toDate(ts).toLocaleDateString(locale(), { month: '2-digit', day: '2-digit' })
}

/** Month name and day, e.g. "Nov 30" (order follows the language). */
export function monthDay(d: Date): string {
  return d.toLocaleDateString(locale(), { month: 'short', day: 'numeric' })
}

/** Month name, day and year, e.g. "Nov 30, 2026". */
export function longDate(ts: number): string {
  return toDate(ts).toLocaleDateString(locale(), { month: 'short', day: 'numeric', year: 'numeric' })
}

/** An hour of the day, e.g. "7 PM" or "19:00". */
export function hourLabel(hour: number): string {
  if (!uses12Hour()) return `${pad(hour)}:00`
  const am = cfg?.am || 'AM'
  const pm = cfg?.pm || 'PM'
  return `${hour % 12 || 12} ${hour < 12 ? am : pm}`
}

/** How long ago, compactly: "just now", "5m ago", "3h ago", "26d ago", "3y ago". */
export function ago(ts: number | null | undefined, now: number = Date.now() / 1000): string {
  if (!ts) return '-'
  const s = Math.max(0, Math.floor(now - ts))
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  if (s < 365 * 86400) return `${Math.floor(s / 86400)}d ago`
  return `${Math.floor(s / (365 * 86400))}y ago`
}
