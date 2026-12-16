import { expect, test } from 'claude-code/testing'

import { baseName, describeTool, EMPTY, isIdle, reduce, shortTarget } from './model'
import type { Ev, Snapshot } from './model'

const run = (events: Ev[], from: Snapshot = EMPTY): Snapshot =>
  events.reduce(reduce, from)

test('a tool call runs, then ends, and is counted', async () => {
  const during = run([
    { kind: 'turnStart', at: 1 },
    { kind: 'toolStart', id: 't1', tool: 'Read', target: '/x/app.ts', isEdit: false, isRead: true, at: 2 },
  ])
  expect(during.status).toBe('tool')
  expect(during.calls).toHaveLength(1)
  expect(during.calls[0]?.endedAt).toBeUndefined()
  expect(during.files).toHaveLength(1)
  expect(during.files[0]).toMatchObject({ path: '/x/app.ts', name: 'app.ts', reads: 1, edits: 0 })

  const after = reduce(during, { kind: 'toolEnd', id: 't1', isError: false, at: 3 })
  expect(after.calls).toHaveLength(1)
  expect(after.calls[0]?.endedAt).toBe(3)
  expect(after.toolCounts.Read).toBe(1)
  expect(after.totalCalls).toBe(1)
})

test('an edit counts against the file as an edit', async () => {
  const s = run([
    { kind: 'toolStart', id: 'e1', tool: 'Edit', target: 'C:\\a\\b.ts', isEdit: true, isRead: false, at: 1 },
  ])
  expect(s.files).toHaveLength(1)
  expect(s.files[0]).toMatchObject({ name: 'b.ts', edits: 1, reads: 0 })
})

test('thinking and writing chunks set the status and add their size', async () => {
  const thinking = run([{ kind: 'chunk', chunk: 'thinking', chars: 40, at: 1, model: 'opus' }])
  expect(thinking.status).toBe('thinking')
  expect(thinking.thinkingChars).toBe(40)
  expect(thinking.model).toBe('opus')

  const writing = reduce(thinking, { kind: 'chunk', chunk: 'text', chars: 7, at: 2 })
  expect(writing.status).toBe('writing')
  expect(writing.textChars).toBe(7)
})

test('a new turn counts up and clears the per-turn sizes', async () => {
  const s = run([
    { kind: 'chunk', chunk: 'thinking', chars: 40, at: 1 },
    { kind: 'turnStart', at: 5 },
  ])
  expect(s.turn).toBe(1)
  expect(s.turnStartedAt).toBe(5)
  expect(s.thinkingChars).toBe(0)
})

test('an ended or aborted turn goes idle and closes open calls', async () => {
  const s = run([
    { kind: 'turnStart', at: 1 },
    { kind: 'toolStart', id: 'b1', tool: 'Bash', target: 'sleep 9', isEdit: false, isRead: false, at: 2 },
    { kind: 'agentSpawn', id: 'a1', type: 'Explore', description: 'look', at: 2 },
    { kind: 'turnEnd', at: 4 },
  ])
  expect(s.status).toBe('idle')
  expect(s.calls).toHaveLength(1)
  expect(s.agents).toHaveLength(1)
  expect(s.calls[0]?.endedAt).toBe(4)
  expect(s.agents[0]?.endedAt).toBe(4)
})

test('a subagent ends when its Agent call ends', async () => {
  const s = run([
    { kind: 'toolStart', id: 'a1', tool: 'Agent', target: 'look', isEdit: false, isRead: false, at: 1 },
    { kind: 'agentSpawn', id: 'a1', type: 'Explore', description: 'look', at: 1 },
    { kind: 'toolEnd', id: 'a1', isError: false, at: 6 },
  ])
  expect(s.agents).toHaveLength(1)
  expect(s.agents[0]).toMatchObject({ type: 'Explore', endedAt: 6 })
})

