import { createTheme } from '@mui/material/styles'
import { tokens } from './tokens'

export { tokens, resultColor, deltaColor } from './tokens'
export { chart, tooltipStyle } from './chart'

// The MUI theme is derived entirely from the Midnight tokens.
export const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: { main: tokens.accent },
    error: { main: tokens.loss },
    success: { main: tokens.gain },
    warning: { main: tokens.warn },
    background: { default: tokens.bg.page, paper: tokens.bg.card },
    text: { primary: tokens.text.primary, secondary: tokens.text.secondary, disabled: tokens.text.muted },
    divider: tokens.border,
    action: { hover: tokens.bg.raised, selected: tokens.bg.raised },
  },
  typography: {
    fontFamily: tokens.font.sans,
    fontSize: 13,
    h6: { fontWeight: 500 },
    subtitle2: { fontWeight: 500 },
  },
  shape: { borderRadius: tokens.radius.control },
  components: {
    MuiCssBaseline: {
      styleOverrides: { body: { scrollbarColor: `${tokens.borderStrong} transparent`, backgroundColor: tokens.bg.page } },
    },
    MuiPaper: {
      styleOverrides: { root: { backgroundImage: 'none', backgroundColor: tokens.bg.card } },
    },
    MuiPopover: {
      styleOverrides: { paper: { border: `1px solid ${tokens.borderStrong}`, backgroundColor: tokens.bg.raised } },
    },
    MuiMenu: {
      styleOverrides: { paper: { border: `1px solid ${tokens.borderStrong}`, backgroundColor: tokens.bg.raised } },
    },
    MuiTableCell: {
      styleOverrides: {
        root: { borderColor: tokens.border },
        head: { color: tokens.text.muted, fontWeight: 500 },
        sizeSmall: { padding: '5px 10px' },
      },
    },
    MuiTab: { styleOverrides: { root: { textTransform: 'none', minHeight: 40 } } },
    MuiTabs: { styleOverrides: { root: { minHeight: 40 } } },
    MuiChip: {
      styleOverrides: {
        root: { borderColor: tokens.borderStrong, color: tokens.text.primary },
      },
    },
    MuiDialog: {
      styleOverrides: { paper: { border: `1px solid ${tokens.borderStrong}` } },
    },
  },
})
