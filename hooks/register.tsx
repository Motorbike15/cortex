import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import { baseName, describeTool, EMPTY, isIdle, reduce, shortTarget } from './model'
import type { Ev, Snapshot } from './model'
import { idleSvg, liveSvg, SCENES } from './scenes'
import { scene2Svg, SCENES2 } from './scenes2'
import { applyTheme, clearTheme } from './theme'

const PANE = 'cortex'
const TITLE = 'Cortex'
const SCENE_MS = 25_000
const LIVE = '#7ad7ff'
const ACCENTS: Record<string, string> = { vortex: '#ff4fd8', constellation: '#ffb547', city: '#cfd8e3', signal: '#5dffa8' }
const NODE_MSG = 'Cortex browser mode needs Node.js on PATH (https://nodejs.org). The pane still works.'
const IDLE: readonly string[] = [...SCENES, ...SCENES2]
const snapAtom = atom({ plugin: 'cortex', key: 'snap' } as const, EMPTY, { shape: 'snap-1' })

type Child = Awaited<ReturnType<EngineInterface['process']['open']>>['token']

let snap: Snapshot | undefined
let isFlushPending = false
let isTicking = false
let browser: { token: Child; url: string } | undefined
let starting: Promise<string> | undefined

async function load($: EngineInterface) {
  if (snap) return snap
  const stored = await read($, snapAtom)
  snap ??= Array.isArray(stored.calls) ? stored : EMPTY
  return snap
}

async function stored($: EngineInterface): Promise<Snapshot> {
  const s = await read($, snapAtom)
  return Array.isArray(s.calls) ? s : EMPTY
}

async function stamp($: EngineInterface) {
  return $.clock.now().catch(() => Date.now())
}

function tick($: EngineInterface) {
  if (isTicking) return
  $.clock.every(5000, () => $.ui.invalidate('ui.render'))
  isTicking = true
}

async function drop($: EngineInterface, token: Child) {
  if (browser?.token === token) browser = undefined
  await $.process.close({ token }).catch(() => undefined)
}

async function commit($: EngineInterface) {
  if (!snap) return
  const now = snap
  await update($, snapAtom, () => now)
  if (browser) {
    const { token } = browser
    void $.process.send({ token, text: `${JSON.stringify(now)}\n` }).catch(() => drop($, token))
  }
}

async function apply($: EngineInterface, ev: Ev, isBatched = false) {
  try {
    await load($)
    snap = reduce(snap ?? EMPTY, ev)
    tick($)
    if (!isBatched) return await commit($)
    if (isFlushPending) return
    $.clock.after(250, () => {
      isFlushPending = false
      void commit($).catch(() => undefined)
    })
    isFlushPending = true
  } catch {
    return
  }
}

async function wait($: EngineInterface, ms: number) {
  return new Promise<undefined>(resolve => {
    $.clock.after(ms, () => resolve(undefined))
  })
}

async function openUrl($: EngineInterface, url: string) {
  const { sysname } = await $.session.machine()
  const argv = sysname === 'Windows_NT' ? ['cmd', '/c', 'start', '', url] : sysname === 'Darwin' ? ['open', url] : ['xdg-open', url]
  await $.process.run(argv).catch(() => undefined)
}

async function watch($: EngineInterface, token: Child) {
  for (;;) {
    const piece = await $.process.read({ token, as: 'text' }).catch(() => ({ exit: { code: -1 } }))
    if ('exit' in piece) break
  }
  if (browser?.token === token) browser = undefined
}

async function launch($: EngineInterface): Promise<string> {
  if (browser) {
    await openUrl($, browser.url)
    return `Cortex browser view: ${browser.url}`
  }
  const { runtimes } = await $.session.machine()
  if (!runtimes.includes('node')) return NODE_MSG
  const root = $.plugin.root
  const { token } = await $.process.open({ argv: ['node', `${root}/server/server.mjs`, `${root}/web`] })
  const deadline = (await stamp($)) + 10_000
  let out = ''
  for (let i = 0; i < 200; i++) {
    const left = deadline - (await stamp($))
    if (left <= 0) break
    const piece = await Promise.race([$.process.read({ token, as: 'text' }).catch(() => undefined), wait($, left)])
    if (!piece) break
    if ('exit' in piece) {
      const why = /CORTEX_ERROR (.+)/.exec(out)?.[1]
      return `Cortex browser server stopped early (code ${piece.exit.code})${why ? `: ${why}` : ''}.`
    }
    if ('text' in piece) out += piece.text
    const url = /CORTEX_URL (\S+)/.exec(out)?.[1]
    if (url) {
      browser = { token, url }
      void watch($, token)
      await commit($)
      await openUrl($, url)
      return `Cortex browser view: ${url}`
    }
  }
  await drop($, token)
  return 'Cortex browser server did not start.'
}

