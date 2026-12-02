// Minimal, safe Markdown for release notes: headings, bullet and numbered lists,
// paragraphs, **bold**, *italic*, `code` and [links](https://github.com/...).
// Everything becomes React elements, so HTML in the source is shown as text and
// never rendered. Links open in the system browser and only to github.com.
import { Box, Link, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import { isAllowedUrl, openExternal } from '../lib/native'
import { useTokens, type Palette } from '../theme'

export type Block =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'paragraph'; text: string }

const HEADING = /^(#{1,6})\s+(.*)$/
const BULLET = /^\s*[-*+]\s+(.*)$/
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/

/** Split Markdown text into blocks. Indented lines continue the previous item. */
export function parseBlocks(src: string): Block[] {
  const blocks: Block[] = []
  let para: string[] = []
  const flush = () => {
    if (para.length) blocks.push({ kind: 'paragraph', text: para.join(' ') })
    para = []
  }
  for (const raw of src.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trimEnd()
    const last = blocks[blocks.length - 1]
    let m: RegExpMatchArray | null
    if (!line.trim()) {
      flush()
    } else if ((m = line.match(HEADING))) {
      flush()
      blocks.push({ kind: 'heading', level: m[1].length, text: m[2].replace(/\s+#+\s*$/, '') })
    } else if ((m = line.match(BULLET)) || (m = line.match(NUMBERED))) {
      flush()
      const ordered = !BULLET.test(line)
      if (last?.kind === 'list' && last.ordered === ordered && !para.length) last.items.push(m[1])
      else blocks.push({ kind: 'list', ordered, items: [m[1]] })
    } else if (/^\s+\S/.test(raw) && last?.kind === 'list' && !para.length) {
      last.items[last.items.length - 1] += ' ' + line.trim()
    } else {
      para.push(line.trim())
    }
  }
  flush()
  return blocks
}

const INLINE = /(`[^`]+`)|(\*\*[^*]+\*\*|__[^_]+__)|(\*[^*\s][^*]*\*|_[^_\s][^_]*_)|(\[[^\]]+\]\([^)\s]+\))/

/** Render inline Markdown (bold, italic, code, links) as React nodes. */
export function renderInline(text: string, tokens: Palette): ReactNode[] {
  const out: ReactNode[] = []
  let rest = text
  let key = 0
  while (rest) {
    const m = rest.match(INLINE)
    if (!m || m.index === undefined) {
      out.push(rest)
      break
    }
    if (m.index > 0) out.push(rest.slice(0, m.index))
    const tok = m[0]
    if (m[1]) {
      out.push(
        <Box key={key++} component="code"
          sx={{ fontFamily: tokens.font.mono, fontSize: '0.92em', bgcolor: tokens.bg.raised, px: 0.5, borderRadius: 0.5 }}>
          {tok.slice(1, -1)}
        </Box>,
      )
    } else if (m[2]) {
      out.push(<Box key={key++} component="strong" sx={{ color: tokens.text.primary, fontWeight: 600 }}>{renderInline(tok.slice(2, -2), tokens)}</Box>)
    } else if (m[3]) {
      out.push(<em key={key++}>{renderInline(tok.slice(1, -1), tokens)}</em>)
    } else {
      const [, label, url] = tok.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/)!
      out.push(
        isAllowedUrl(url) ? (
          <Link key={key++} component="button" type="button" onClick={() => openExternal(url)}
            sx={{ fontSize: 'inherit', verticalAlign: 'baseline', color: tokens.accent }}>
            {label}
          </Link>
        ) : (
          label
        ),
      )
    }
    rest = rest.slice(m.index + tok.length)
  }
  return out
}

export function Markdown({ source, testId }: { source: string; testId?: string }) {
  const tokens = useTokens()
  const blocks = parseBlocks(source)
  return (
    <Box data-testid={testId} sx={{ fontSize: 13, color: tokens.text.secondary, '& > :first-of-type': { mt: 0 } }}>
      {blocks.map((b, i) => {
        if (b.kind === 'heading') {
          return (
            <Typography key={i} component={`h${Math.min(b.level + 2, 6)}` as 'h3'}
              sx={{ fontSize: b.level <= 2 ? 15 : 14, fontWeight: 600, color: tokens.text.primary, mt: 2, mb: 0.75 }}>
              {renderInline(b.text, tokens)}
            </Typography>
          )
        }
        if (b.kind === 'list') {
          return (
            <Box key={i} component={b.ordered ? 'ol' : 'ul'} sx={{ m: 0, mb: 1, pl: 2.5, '& li': { mb: 0.5, lineHeight: 1.5 } }}>
              {b.items.map((item, j) => <li key={j}>{renderInline(item, tokens)}</li>)}
            </Box>
          )
        }
        return <Typography key={i} sx={{ fontSize: 13, lineHeight: 1.5, mb: 1 }}>{renderInline(b.text, tokens)}</Typography>
      })}
    </Box>
  )
}
