import { expect, test } from 'claude-code/testing'

import { orbFrame } from './orb'
import type { OrbProps } from './orb'

const STATUSES = ['idle', 'thinking', 'writing', 'tool'] as const
const mk = (status: OrbProps['status'], label = 'Thinking'): OrbProps => ({ status, label, color: '#ff8800', calls: 3 })
const changed = (a: string[], b: string[]) => {
  let n = 0
  for (let r = 0; r < a.length; r++) {
    const x = [...(a[r] ?? '')]
    const y = [...(b[r] ?? '')]
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) n++
  }
  return n
}

test('exact rows and width for every status and size', async () => {
  for (const s of STATUSES) {
    for (const cols of [6, 12, 24]) {
      for (const t of [0, 1, 13]) {
        const out = orbFrame(mk(s), t, cols)
        expect(out.length).toBe(2)
        for (const line of out) expect([...line].length).toBe(cols)
      }
    }
  }
})

test('consecutive frames differ and are deterministic', async () => {
  for (const s of STATUSES) {
    const a = orbFrame(mk(s), 4, 12)
    expect(a).toEqual(orbFrame(mk(s), 4, 12))
    expect(changed(a, orbFrame(mk(s), 5, 12)) > 0).toBe(true)
  }
})

test('label is truncated with an ellipsis at cols 8', async () => {
  const out = orbFrame(mk('thinking', 'Reading files'), 0, 8)
  expect(out[0]?.endsWith('…')).toBe(true)
  expect(out[0]?.includes('Reading')).toBe(false)
  const wide = orbFrame(mk('thinking', 'Reading files'), 0, 24)
  expect(wide[0]?.includes('Reading files')).toBe(true)
})

test('thinking moves more than idle', async () => {
  let think = 0
  let idle = 0
  for (let t = 0; t < 20; t++) {
    think += changed(orbFrame(mk('thinking'), t, 12), orbFrame(mk('thinking'), t + 1, 12))
    idle += changed(orbFrame(mk('idle'), t, 12), orbFrame(mk('idle'), t + 1, 12))
  }
  expect(think > idle).toBe(true)
})