test('a long session keeps its caps', async () => {
  let s = EMPTY
  for (let i = 0; i < 5000; i++) {
    s = reduce(s, { kind: 'toolStart', id: `c${i}`, tool: 'Read', target: `/f/${i % 1000}.ts`, isEdit: false, isRead: true, at: i })
    s = reduce(s, { kind: 'agentSpawn', id: `a${i}`, type: 'x', description: 'y', at: i })
  }
  expect(s.calls).toHaveLength(100)
  expect(s.files).toHaveLength(40)
  expect(s.agents).toHaveLength(20)
  expect(s.totalCalls).toBe(5000)
  expect(s.files[0]?.name).toBe('999.ts')
})

test('usage replaces the figures it carries', async () => {
  const s = reduce(EMPTY, { kind: 'usage', usage: { contextPct: 41, costUsd: 0.12 } })
  expect(s.usage).toEqual({ contextPct: 41, costUsd: 0.12 })
})

test('describeTool names each tool by what it touches', async () => {
  expect(describeTool('Edit', { file_path: 'C:\\a\\b<&>.ts' })).toEqual({ target: 'C:\\a\\b<&>.ts', isEdit: true, isRead: false })
  expect(describeTool('Read', { file_path: '/r.ts' }).isRead).toBe(true)
  expect(describeTool('Bash', { command: 'npm test' }).target).toBe('npm test')
  expect(describeTool('Grep', { pattern: 'TODO' })).toEqual({ target: 'TODO', isEdit: false, isRead: false })
  expect(describeTool('Glob', { pattern: '**/*.ts' })).toEqual({ target: '**/*.ts', isEdit: false, isRead: false })
  expect(describeTool('Grep', { pattern: 'x', path: '/src' }).isRead).toBe(true)
  expect(describeTool('WebFetch', { url: 'https://x.dev' }).target).toBe('https://x.dev')
  expect(describeTool('Agent', { description: 'find it' }).target).toBe('find it')
  expect(describeTool('Mystery', { anything: 1 }).target).toBe('')
})

test('baseName takes the last part on either separator', async () => {
  expect(baseName('C:\\a\\b<&>.ts')).toBe('b<&>.ts')
  expect(baseName('/x/y/z.md')).toBe('z.md')
  expect(baseName('plain')).toBe('plain')
  expect(baseName('/dir/')).toBe('dir')
})

test('idle only once quiet for ten seconds', async () => {
  const quiet = { ...EMPTY, status: 'idle' as const, lastEventAt: 1000 }
  expect(isIdle(quiet, 11001)).toBe(true)
  expect(isIdle(quiet, 10000)).toBe(false)
  expect(isIdle({ ...quiet, status: 'tool' }, 99999)).toBe(false)
})

test('a long target is capped at 200 chars', async () => {
  expect(describeTool('Bash', { command: 'x'.repeat(5000) }).target.length).toBeLessThanOrEqual(200)
})

test('a pattern-only search adds no file node', async () => {
  const d = describeTool('Grep', { pattern: 'TODO' })
  const s = run([{ kind: 'toolStart', id: 'g', tool: 'Grep', target: d.target, isEdit: d.isEdit, isRead: d.isRead, at: 1 }])
  expect(s.files).toHaveLength(0)
})

test('shortTarget shortens only bare paths', async () => {
  expect(shortTarget('git commit -m "a/b"')).toBe('git commit -m "a/b"')
  expect(shortTarget('/x/y/app.ts')).toBe('app.ts')
  expect(shortTarget('https://a.com/b')).toBe('https://a.com/b')
})

test('a background call after the turn ended leaves status idle', async () => {
  const s = run([
    { kind: 'turnStart', at: 1 },
    { kind: 'turnEnd', at: 2 },
    { kind: 'toolStart', id: 'bg', tool: 'Agent', target: 'x', isEdit: false, isRead: false, at: 3 },
    { kind: 'toolEnd', id: 'bg', isError: false, at: 4 },
  ])
  expect(s.status).toBe('idle')
})

test('an MCP tool is named by its own tool name', async () => {
  const s = run([{ kind: 'toolStart', id: 't1', tool: 'mcp__computer-use__screenshot', target: '', isEdit: false, isRead: false, at: 1 }])
  expect(s.calls).toHaveLength(1)
  expect(s.calls[0]?.tool).toBe('screenshot')
  expect(s.toolCounts).toEqual({ screenshot: 1 })
})