async function startBrowser($: EngineInterface): Promise<string> {
  starting ??= launch($).finally(() => {
    starting = undefined
  })
  return starting
}

async function stopBrowser($: EngineInterface): Promise<string> {
  if (!browser) return 'Cortex browser view is not running.'
  await drop($, browser.token)
  return 'Cortex browser view stopped.'
}

async function savedTheme($: EngineInterface) {
  try {
    return (await $.store.get('theme')) === true
  } catch {
    return false
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const ran = await next(e)
    await $.command.register({ name: 'cortex', description: 'Cortex live visualizer: open the pane, `browser` / `browser stop` for the full-screen view, `theme on` / `theme off`', argumentHint: '[browser|browser stop|theme on|theme off]' })
    await load($)
    if (await savedTheme($)) await applyTheme($)
    void $.ui.open({ id: PANE, title: TITLE }).catch(() => undefined)
    tick($)
    return ran
  })

  on('command.run', { command: 'cortex' }, async ($, e) => {
    const args = e.args.trim().toLowerCase().split(/\s+/).join(' ')
    if (args === 'browser') return { text: await startBrowser($) }
    if (args === 'browser stop') return { text: await stopBrowser($) }
    if (args === 'theme on') {
      await applyTheme($)
      await $.store.set('theme', true).catch(() => undefined)
      return { text: 'Cortex theme on. `/cortex theme off` restores yours.' }
    }
    if (args === 'theme off') {
      await clearTheme($)
      await $.store.set('theme', false).catch(() => undefined)
      return { text: 'Your theme is restored.' }
    }
    await $.ui.open({ id: PANE, title: TITLE })
    return { text: 'Cortex pane opened. `/cortex browser` opens the full-screen view, `/cortex theme on` the matching theme.' }
  })

  on('session.end', async ($, e, next) => {
    if (e.reason === 'clear') {
      snap = EMPTY
      await update($, snapAtom, () => EMPTY).catch(() => undefined)
    }
    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) await apply($, { kind: 'turnStart', at: await stamp($) })
    return next(e)
  })

  on('turn.step', async function* ($, e, next) {
    const stream = next(e)
    if (e.agentId !== undefined) return yield* stream
    for (;;) {
      const step = await stream.next()
      if (step.done) return step.value
      const chunk = step.value
      if (chunk.kind === 'thinking' || chunk.kind === 'text' || chunk.kind === 'tool') {
        const chars = chunk.kind === 'tool' ? 0 : chunk.text.length
        void apply($, { kind: 'chunk', chunk: chunk.kind, chars, at: Date.now(), model: e.model }, true)
      }
      yield chunk
    }
  })

  on('tool.call', async ($, e, next) => {
    const id = e.tool_use_id
    const { target, isEdit, isRead } = describeTool(e.tool, e as unknown as Record<string, unknown>)
    await apply($, { kind: 'toolStart', id, tool: e.tool, target, isEdit, isRead, agentId: e.agentId, at: await stamp($) })
    let isError = true
    try {
      const ran = await next(e)
      isError = ran.deny !== undefined || ran.isError === true
      return ran
    } finally {
      await apply($, { kind: 'toolEnd', id, isError, at: await stamp($) })
    }
  })

  on('agent.spawn', async ($, e, next) => {
    const ran = await next(e)
    await apply($, { kind: 'agentSpawn', id: e.tool_use_id, agentId: ran.agentId, type: e.subagentType, description: e.description, at: await stamp($) })
    return ran
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId !== undefined) return next(e)
    await apply($, { kind: 'turnEnd', at: await stamp($) })
    const ran = await next(e)
    const u = await $.session.usage().catch(() => undefined)
    if (u) {
      const rate = u.rateLimits.length ? Math.max(...u.rateLimits.map(r => r.percentUsed)) : undefined
      await apply($, { kind: 'usage', usage: { contextPct: u.context.percent, costUsd: u.cost?.usd, ratePct: rate } })
    }
    return ran
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const s = await stored($)
    const open = s.calls.filter(c => c.endedAt === undefined)
    const head = open[open.length - 1]
    if (!head && s.status === 'idle') return next(e)
    const { Box, Text } = $.ui.resolve(e)
    const doing = head ? `${head.tool.toUpperCase()} ${shortTarget(head.target)}`.trim() : s.status.toUpperCase()
    const edits = s.files.filter(f => f.edits > 0).length
    const line = `◢ CORTEX ▸ ${doing} · ${s.totalCalls} calls · ${edits} edited${open.length > 1 ? ` · ${open.length} running` : ''}`
    return (
      <Box>
        <Text color={LIVE}>{line.slice(0, Math.max(10, e.props.bodyColumns))}</Text>
      </Box>
    )
  })

  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    const max = typeof e.props.maxColumns === 'number' ? e.props.maxColumns : 0
    const ui = $.ui.resolve(e)
    if (max < 6 || !('Client' in ui)) return next(e)
    const { Client } = ui
    const s = await stored($)
    const open = s.calls.filter(c => c.endedAt === undefined)
    const head = open[open.length - 1]
    const status = head ? 'tool' : s.status !== 'idle' ? s.status : e.props.isWorking ? 'thinking' : 'idle'
    const label = head ? head.tool : status
    return <Client key="cortex-orb" module="./orb-client.tsx" props={{ status, label, color: LIVE, calls: s.totalCalls }} width={Math.min(max, 24)} height={2} />
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button, Link } = $.ui.resolve(e)
    const s = await stored($)
    const now = await stamp($)
    const idle = isIdle(s, now)
    const index = Math.floor(now / SCENE_MS) % IDLE.length
    const name = IDLE[index] ?? 'vortex'
    const termScene = SCENES[index % SCENES.length] ?? 'vortex'
    const open = s.calls.filter(c => c.endedAt === undefined)
    const head = open[open.length - 1]
    const state = idle ? `IDLE · ${name.toUpperCase()}` : head ? `${head.tool.toUpperCase()} ${shortTarget(head.target)}` : s.status.toUpperCase()
    const cols = e.props.bodyColumns
    const clip = (text: string) => text.slice(0, Math.max(10, cols))
    const width = Math.max(200, cols * 8)
    const tools = Object.entries(s.toolCounts).sort((a, b) => b[1] - a[1]).slice(0, 6)
    const top = Math.max(1, ...tools.map(([, n]) => n))
    const barRoom = Math.max(4, Math.min(24, cols - 22))
    const agents = s.agents.filter(a => a.endedAt === undefined)
    const usage = [
      s.usage.contextPct !== undefined ? `ctx ${Math.round(s.usage.contextPct)}%` : '',
      s.usage.costUsd !== undefined ? `$${s.usage.costUsd.toFixed(2)}` : '',
      s.usage.ratePct !== undefined ? `rate ${Math.round(s.usage.ratePct)}%` : '',
      s.model ?? '',
    ].filter(Boolean).join(' · ')
    const scene = (() => {
      if (e.surface === 'terminal') {
        const { Client } = $.ui.resolve(e)
        const intensity = idle ? 0.3 : Math.min(1, 0.4 + open.length * 0.2 + agents.length * 0.1)
        const labels = s.files.slice(0, 8).map(f => baseName(f.path))
        return <Client key="term" module="./term.tsx" width="100%" height={14} props={{ mode: idle ? 'idle' : 'live', scene: termScene, status: s.status, intensity, accent: idle ? (ACCENTS[termScene] ?? LIVE) : LIVE, labels }} />
      }
      const { Svg } = $.ui.resolve(e)
      const source = !idle ? liveSvg(s, now, width) : index < SCENES.length ? idleSvg(index, s, now, width) : scene2Svg(index - SCENES.length, s, now, width)
      return <Svg source={source} alt={`Cortex ${idle ? name : 'live'} scene: ${state}`} width={width} />
    })()

    return (
      <Box flexDirection="column">
        <Text bold>{clip(`◢ CORTEX · ${state}`)}</Text>
        {scene}
        {s.turn === 0 && s.totalCalls === 0 && <Text dimColor>No activity yet. Idle scenes play until Claude starts working.</Text>}
        {s.calls.slice(-8).reverse().map(c => {
          const ms = (c.endedAt ?? now) - c.startedAt
          const mark = c.endedAt === undefined ? '…' : c.isError ? '✗' : '✓'
          const time = ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`
          return <Text color={c.isError ? 'red' : undefined} dimColor={c.endedAt !== undefined && !c.isError}>{clip(`${mark} ${c.tool} ${shortTarget(c.target)} ${time}`)}</Text>
        })}
        {tools.length > 0 && <Text dimColor>TOOLS</Text>}
        {tools.map(([tool, n]) => <Text>{clip(`${tool.padEnd(12).slice(0, 12)} ${'█'.repeat(Math.max(1, Math.round((n / top) * barRoom)))} ${n}`)}</Text>)}
        {agents.map(a => {
          const sub = a.agentId ? open.filter(c => c.agentId === a.agentId).pop() : undefined
          return <Text color="green">{clip(`↳ ${a.type}: ${a.description}${sub ? ` · ${sub.tool} ${shortTarget(sub.target)}` : ''}`)}</Text>
        })}
        {usage && <Text dimColor>{usage}</Text>}
        <Box flexDirection="row">
          <Button key="browser" label={browser ? 'Open browser view' : 'Browser mode'} onPress={() => void startBrowser($).then(text => $.ui.toast(text))} />
          {browser && (e.surface === 'desktop' ? <Text dimColor>{new URL(browser.url).host}</Text> : <Link href={browser.url}>{new URL(browser.url).host}</Link>)}
        </Box>
      </Box>
    )
  })
}
