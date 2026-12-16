import { expect, test } from 'claude-code/testing'

import { EMPTY, reduce } from './model'
import type { Snapshot } from './model'
import { SCENES2, scene2Svg } from './scenes2'

const LIMIT = 131072
const NOW = 1_797_380_000_000

const busy = (): Snapshot => {
  let s = EMPTY
  for (let i = 0; i < 5000; i++) {
    s = reduce(s, { kind: 'toolStart', id: `c${i}`, tool: ['Read', 'Edit', 'Bash', 'Grep'][i % 4] ?? 'Read', target: `/very/long/path/to/some/file/number-${i % 1000}.tsx`, isEdit: i % 4 === 1, isRead: i % 4 !== 1, at: i })
    s = reduce(s, { kind: 'toolEnd', id: `c${i}`, isError: i % 17 === 0, at: i + 1 })
  }
  return reduce(s, { kind: 'usage', usage: { contextPct: 88, costUsd: 12.5, ratePct: 40 } })
}

const isWhole = (svg: string) => {
  expect(svg.startsWith('<svg')).toBe(true)
  expect(svg.endsWith('</svg>')).toBe(true)
  expect(svg.length).toBeLessThan(LIMIT)
}

test('there are three more idle scenes', async () => {
  expect([...SCENES2]).toEqual(['helix', 'radar', 'terrain'])
})

test('every scene is one whole svg under the limit, empty or busy, narrow or wide', async () => {
  for (const s of [EMPTY, busy()]) {
    for (const width of [320, 640, 1400]) {
      for (let i = 0; i < SCENES2.length; i++) isWhole(scene2Svg(i, s, NOW, width))
    }
  }
})

test('names are escaped in every scene', async () => {
  const s = reduce(EMPTY, { kind: 'toolStart', id: 'x', tool: 'Edit', target: 'C:\\w\\b<&>"x.ts', isEdit: true, isRead: false, at: NOW - 100 })
  for (let i = 0; i < SCENES2.length; i++) expect(scene2Svg(i, s, NOW, 640).includes('b<&>')).toBe(false)
  expect(scene2Svg(0, s, NOW, 640)).toContain('b&lt;&amp;&gt;&quot;x.ts')
  expect(scene2Svg(1, s, NOW, 640)).toContain('b&lt;&amp;&gt;&quot;x.ts')
})

test('the same moment draws the same picture', async () => {
  const s = busy()
  for (let i = 0; i < SCENES2.length; i++) expect(scene2Svg(i, s, NOW, 640)).toBe(scene2Svg(i, s, NOW, 640))
})

test('motion continues across redraws through negative delays', async () => {
  for (let i = 0; i < SCENES2.length; i++) expect(scene2Svg(i, EMPTY, NOW, 640)).toMatch(/animation-delay:-\d+ms/)
})

test('real figures appear', async () => {
  const s = busy()
  expect(scene2Svg(2, s, NOW, 640)).toContain('5,000')
  expect(scene2Svg(1, s, NOW, 640)).toContain('number-')
})

test('the index wraps', async () => {
  expect(scene2Svg(3, EMPTY, NOW, 640)).toBe(scene2Svg(0, EMPTY, NOW, 640))
})
