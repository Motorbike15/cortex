export type Status = 'idle' | 'thinking' | 'writing' | 'tool'

export type Call = {
  id: string
  tool: string
  target: string
  agentId?: string
  startedAt: number
  endedAt?: number
  isError?: boolean
}

export type FileNode = {
  path: string
  name: string
  reads: number
  edits: number
  lastAt: number
}

export type Agent = {
  id: string
  agentId?: string
  type: string
  description: string
  startedAt: number
  endedAt?: number
}

export type Usage = { contextPct?: number; costUsd?: number; ratePct?: number }

export type Snapshot = {
  status: Status
  turn: number
  turnStartedAt?: number
  model?: string
  thinkingChars: number
  textChars: number
  calls: Call[]
  files: FileNode[]
  agents: Agent[]
  usage: Usage
  toolCounts: Record<string, number>
  totalCalls: number
  lastEventAt: number
}

declare module 'claude-code' {
  interface PluginState {
    cortex: { snap: Shaped<Snapshot> }
  }
}
