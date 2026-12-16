import { expect, test } from 'claude-code/testing'

import { frame, makeCanvas, plot, rows as canvasRows } from './braille'
import type { TermProps } from './braille'

const base: TermProps = { mode: 'live', scene: 'vortex', status: 'EDIT app.ts', intensity: 0.5, accent: '#ff8800', labels: ['app.ts', 'model.ts', 'a.md', 'b.json'] }
const SCENES = ['vortex', 'constellation', 'city', 'signal'] as const
const SIZES: [number, number][] = [[20, 6], [60, 14], [120, 30]]
const cases = (): TermProps[] => [{ ...base, mode: 'live' }, ...SCENES.map(scene => ({ ...base, mode: 'idle' as const, scene }))]
const dots = (lines: string[]) => {
  let n = 0
  for (const ch of lines.join('')) {
    const c = ch.codePointAt(0) ?? 0
    if (c >= 0x2800 && c <= 0x28ff) for (let v = c - 0x2800; v; v >>= 1) n += v & 1
  }
  return n
}

test('every scene returns exact dimensions', async () => {
  for (const p of cases()) {
    for (const [c, r] of SIZES) {
      for (const t of [0, 7]) {
        const out = frame(p, t, c, r)
        expect(out.length).toBe(r)
        for (const line of out) expect([...line].length).toBe(c)
      }
    }
  }
})

test('deterministic and animated', async () => {
  for (const p of cases()) {
    const a = frame(p, 5, 60, 14).join('\n')
    expect(frame(p, 5, 60, 14).join('\n')).toBe(a)
    expect(frame(p, 6, 60, 14).join('\n') === a).toBe(false)
    expect(frame(p, 6, 20, 6).join('\n') === frame(p, 5, 20, 6).join('\n')).toBe(false)
  }
})

test('plot out of bounds is ignored', async () => {
  const c = makeCanvas(4, 2)
  plot(c, -1, 0)
  plot(c, 0, -3)
  plot(c, 8, 0)
  plot(c, 0, 8)
  plot(c, NaN, 1)
  expect(dots(canvasRows(c))).toBe(0)
  plot(c, 7, 7)
  expect(dots(canvasRows(c))).toBe(1)
})

test('labels and status appear in live mode', async () => {
  const out = frame({ ...base, mode: 'live' }, 3, 60, 14)
  expect(out[0]?.startsWith('EDIT app.ts')).toBe(true)
  const all = out.join('\n')
  for (const l of base.labels) expect(all.includes(l)).toBe(true)
})

test('intensity adds dots in live mode', async () => {
  const lo = dots(frame({ ...base, intensity: 0 }, 4, 60, 14))
  const hi = dots(frame({ ...base, intensity: 1 }, 4, 60, 14))
  expect(hi > lo).toBe(true)
})
