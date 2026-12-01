import { createTheme } from '@mui/material/styles'

// Dark, dense look close to LPP6.
export const colors = {
  rail: '#1b1b1b',
  panel: '#2a2a2a',
  card: '#1f1f1f',
  bg: '#141414',
  win: '#3fa7ff',
  lose: '#ff5d5d',
  draw: '#a0a0a0',
  positive: '#2ee6a8',
  negative: '#ff5d5d',
  accent: '#3fa7ff',
  modern: '#c38bff',
  classic: '#8a6cff',
  muted: '#9a9a9a',
}

export const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: { main: colors.accent },
    error: { main: colors.lose },
    success: { main: colors.positive },
    background: { default: colors.bg, paper: colors.card },
    divider: '#333',
  },
  typography: {
    fontFamily: '"Noto Sans JP", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    fontSize: 13,
  },
  shape: { borderRadius: 4 },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: { scrollbarColor: '#555 transparent' },
      },
    },
    MuiTableCell: { styleOverrides: { root: { borderColor: '#2c2c2c' }, sizeSmall: { padding: '4px 8px' } } },
    MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' } } },
  },
})
