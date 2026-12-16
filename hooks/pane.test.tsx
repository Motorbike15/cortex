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

const engine = (on: Parameters<TestBody>[1], runtimes: string[] = ['node']) => {
  mock.clock(on)
  on('command.register', () => ({ value: { command: 'cortex' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: {} }))
  on('session.machine', () => ({ value: { sysname: 'Linux', release: '6', machine: 'x86_64', packageManagers: [], runtimes } }))
}

test('the pane shows a tool call, with a scene only where svg draws', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Read', file_path: '/x/app.ts' })

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /Read.*app\.ts/ }))?.text).toMatch(/app\.ts/)
    const svgs = await ui.findAll({ type: 'Svg' })
    expect(svgs).toHaveLength(surface === 'desktop' ? 1 : 0)
    await ui.unmount()
  }
})

test('a value an earlier version stored draws the empty state', async ($, on) => {
  mock.clock(on)
  on('state.get', () => ({ value: { value: { calls: 'old' }, version: 1 } }))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: /No activity yet/ }))?.text).toMatch(/No activity yet/)
  await ui.unmount()
})

test('browser mode without node says so', async ($, on) => {
  engine(on, [])
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ran = await $.command.run({ command: 'cortex', args: 'browser', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } })
  expect(JSON.stringify(ran)).toContain('needs Node.js')
})

const BAND = { plugin: 'cortex', component: 'AbovePrompt', requestId: 'band', props: { hasSurvey: false, isCollapsed: false, isWorking: true, maxRows: 10, bodyColumns: 80, scroll: { offset: 0, bodyRows: 10 }, view: {} } } as const

test('the band above the prompt shows the running call, and nothing before any work', async ($, on) => {
  mock.clock(on)
  on('command.register', () => ({ value: { command: 'cortex' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  let during: string | undefined
  on('tool.call', async () => {
    const ui = await $.ui.mount({ ...BAND, surface: 'desktop' } as never)
    during = (await ui.find({ type: 'Text', text: /CORTEX/ }))?.text
    await ui.unmount()
    return { result: {} }
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const before = await $.ui.mount({ ...BAND, surface: 'desktop' } as never)
  expect(await before.find({ type: 'Text', text: /CORTEX/ })).toBeUndefined()
  await before.unmount()
  await $.tool.call({ tool: 'Bash', command: 'npm test' })
  expect(during).toMatch(/BASH npm test/)
})
