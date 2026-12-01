// Bridge to the pywebview desktop window (absent in a normal browser / dev server).

interface NativeApi {
  pick_folder?: () => Promise<string | null>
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
