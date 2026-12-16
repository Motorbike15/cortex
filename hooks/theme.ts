import type { EngineInterface, ThemeSetArgs } from 'claude-code'

import { makeColors } from './make-colors.js'

const { theme } = makeColors({
  label: 'Cortex',
  only: 'dark',
  roles: { accent: '#7ad7ff', danger: '#ff5470', success: '#5dffa8', warning: '#ff8a4c', pro: '#b79bff' },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#04060a',
        'surface-1': '#080c12',
        'surface-2': '#0c1219',
        'surface-3': '#101822',
        'text-primary': '#e6f4ff',
        'text-secondary': '#b4c6d6',
        'text-muted': '#8fa3b5',
      },
    },
    git: { added: '#5dffa8', removed: '#ff5470', modified: '#ff8a4c' },
  },
})

export const CORTEX_THEME: ThemeSetArgs = {
  colors: theme,
  overrideColorScheme: 'dark',
  backdrop: { gradient: { stops: ['surface-0', 'surface-1'] } },
  style: {
    Text: { fontFamily: ['mono'] },
    ToolUse: { fontFamily: ['mono'], backgroundColor: '#0c1219', radius: 4, paddingX: 8, borderColor: '#17303f', borderWidth: 1 },
  },
}

export async function applyTheme($: EngineInterface): Promise<void> {
  try {
    await $.theme.set(CORTEX_THEME)
  } catch (error) {
    $.ui.log(String(error))
    await $.theme.set({ colors: CORTEX_THEME.colors, overrideColorScheme: 'dark' })
  }
}

export async function clearTheme($: EngineInterface): Promise<void> {
  await $.theme.clear()
}
