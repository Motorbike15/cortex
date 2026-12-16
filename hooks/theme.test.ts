import { expect, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

import { checkColors } from './make-colors.js'
import { CORTEX_THEME } from './theme'

const hex = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
const lum = (c: string) => {
  const [r = 0, g = 0, b = 0] = hex(c)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

const run = ($: Parameters<TestBody>[0], args: string) =>
  $.command.run({ command: 'cortex', args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } })

test('theme on sends CORTEX_THEME, theme off clears', async ($, on) => {
  const sent: unknown[] = []
  let cleared = 0
  const result = { isDrawn: true, requestId: 'r' } as const
  on('theme.set', (_, e) => {
    sent.push(e)
    return { value: result }
  })
  on('theme.clear', () => {
    cleared++
    return { value: result }
  })
  await run($, 'theme on')
  expect(sent).toEqual([CORTEX_THEME])
  await run($, 'theme off')
  expect(cleared).toBe(1)
})

test('colors use only known names', () => {
  expect(checkColors(CORTEX_THEME.colors).filter(l => l.startsWith("Desktop won't paint"))).toEqual([])
})

test('theme is dark only', () => {
  expect(CORTEX_THEME.overrideColorScheme).toBe('dark')
})

test('text contrast on surfaces', () => {
  const bg = '#04060a'
  expect(ratio('#e6f4ff', bg)).toBeGreaterThanOrEqual(7)
  expect(ratio('#8fa3b5', bg)).toBeGreaterThanOrEqual(4.5)
  expect(ratio('#8fa3b5', '#0c1219')).toBeGreaterThanOrEqual(4.5)
  for (const c of ['#7ad7ff', '#ff8a4c', '#5dffa8', '#ff5470']) expect(ratio(c, bg)).toBeGreaterThanOrEqual(4.5)
})
