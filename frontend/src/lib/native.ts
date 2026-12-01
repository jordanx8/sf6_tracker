// Bridge to the pywebview desktop window (absent in a normal browser / dev server).

interface NativeApi {
  pick_folder?: () => Promise<string | null>
  open_url?: (url: string) => Promise<boolean>
}

declare global {
  interface Window {
    pywebview?: { api?: NativeApi }
  }
}

export function hasNativeBridge(): boolean {
  return typeof window !== 'undefined' && !!window.pywebview?.api?.pick_folder
}

export async function pickFolder(): Promise<string | null> {
  return (await window.pywebview?.api?.pick_folder?.()) ?? null
}

/** Only GitHub pages may be opened (mirrors desktop.is_allowed_url). */
export function isAllowedUrl(url: string): boolean {
  return url.startsWith('https://github.com/') && !/\s/.test(url)
}

/** Open a GitHub page in the system browser (desktop) or a new tab (dev). */
export async function openExternal(url: string): Promise<void> {
  if (!isAllowedUrl(url)) return
  if (window.pywebview?.api?.open_url) {
    await window.pywebview.api.open_url(url)
  } else {
    window.open(url, '_blank', 'noopener')
  }
}
