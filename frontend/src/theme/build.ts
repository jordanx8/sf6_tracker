import { createTheme, type Theme } from '@mui/material/styles'
import type { Palette } from './tokens'

/** The MUI theme for a palette, derived entirely from the Versus tokens. */
export function buildTheme(p: Palette): Theme {
  return createTheme({
    palette: {
      mode: p.mode === 'day' ? 'light' : 'dark',
      primary: { main: p.accent },
      error: { main: p.loss },
      success: { main: p.gain },
      warning: { main: p.warn },
      background: { default: p.bg.page, paper: p.bg.card },
      text: { primary: p.text.primary, secondary: p.text.secondary, disabled: p.text.muted },
      divider: p.border,
      action: { hover: p.bg.raised, selected: p.bg.raised },
    },
    typography: {
      fontFamily: p.font.sans,
      fontSize: 13,
      h6: { fontWeight: 500 },
      subtitle2: { fontWeight: 500 },
    },
    shape: { borderRadius: p.radius.control },
    components: {
      MuiCssBaseline: {
        styleOverrides: { body: { scrollbarColor: `${p.borderStrong} transparent`, backgroundColor: p.bg.page } },
      },
      MuiPaper: {
        styleOverrides: { root: { backgroundImage: 'none', backgroundColor: p.bg.card } },
      },
      MuiPopover: {
        styleOverrides: { paper: { border: `1px solid ${p.borderStrong}`, backgroundColor: p.bg.raised } },
      },
      MuiMenu: {
        styleOverrides: { paper: { border: `1px solid ${p.borderStrong}`, backgroundColor: p.bg.raised } },
      },
      MuiTableCell: {
        styleOverrides: {
          root: { borderColor: p.border },
          head: { color: p.text.muted, fontWeight: 500 },
          sizeSmall: { padding: '5px 10px' },
        },
      },
      MuiTab: { styleOverrides: { root: { textTransform: 'none', minHeight: 40 } } },
      MuiTabs: { styleOverrides: { root: { minHeight: 40 } } },
      MuiChip: {
        styleOverrides: {
          root: { borderColor: p.borderStrong, color: p.text.primary },
        },
      },
      MuiDialog: {
        styleOverrides: { paper: { border: `1px solid ${p.borderStrong}` } },
      },
    },
  })
}
