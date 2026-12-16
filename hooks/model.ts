import type { Agent, Call, FileNode, Snapshot, Usage } from '../types'

export type { Agent, Call, FileNode, Snapshot, Status, Usage } from '../types'

export type Ev =
  | { kind: 'turnStart'; at: number }
  | { kind: 'chunk'; chunk: 'thinking' | 'text' | 'tool'; chars: number; at: number; model?: string }
  | { kind: 'toolStart'; id: string; tool: string; target: string; isEdit: boolean; isRead: boolean; agentId?: string; at: number }
  | { kind: 'toolEnd'; id: string; isError: boolean; at: number }
  | { kind: 'agentSpawn'; id: string; agentId?: string; type: string; description: string; at: number }
  | { kind: 'turnEnd'; at: number }
  | { kind: 'usage'; usage: Usage }

const MAX_CALLS = 100
const MAX_FILES = 40
const MAX_AGENTS = 20
const IDLE_AFTER_MS = 10_000

export const EMPTY: Snapshot = {
  status: 'idle',
  turn: 0,
  thinkingChars: 0,
  textChars: 0,
  calls: [],
  files: [],
  agents: [],
  usage: {},
  toolCounts: {},
  totalCalls: 0,
  lastEventAt: 0,
}

const EDITS = new Set(['Edit', 'Write', 'NotebookEdit', 'MultiEdit'])
const READS = new Set(['Read', 'Grep', 'Glob'])
const TARGET_FIELDS = ['file_path', 'notebook_path', 'path', 'command', 'pattern', 'url', 'query', 'description', 'prompt', 'skill']

export const baseName = (path: string): string =>
  path.split(/[\\/]+/).filter(Boolean).pop() ?? path

export const shortTarget = (t: string): string =>
  /\s/.test(t) || t.includes('://') ? t : baseName(t)

const PATH_FIELDS = ['file_path', 'notebook_path', 'path']

export function describeTool(tool: string, input: Record<string, unknown>): { target: string; isEdit: boolean; isRead: boolean } {
  const field = TARGET_FIELDS.find(name => typeof input[name] === 'string')
  const isPath = field !== undefined && PATH_FIELDS.includes(field)
  return {
    target: field ? String(input[field]).slice(0, 200) : '',
    isEdit: isPath && EDITS.has(tool),
    isRead: isPath && READS.has(tool),
  }
}

export const isIdle = (s: Snapshot, now: number): boolean =>
  s.status === 'idle' && now - s.lastEventAt > IDLE_AFTER_MS

const touchFile = (files: FileNode[], path: string, isEdit: boolean, at: number): FileNode[] => {
  const old = files.find(f => f.path === path)
  const node: FileNode = {
    path,
    name: baseName(path),
    reads: (old?.reads ?? 0) + (isEdit ? 0 : 1),
    edits: (old?.edits ?? 0) + (isEdit ? 1 : 0),
    lastAt: at,
  }
  return [node, ...files.filter(f => f.path !== path)].slice(0, MAX_FILES)
}

const close = <T extends { endedAt?: number }>(list: T[], at: number): T[] =>
  list.map(one => (one.endedAt === undefined ? { ...one, endedAt: at } : one))

export function reduce(s: Snapshot, ev: Ev): Snapshot {
  switch (ev.kind) {
    case 'turnStart':
      return { ...s, status: 'thinking', turn: s.turn + 1, turnStartedAt: ev.at, thinkingChars: 0, textChars: 0, lastEventAt: ev.at }
    case 'chunk': {
      const status = ev.chunk === 'thinking' ? 'thinking' : ev.chunk === 'text' ? 'writing' : 'tool'
      return {
        ...s,
        status,
        model: ev.model ?? s.model,
        thinkingChars: s.thinkingChars + (ev.chunk === 'thinking' ? ev.chars : 0),
        textChars: s.textChars + (ev.chunk === 'text' ? ev.chars : 0),
        lastEventAt: ev.at,
      }
    }
    case 'toolStart': {
      const tool = ev.tool.startsWith('mcp__') ? ev.tool.split('__').slice(2).join('__') || ev.tool : ev.tool
      const call: Call = { id: ev.id, tool, target: ev.target, startedAt: ev.at, ...(ev.agentId ? { agentId: ev.agentId } : {}) }
      return {
        ...s,
        status: s.status === 'idle' ? 'idle' : 'tool',
        calls: [...s.calls, call].slice(-MAX_CALLS),
        files: (ev.isEdit || ev.isRead) && ev.target ? touchFile(s.files, ev.target, ev.isEdit, ev.at) : s.files,
        toolCounts: { ...s.toolCounts, [tool]: (s.toolCounts[tool] ?? 0) + 1 },
        totalCalls: s.totalCalls + 1,
        lastEventAt: ev.at,
      }
    }
    case 'toolEnd':
      return {
        ...s,
        calls: s.calls.map(c => (c.id === ev.id ? { ...c, endedAt: ev.at, isError: ev.isError } : c)),
        agents: s.agents.map(a => (a.id === ev.id && a.endedAt === undefined ? { ...a, endedAt: ev.at } : a)),
        lastEventAt: ev.at,
      }
    case 'agentSpawn': {
      const agent: Agent = { id: ev.id, ...(ev.agentId ? { agentId: ev.agentId } : {}), type: ev.type, description: ev.description, startedAt: ev.at }
      return { ...s, agents: [...s.agents, agent].slice(-MAX_AGENTS), lastEventAt: ev.at }
    }
    case 'turnEnd':
      return { ...s, status: 'idle', calls: close(s.calls, ev.at), agents: close(s.agents, ev.at), lastEventAt: ev.at }
    case 'usage':
      return { ...s, usage: ev.usage }
  }
}
