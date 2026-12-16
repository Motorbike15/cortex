import { expect, test } from 'claude-code/testing'

import { EMPTY, reduce } from './model'
import type { Snapshot } from './model'
import { esc, idleSvg, liveSvg, SCENES } from './scenes'

const LIMIT = 131072
const NOW = 1_797_380_000_000

const busy = (): Snapshot => {
  let s = EMPTY
  for (let i = 0; i < 5000; i++) {
    s = reduce(s, { kind: 'toolStart', id: `c${i}`, tool: ['Read', 'Edit', 'Bash', 'Grep'][i % 4] ?? 'Read', target: `/very/long/path/to/some/file/number-${i % 1000}.tsx`, isEdit: i % 4 === 1, isRead: i % 4 !== 1, at: i })
    s = reduce(s, { kind: 'agentSpawn', id: `a${i}`, type: 'general-purpose', description: 'a long description of work', at: i })
  }
  return reduce(s, { kind: 'usage', usage: { contextPct: 88, costUsd: 12.5, ratePct: 40 } })
}

const isWhole = (svg: string) => {
  expect(svg.startsWith('<svg')).toBe(true)
  expect(svg.endsWith('</svg>')).toBe(true)
  expect(svg.length).toBeLessThan(LIMIT)
}

test('there are four idle scenes', async () => {
  expect([...SCENES]).toEqual(['vortex', 'constellation', 'city', 'signal'])
})

test('every scene is one whole svg under the limit, empty or busy, narrow or wide', async () => {
  for (const s of [EMPTY, busy()]) {
    for (const width of [200, 320, 640, 1400]) {
      for (let i = 0; i < SCENES.length; i++) isWhole(idleSvg(i, s, NOW, width))
      isWhole(liveSvg(s, NOW, width))
    }
  }
})

test('names are escaped in every scene', async () => {
  const s = reduce(EMPTY, { kind: 'toolStart', id: 'x', tool: 'Edit', target: 'C:\\w\\b<&>"x.ts', isEdit: true, isRead: false, at: 1 })
  for (const svg of [liveSvg(s, NOW, 640), ...SCENES.map((_, i) => idleSvg(i, s, NOW, 640))]) {
    expect(svg.includes('b<&>')).toBe(false)
  }
  expect(liveSvg(s, NOW, 640)).toContain('b&lt;&amp;&gt;&quot;x.ts')
  expect(esc(`<a & "b" 'c'>`)).toBe('&lt;a &amp; &quot;b&quot; &#39;c&#39;&gt;')
})

test('the live scene names the running call', async () => {
  const s = reduce(EMPTY, { kind: 'toolStart', id: 'e', tool: 'Edit', target: '/src/app.ts', isEdit: true, isRead: false, at: 1 })
  const svg = liveSvg(s, NOW, 640)
  expect(svg).toContain('EDIT')
  expect(svg).toContain('app.ts')
})

test('the same moment draws the same picture', async () => {
  expect(idleSvg(0, EMPTY, NOW, 640)).toBe(idleSvg(0, EMPTY, NOW, 640))
})

test('motion continues across redraws through negative delays', async () => {
  expect(idleSvg(0, EMPTY, NOW, 640)).toMatch(/animation-delay:-\d+ms/)
})

test('control characters never reach the svg', async () => {
  const s = reduce(EMPTY, { kind: 'toolStart', id: 'x', tool: 'Bash', target: 'echo \u001b[31m red\u0000', isEdit: false, isRead: false, at: 1 })
  for (const svg of [liveSvg(s, NOW, 640), ...SCENES.map((_, i) => idleSvg(i, s, NOW, 640))]) {
    expect(svg.includes('\u001b')).toBe(false)
    expect(svg.includes('\u0000')).toBe(false)
  }
  expect(esc('a\u001bb\u0000c')).toBe('abc')
})

test('thinking the model keeps hidden reads as hidden, not 0 ch', async () => {
  const s = reduce(reduce(EMPTY, { kind: 'turnStart', at: 1 }), { kind: 'chunk', chunk: 'thinking', chars: 0, at: 2 })
  const svg = liveSvg(s, 3, 640)
  expect(svg).toContain('hidden')
})
