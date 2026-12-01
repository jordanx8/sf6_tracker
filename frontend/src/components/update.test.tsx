import { ThemeProvider } from '@mui/material'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { UpdateStatus } from '../api/types'
import { theme } from '../theme'
import { parseBlocks } from './Markdown'
import { ReleaseNotesDialog, shouldAnnounce, UpdateBannerView, updateSummary } from './UpdateBanner'

const base: UpdateStatus = {
  state: 'available', current: '0.2.0', latest: '0.3.0', url: 'https://github.com/jordanx8/sf6_tracker/releases/tag/v0.3.0',
  notes: '## What\'s new\n- Calendar', published_at: null, checked_at: 1, error: null, skipped_version: null,
}
const wrap = (ui: ReactNode) => render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>)

describe('shouldAnnounce', () => {
  it('announces an available, unskipped release', () => {
    expect(shouldAnnounce(base, false)).toBe(true)
  })
  it('stays quiet for a skipped version', () => {
    expect(shouldAnnounce({ ...base, skipped_version: '0.3.0' }, false)).toBe(false)
  })
  it('announces a release newer than the skipped one', () => {
    expect(shouldAnnounce({ ...base, latest: '0.4.0', skipped_version: '0.3.0' }, false)).toBe(true)
  })
  it('stays quiet when up to date, failed, disabled or dismissed', () => {
    expect(shouldAnnounce({ ...base, state: 'up_to_date' }, false)).toBe(false)
    expect(shouldAnnounce({ ...base, state: 'failed', error: 'x' }, false)).toBe(false)
    expect(shouldAnnounce({ ...base, state: 'disabled' }, false)).toBe(false)
    expect(shouldAnnounce(base, true)).toBe(false)
    expect(shouldAnnounce(undefined, false)).toBe(false)
  })
})

describe('updateSummary', () => {
  it('describes each state', () => {
    expect(updateSummary(base)).toBe('v0.3.0 is available')
    expect(updateSummary({ ...base, skipped_version: '0.3.0' })).toBe('v0.3.0 is available (skipped)')
    expect(updateSummary({ ...base, state: 'up_to_date' })).toBe("You're up to date")
    expect(updateSummary({ ...base, state: 'failed', error: 'No public release found' })).toBe("Couldn't check for updates: No public release found")
    expect(updateSummary({ ...base, state: 'disabled' })).toBe('Not checked (turned off)')
  })
})

describe('UpdateBannerView', () => {
  it('shows both versions and the three actions', async () => {
    const onSkip = vi.fn()
    const onDownload = vi.fn()
    const onDismiss = vi.fn()
    wrap(<UpdateBannerView status={base} onSkip={onSkip} onDownload={onDownload} onDismiss={onDismiss} />)
    expect(screen.getByTestId('update-banner')).toHaveTextContent('SF6 Tracker v0.3.0 is available (you have v0.2.0)')
    await userEvent.click(screen.getByRole('button', { name: 'Download' }))
    await userEvent.click(screen.getByRole('button', { name: 'Skip this version' }))
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss until next launch' }))
    expect(onDownload).toHaveBeenCalledOnce()
    expect(onSkip).toHaveBeenCalledOnce()
    expect(onDismiss).toHaveBeenCalledOnce()
  })

  it("opens the release notes from What's new", async () => {
    wrap(<UpdateBannerView status={base} onSkip={() => {}} onDownload={() => {}} onDismiss={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: "What's new" }))
    const notes = await screen.findByTestId('release-notes')
    expect(within(notes).getByRole('heading', { name: "What's new" })).toBeInTheDocument()
    expect(within(notes).getByRole('listitem')).toHaveTextContent('Calendar')
  })

  it('disables Download without a GitHub release URL', () => {
    wrap(<UpdateBannerView status={{ ...base, url: null }} onSkip={() => {}} onDownload={() => {}} onDismiss={() => {}} />)
    expect(screen.getByRole('button', { name: 'Download' })).toBeDisabled()
  })
})

describe('ReleaseNotesDialog', () => {
  it('shows HTML in notes as text, never rendering it', () => {
    const notes = '<img src=x onerror="alert(1)"><b>bold</b>'
    wrap(<ReleaseNotesDialog open onClose={() => {}} version="0.3.0" notes={notes} />)
    const el = screen.getByTestId('release-notes')
    expect(el).toHaveTextContent(notes)
    expect(el.querySelector('img')).toBeNull()
    expect(el.querySelector('b')).toBeNull()
  })

  it('renders the changelog Markdown as headings, lists and emphasis', () => {
    const notes = [
      '### Added',
      '- App **icon** with `code`',
      '- Second item',
      '  continued',
      '',
      '### Changed',
      '1. First',
      '',
      'See [the release](https://github.com/jordanx8/sf6_tracker) or [elsewhere](https://evil.example/x).',
    ].join('\n')
    wrap(<ReleaseNotesDialog open onClose={() => {}} version="0.3.0" notes={notes} />)
    const el = screen.getByTestId('release-notes')
    expect(within(el).getAllByRole('heading').map((h) => h.textContent)).toEqual(['Added', 'Changed'])
    expect(within(el).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'App icon with code', 'Second item continued', 'First',
    ])
    expect(el.querySelector('strong')).toHaveTextContent('icon')
    expect(el.querySelector('code')).toHaveTextContent('code')
    expect(el.textContent).not.toContain('###')
    expect(within(el).getByRole('button', { name: 'the release' })).toBeInTheDocument()
    expect(within(el).queryByRole('button', { name: 'elsewhere' })).toBeNull()
    expect(el).toHaveTextContent('or elsewhere.')
  })

  it('groups lines into blocks', () => {
    expect(parseBlocks(['# T', '', 'para one', 'para two', '- a', '- b'].join('\n'))).toEqual([
      { kind: 'heading', level: 1, text: 'T' },
      { kind: 'paragraph', text: 'para one para two' },
      { kind: 'list', ordered: false, items: ['a', 'b'] },
    ])
  })
})

vi.mock('../api/client', () => {
  const settings = { update: { check_on_launch: true, skipped_version: null } }
  return {
    api: {
      settings: vi.fn(async () => settings),
      update: vi.fn(async () => ({ ...base, state: 'up_to_date' })),
      updateSettings: vi.fn(async (patch: { update?: object }) => {
        Object.assign(settings.update, patch.update)
        return settings
      }),
    },
  }
})

describe('Settings update section', () => {
  it('shows the version and saves the launch-check switch', async () => {
    const { api } = await import('../api/client')
    const { UpdateSection } = await import('./SettingsDialog')
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ThemeProvider theme={theme}><UpdateSection /></ThemeProvider>
      </QueryClientProvider>,
    )
    await waitFor(() => expect(screen.getByTestId('app-version')).toHaveTextContent('SF6 Tracker v0.2.0'))
    expect(await screen.findByText("You're up to date")).toBeInTheDocument()
    const sw = screen.getByRole('switch', { name: 'Check for updates at launch' })
    await waitFor(() => expect(sw).toBeChecked())
    await userEvent.click(sw)
    expect(api.updateSettings).toHaveBeenCalledWith({ update: { check_on_launch: false } })
    await waitFor(() => expect(sw).not.toBeChecked())
  })
})
