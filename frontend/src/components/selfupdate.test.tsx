import { ThemeProvider } from '@mui/material'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { InstallState, UpdateStatus } from '../api/types'
import { theme } from '../theme'
import { installLabel, lastUpdateSummary, shouldAnnounce, UpdateBanner, UpdateBannerView } from './UpdateBanner'

const idle: InstallState = { state: 'idle', version: null, progress: null, error: null, error_kind: null }
const base: UpdateStatus = {
  state: 'available', current: '0.4.0', latest: '0.5.0', url: 'https://github.com/jordanx8/sf6_tracker/releases/tag/v0.5.0',
  notes: 'notes', published_at: null, checked_at: 1, error: null, skipped_version: null,
  can_self_update: true, self_update_reason: null, install: idle, last_update: null, failed_update: null,
}
const wrap = (ui: ReactNode) => render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>)
const noop = () => {}
const view = (status: UpdateStatus, handlers: Partial<Record<'onInstall' | 'onCancel' | 'onDownload' | 'onSkip' | 'onDismiss', () => void>> = {}) =>
  wrap(<UpdateBannerView status={status} onSkip={noop} onDismiss={noop} onDownload={noop} {...handlers} />)

describe('UpdateBannerView install states', () => {
  it('offers Update now when the app can update itself', async () => {
    const onInstall = vi.fn()
    view(base, { onInstall })
    expect(screen.queryByRole('button', { name: 'Download' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Update now' }))
    expect(onInstall).toHaveBeenCalledOnce()
    expect(screen.getByRole('button', { name: 'Skip this version' })).toBeInTheDocument()
  })

  it('falls back to Download with the reason', async () => {
    const onDownload = vi.fn()
    view({ ...base, can_self_update: false, self_update_reason: "The app's folder can't be updated in place" }, { onDownload })
    expect(screen.queryByRole('button', { name: 'Update now' })).toBeNull()
    expect(screen.getByTestId('self-update-reason')).toHaveTextContent("can't be updated in place")
    await userEvent.click(screen.getByRole('button', { name: 'Download' }))
    expect(onDownload).toHaveBeenCalledOnce()
  })

  it('shows progress and Cancel while downloading', async () => {
    const onCancel = vi.fn()
    view({ ...base, install: { ...idle, state: 'downloading', version: '0.5.0', progress: { done: 12_300_000, total: 25_000_000 } } }, { onCancel })
    expect(screen.getByTestId('install-label')).toHaveTextContent('Downloading v0.5.0... 12.3 of 25.0 MB')
    expect(screen.getByRole('progressbar', { name: 'Update progress' })).toHaveAttribute('aria-valuenow', '49.2')
    expect(screen.queryByRole('button', { name: 'Update now' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Skip this version' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Dismiss until next launch' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onCancel).toHaveBeenCalledOnce()
  })

  it('shows checking and restarting without Cancel', () => {
    const { unmount } = view({ ...base, install: { ...idle, state: 'verifying', version: '0.5.0' } })
    expect(screen.getByTestId('install-label')).toHaveTextContent('Checking v0.5.0...')
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull()
    unmount()
    view({ ...base, install: { ...idle, state: 'ready', version: '0.5.0' } })
    expect(screen.getByTestId('install-label')).toHaveTextContent('Restarting to finish updating to v0.5.0...')
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull()
  })

  it('shows the error with Try again and Open release page', async () => {
    const onInstall = vi.fn()
    const onDownload = vi.fn()
    view({ ...base, install: { ...idle, state: 'failed', version: '0.5.0', error: 'The download failed verification (checksum mismatch).', error_kind: 'checksum_mismatch' } },
      { onInstall, onDownload })
    expect(screen.getByTestId('update-banner')).toHaveTextContent('The update to v0.5.0 failed: The download failed verification (checksum mismatch).')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await userEvent.click(screen.getByRole('button', { name: 'Open release page' }))
    expect(onInstall).toHaveBeenCalledOnce()
    expect(onDownload).toHaveBeenCalledOnce()
  })
})

describe('install helpers', () => {
  it('keeps the banner up during an install even if skipped or dismissed', () => {
    const busy = { ...base, skipped_version: '0.5.0', install: { ...idle, state: 'downloading' as const, version: '0.5.0' } }
    expect(shouldAnnounce(busy, true)).toBe(true)
    expect(shouldAnnounce({ ...busy, install: idle }, false)).toBe(false)
  })
  it('labels downloads without a size', () => {
    expect(installLabel({ ...idle, state: 'downloading', version: '0.5.0', progress: { done: 0, total: null } })).toBe('Downloading v0.5.0...')
    expect(installLabel({ ...idle, state: 'downloading', version: '0.5.0', progress: { done: 2_500_000, total: null } })).toBe('Downloading v0.5.0... 2.5 MB')
  })
  it('summarizes the last update', () => {
    expect(lastUpdateSummary(null)).toBeNull()
    expect(lastUpdateSummary({ from: '0.4.0', to: '0.5.0', ok: true, detail: null, at: 1 })).toBe('Last update: v0.4.0 to v0.5.0')
    expect(lastUpdateSummary({ from: '0.4.0', to: '0.5.0', ok: false, detail: 'The new version exited with code 1', at: 1 }))
      .toBe("Last update: v0.4.0 to v0.5.0 didn't start (The new version exited with code 1)")
  })
})

// ------------------------------------------------------------ wired banner + settings

const state: { status: UpdateStatus } = { status: base }
vi.mock('../api/client', () => ({
  api: {
    update: vi.fn(async () => state.status),
    installUpdate: vi.fn(async () => ({ ...state.status, install: { state: 'downloading', version: '0.5.0', progress: null, error: null, error_kind: null } })),
    cancelUpdate: vi.fn(async () => state.status),
    settings: vi.fn(async () => ({ update: { check_on_launch: true, skipped_version: null } })),
    updateSettings: vi.fn(async () => ({ update: { check_on_launch: true, skipped_version: null } })),
  },
}))
vi.mock('../lib/native', () => ({ openExternal: vi.fn() }))

const withQuery = (ui: ReactNode) => render(
  <QueryClientProvider client={new QueryClient()}><ThemeProvider theme={theme}>{ui}</ThemeProvider></QueryClientProvider>,
)

describe('UpdateBanner (wired)', () => {
  beforeEach(() => { state.status = base })

  it('starts the install and shows its progress', async () => {
    const { api } = await import('../api/client')
    withQuery(<UpdateBanner />)
    await userEvent.click(await screen.findByRole('button', { name: 'Update now' }))
    expect(api.installUpdate).toHaveBeenCalled()
    expect(await screen.findByTestId('install-label')).toHaveTextContent('Downloading v0.5.0...')
  })

  it('shows the one-time "update didn\'t start" notice with the release page', async () => {
    const { openExternal } = await import('../lib/native')
    state.status = {
      ...base, state: 'up_to_date', latest: '0.4.0',
      failed_update: { from: '0.4.0', to: '0.5.0', ok: false, detail: 'exited with code 1', at: 1,
        url: 'https://github.com/jordanx8/sf6_tracker/releases/tag/v0.5.0' },
    }
    withQuery(<UpdateBanner />)
    const notice = await screen.findByTestId('update-failed-notice')
    expect(notice).toHaveTextContent("The update to v0.5.0 didn't start, so v0.4.0 was restored.")
    expect(screen.queryByTestId('update-banner')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Open release page' }))
    expect(openExternal).toHaveBeenCalledWith('https://github.com/jordanx8/sf6_tracker/releases/tag/v0.5.0')
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByTestId('update-failed-notice')).toBeNull()
  })
})

describe('Settings update section (install)', () => {
  it('shows install progress and the last update result', async () => {
    state.status = {
      ...base,
      install: { ...idle, state: 'downloading', version: '0.5.0', progress: { done: 5_000_000, total: 25_000_000 } },
      last_update: { from: '0.3.1', to: '0.4.0', ok: true, detail: null, at: 1 },
    }
    const { UpdateSection } = await import('./SettingsDialog')
    withQuery(<UpdateSection />)
    await waitFor(() => expect(screen.getByTestId('install-summary')).toHaveTextContent('Downloading v0.5.0... 5.0 of 25.0 MB'))
    expect(screen.getByTestId('last-update')).toHaveTextContent('Last update: v0.3.1 to v0.4.0')
  })
})
