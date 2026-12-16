import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

const PANE = {
  plugin: 'cortex',
  component: 'Pane',
  requestId: 'cortex',
  props: {
    title: 'Cortex',
    isFocused: false,
    bodyColumns: 80,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

const USAGE = { context: { percent: 41, window: 200000 }, rateLimits: [{ kind: 'five_hour', percentUsed: 12 }], cost: { usd: 0.37 }, startedAt: 0 }
const ORIGIN = { plugin: 'test', tier: 'user' } as never

const engine = (on: Parameters<TestBody>[1]) => {
  const clock = mock.clock(on)
  mock.store(on)
  on('command.register', () => ({ value: { command: 'cortex' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: USAGE }) as never)
  return clock
}

const texts = async (ui: { findAll: (q: { type: 'Text' }) => Promise<{ text?: string }[]> }) =>
  (await ui.findAll({ type: 'Text' })).map(t => t.text).join('\n')

const START = { text: 'hi', turnId: 't1' }
const DONE = { answer: 'ok', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' } as never

test('a main turn start, stream and complete leaves the pane idle with usage figures', async ($, on) => {
  const seen: unknown[] = []
  engine(on)
  on('turn.start', (_, e) => (seen.push(e), { turnId: e.turnId }))
  on('turn.step', async function* () {
    yield { kind: 'thinking', index: 0, text: 'hmm' }
    yield { kind: 'text', index: 1, text: 'hello' }
    return { turnId: 't1', index: 0, answer: 'hello', toolUses: [], stopReason: 'end_turn', usage: null }
  })
  on('turn.complete', () => ({ text: 'ok' }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.turn.start(START)
  const stream = $.turn.step({ turnId: 't1', index: 0, model: 'opus', messageCount: 1 })
  const got: unknown[] = []
  for await (const c of stream) got.push(c)
  expect(got).toEqual([{ kind: 'thinking', index: 0, text: 'hmm' }, { kind: 'text', index: 1, text: 'hello' }])
  await $.turn.complete(DONE)
  expect(seen).toEqual([START])

  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    const all = await texts(ui)
    expect(all).toMatch(/CORTEX · IDLE/)
    expect(all).toContain('ctx 41%')
    expect(all).toContain('$0.37')
    expect(all).toContain('rate 12%')
    expect(all).toContain('opus')
    await ui.unmount()
  }
})

test('a subagent turn does not count or end the main turn', async ($, on) => {
  engine(on)
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: 'ok' }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.turn.start(START)
  await $.turn.start({ text: 'sub', turnId: 's1', agentId: 'a1' })
  await $.turn.complete({ ...(DONE as object), turnId: 's1', agentId: 'a1' } as never)

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  const all = await texts(ui)
  expect(all).toMatch(/CORTEX · (THINKING|WRITING|TOOL|WORKING|[A-Z]+)/)
  expect(all).not.toMatch(/CORTEX · IDLE/)
  expect(all).not.toContain('ctx 41%')
  await ui.unmount()
})

test('a subagent turn start does not bump the turn count', async ($, on) => {
  engine(on)
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.turn.start({ text: 'sub', turnId: 's1', agentId: 'a1' })
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await texts(ui)).toMatch(/No activity yet/)
  await ui.unmount()
})

test('an agent row shows while its Agent call runs and goes after', async ($, on) => {
  engine(on)
  on('agent.spawn', () => ({ model: 'haiku', agentId: 'a1' }))
  let release: () => void = () => undefined
  const gate = new Promise<void>(r => { release = r })
  on('tool.call', async () => (await gate, { result: {} }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const call = $.tool.call({ tool: 'Agent', tool_use_id: 'u1', description: 'look around' } as never)
  await $.agent.spawn({ tool_use_id: 'u1', prompt: 'p', description: 'look around', subagentType: 'Explore', provider: ORIGIN, parentModel: 'opus', background: false, fork: false })

  const running = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await texts(running)).toContain('↳ Explore: look around')
  await running.unmount()

  release()
  await call
  const after = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await texts(after)).not.toContain('↳ Explore')
  await after.unmount()
})

test('a denied tool call is drawn with a cross', async ($, on) => {
  engine(on)
  on('tool.call', () => ({ deny: 'no' }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Read', file_path: '/x/app.ts' })
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await texts(ui)).toMatch(/✗ Read app\.ts/)
  await ui.unmount()
})

test('hooks pass events and results on unchanged', async ($, on) => {
  engine(on)
  const calls: unknown[] = []
  const spawns: unknown[] = []
  on('tool.call', (_, e) => (calls.push(e), { result: { ok: 1 } }))
  on('agent.spawn', (_, e) => (spawns.push(e), { model: 'haiku', agentId: 'a1' }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const input = { tool: 'Read', file_path: '/x/app.ts', tool_use_id: 'u9' } as never
  const ran = await $.tool.call(input)
  expect(calls).toHaveLength(1)
  expect(calls[0]).toMatchObject(input as object)
  expect(ran).toMatchObject({ result: { ok: 1 } })

  const spawn = { tool_use_id: 'u2', prompt: 'p', description: 'd', subagentType: 'Explore', provider: ORIGIN, parentModel: 'opus', background: false, fork: false }
  const out = await $.agent.spawn(spawn)
  expect(spawns[0]).toMatchObject(spawn)
  expect(out).toMatchObject({ model: 'haiku', agentId: 'a1' })
})

test('a clear session end wipes the snapshot and passes the event on', async ($, on) => {
  engine(on)
  const ends: unknown[] = []
  on('tool.call', () => ({ result: {} }))
  on('session.end', (_, e) => (ends.push(e), { sessionId: 's1' }) as never)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Read', file_path: '/x/app.ts', tool_use_id: 'u1' })
  const before = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await texts(before)).toMatch(/✓ Read app\.ts/)
  await before.unmount()
  const end = { reason: 'clear', sessionId: 's1', resume: {} } as never
  await $.session.end(end)
  expect(ends[0]).toMatchObject(end as object)
  const after = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await texts(after)).toContain('No activity yet')
  await after.unmount()
})

test('an agent row shows the open tool call of that subagent', async ($, on) => {
  const clock = engine(on)
  on('agent.spawn', () => ({ model: 'haiku', agentId: 'a1' }))
  let release: () => void = () => undefined
  const gate = new Promise<void>(r => { release = r })
  on('tool.call', async () => (await gate, { result: {} }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const outer = $.tool.call({ tool: 'Agent', tool_use_id: 'u1', description: 'look around' } as never)
  await $.agent.spawn({ tool_use_id: 'u1', prompt: 'p', description: 'look around', subagentType: 'Explore', provider: ORIGIN, parentModel: 'opus', background: false, fork: false })
  const inner = $.tool.call({ tool: 'Read', file_path: '/x/app.ts', tool_use_id: 'u2', agentId: 'a1' } as never)
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await texts(ui)).toContain('↳ Explore: look around · Read app.ts')
  await ui.unmount()
  release()
  await inner
  await outer
})

test('the turn is marked idle before its end is passed on', async ($, on) => {
  engine(on)
  let band: unknown = 'unset'
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', async () => {
    const ui = await $.ui.mount({ plugin: 'cortex', component: 'AbovePrompt', requestId: 'band', surface: 'desktop', props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: 80, scroll: { offset: 0, bodyRows: 10 }, view: {} } } as never)
    band = await ui.find({ type: 'Text', text: /CORTEX/ })
    await ui.unmount()
    return { text: 'ok' }
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.turn.start(START)
  await $.turn.complete(DONE)
  expect(band).toBeUndefined()
})
