import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

type On = Parameters<TestBody>[1]
type Dollar = Parameters<TestBody>[0]

const PANE = {
  plugin: 'cortex',
  component: 'Pane',
  requestId: 'cortex',
  props: { title: 'Cortex', isFocused: false, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const

const beside = (maxColumns: number) =>
  ({
    plugin: 'cortex',
    component: 'BesidePrompt',
    requestId: 'beside',
    surface: 'terminal',
    props: { maxColumns, maxRows: 4, isWorking: true, view: {} },
  }) as never

const run = ($: Dollar, args: string) =>
  $.command.run({ command: 'cortex', args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } })

const engine = (on: On, ownStore = false) => {
  const clock = mock.clock(on)
  if (!ownStore) mock.store(on)
  on('command.register', () => ({ value: { command: 'cortex' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.machine', () => ({ value: { sysname: 'Linux', release: '6', machine: 'x86_64', packageManagers: [], runtimes: ['node'] } }))
  on('process.run', () => ({ value: { exitCode: 0, stdout: '', stderr: '' } }) as never)
  return clock
}

const start = ($: Dollar) => $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

test('the orb beside the prompt shows the running tool when there is room and nothing when there is not', async ($, on) => {
  const clock = engine(on)
  let release: () => void = () => undefined
  const gate = new Promise<void>(r => { release = r })
  on('tool.call', async () => (await gate, { result: {} }))
  await start($)
  const call = $.tool.call({ tool: 'Bash', command: 'npm test' })
  await clock.settle()

  const wide = await $.ui.mount(beside(24))
  const orb = await wide.find({ type: 'Client' })
  expect(orb?.props.module).toMatch(/orb-client\.tsx$/)
  expect(orb?.props.props).toMatchObject({ status: 'tool', label: 'Bash' })
  await wide.unmount()

  const narrow = await $.ui.mount(beside(3))
  expect(await narrow.find({ type: 'Client' })).toBeUndefined()
  await narrow.unmount()

  release()
  await call
})

test('the pane on the terminal draws a Client scene and no Svg', async ($, on) => {
  engine(on)
  await start($)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  const client = await ui.find({ type: 'Client' })
  expect(client?.props.module).toMatch(/term\.tsx$/)
  expect(await ui.findAll({ type: 'Svg' })).toHaveLength(0)
  const p = client?.props.props as { mode: string; scene: string }
  expect(['idle', 'live']).toContain(p.mode)
  expect(['vortex', 'constellation', 'city', 'signal']).toContain(p.scene)
  await ui.unmount()
})

const urlThenHang = (on: On) => {
  let n = 0
  on('process.read', () => (n++ ? new Promise(() => undefined) : { value: { stream: 'stdout', text: 'CORTEX_URL http://127.0.0.1:7777/\n' } }) as never)
}

const serve = (on: On) => {
  const opens: unknown[] = []
  const closes: unknown[] = []
  on('process.open', () => (opens.push(1), { value: { token: `tok${opens.length}` } }) as never)
  on('process.close', (_, e) => (closes.push(e), { value: {} }) as never)
  return { opens, closes }
}

test('two concurrent browser commands spawn one server', async ($, on) => {
  const clock = engine(on)
  const { opens } = serve(on)
  urlThenHang(on)
  on('process.send', () => ({ value: {} }) as never)
  await start($)
  const [a, b] = await Promise.all([run($, 'browser'), run($, 'browser')])
  await clock.settle()
  expect(opens).toHaveLength(1)
  expect(JSON.stringify(a)).toContain('http://127.0.0.1:7777/')
  expect(JSON.stringify(b)).toContain('http://127.0.0.1:7777/')
  await run($, 'browser stop')
})

test('browser mode gives up after ten seconds without a URL and closes the process', async ($, on) => {
  const clock = engine(on)
  const { closes } = serve(on)
  on('process.read', () => new Promise(() => undefined) as never)
  await start($)
  const pending = run($, 'browser')
  await clock.settle()
  await clock.advance(10_001)
  const ran = await pending
  expect(JSON.stringify(ran)).toContain('Cortex browser server did not start.')
  expect(closes).toHaveLength(1)
})

test('a failed send after start closes that token and the pane button returns to Browser mode', async ($, on) => {
  const clock = engine(on)
  const { closes } = serve(on)
  const tokens: unknown[] = []
  let seen = 0
  on('process.read', (_, e) => (tokens.push((e as { token: unknown }).token), seen++ ? new Promise(() => undefined) : { value: { stream: 'stdout', text: 'CORTEX_URL http://127.0.0.1:7777/\n' } }) as never)
  on('process.send', () => {
    throw new Error('pipe closed')
  })
  await start($)
  await run($, 'browser')
  await clock.settle()
  expect(closes.map(c => (c as { token: unknown }).token)).toEqual([tokens[0]])
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ type: 'Button' }))?.props.label).toBe('Browser mode')
  await ui.unmount()
})

test('a saved theme is applied at session start and theme off clears it and stores false', async ($, on) => {
  engine(on, true)
  on('store.get', () => ({ value: true }) as never)
  const sets: unknown[] = []
  let cleared = 0
  const ok = { isDrawn: true, requestId: 'r' } as const
  on('theme.set', (_, e) => (sets.push(e), { value: ok }))
  on('theme.clear', () => (cleared++, { value: ok }))
  const writes: unknown[] = []
  on('store.set', (_, e) => (writes.push(e.value), { value: undefined } as never))
  await start($)
  expect(sets).toHaveLength(1)
  await run($, 'theme off')
  expect(cleared).toBe(1)
  expect(writes).toEqual([false])
})

test('a browser child that exits returns the pane button to Browser mode', async ($, on) => {
  const clock = engine(on)
  serve(on)
  let reads = 0
  let finish: (v: unknown) => void = () => undefined
  on('process.read', () => {
    reads++
    if (reads === 1) return { value: { stream: 'stdout', text: 'CORTEX_URL http://127.0.0.1:7777/\n' } } as never
    return new Promise(resolve => { finish = resolve }) as never
  })
  on('process.send', () => ({ value: {} }) as never)
  await start($)
  await run($, 'browser')
  await clock.settle()
  const live = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await live.find({ type: 'Button' }))?.props.label).toBe('Open browser view')
  await live.unmount()
  finish({ value: { exit: { code: 1 } } })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ type: 'Button' }))?.props.label).toBe('Browser mode')
  await ui.unmount()
})

test('the browser link text is the short host and href stays the full URL', async ($, on) => {
  const clock = engine(on)
  serve(on)
  urlThenHang(on)
  on('process.send', () => ({ value: {} }) as never)
  await start($)
  await run($, 'browser')
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  const link = await ui.find({ type: 'Link' })
  expect(link?.props.href).toBe('http://127.0.0.1:7777/')
  expect(link?.text?.replace('http://127.0.0.1:7777/', '')).toBe('127.0.0.1:7777')
  await ui.unmount()
  await run($, 'browser stop')
})

test('on the desktop the browser host is plain text, since the desktop refuses local links', async ($, on) => {
  const clock = engine(on)
  serve(on)
  urlThenHang(on)
  on('process.send', () => ({ value: {} }) as never)
  await start($)
  await run($, 'browser')
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Link' })).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: /127\.0\.0\.1:7777/ }))?.text).toContain('127.0.0.1:7777')
  await ui.unmount()
  await run($, 'browser stop')
})
