import { shortTarget } from './model'
import type { Call, Snapshot } from './model'

export const SCENES = ['vortex', 'constellation', 'city', 'signal'] as const

const FONT = 'ui-monospace,SFMono-Regular,Menlo,Consolas,monospace'
const LIVE = '#7ad7ff'
const WARM = '#ff8a4c'
const OK = '#5dffa8'
const BAD = '#ff5470'
const DIM = '#7d8796'
const INK = '#c9d3df'

type Ctx = { W: number; H: number; now: number; s: Snapshot; A: string }
type Pt = readonly [number, number]


export const esc = (text: string): string =>
  text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] ?? ch)

const cut = (text: string, n: number): string => (text.length > n ? `${text.slice(0, Math.max(1, n - 1))}…` : text)
const r0 = Math.round
const f1 = (n: number): number => Math.round(n * 10) / 10
const fmt = (n: number): string => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
const pct = (n?: number): string => (n === undefined ? '--' : `${Math.round(n)}%`)
const usd = (n?: number): string => (n === undefined ? '$--' : `$${n.toFixed(2)}`)
const two = (n: number): string => String(Math.floor(n)).padStart(2, '0')
const clock = (now: number): string => {
  const d = new Date(now)
  return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`
}
const elapsed = (ms: number): string => `${two(ms / 60000)}:${two((ms / 1000) % 60)}`

const rng = (seed: number): (() => number) => {
  let x = seed >>> 0 || 1
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0
    return x / 4294967296
  }
}
const gauss = (rand: () => number): number => {
  const u = Math.max(1e-9, rand())
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand())
}
const hash = (text: string): number => {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

const anim = (name: string, ms: number, now: number, origin?: Pt, ease = 'linear'): string =>
  `animation:${name} ${ms}ms ${ease} infinite;animation-delay:-${Math.floor(now % ms)}ms${origin ? `;transform-origin:${f1(origin[0])}px ${f1(origin[1])}px` : ''}`

const dots = (pts: readonly Pt[], color: string, size: number, opacity: number, style = ''): string =>
  pts.length === 0
    ? ''
    : `<path d="${pts.map(([x, y]) => `M${r0(x)} ${r0(y)}h0`).join('')}" stroke="${color}" stroke-width="${size}" stroke-linecap="round" opacity="${opacity}"${style ? ` style="${style}"` : ''}/>`

type TextOpts = { size?: number; fill?: string; anchor?: 'start' | 'middle' | 'end'; weight?: number; opacity?: number; style?: string }
const txt = (x: number, y: number, content: string, o: TextOpts = {}): string =>
  `<text x="${f1(x)}" y="${f1(y)}" font-size="${o.size ?? 9}" fill="${o.fill ?? INK}"${o.anchor && o.anchor !== 'start' ? ` text-anchor="${o.anchor}"` : ''}${o.weight ? ` font-weight="${o.weight}"` : ''}${o.opacity !== undefined ? ` opacity="${o.opacity}"` : ''}${o.style ? ` style="${o.style}"` : ''}>${esc(content)}</text>`

const line = (a: Pt, b: Pt, color: string, width: number, opacity: number, extra = ''): string =>
  `<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}" stroke="${color}" stroke-width="${width}" opacity="${opacity}"${extra}/>`

const box = (x: number, y: number, w: number, h: number, stroke: string, extra = ''): string =>
  `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" fill="#060a0f" fill-opacity=".86" stroke="${stroke}" stroke-opacity=".45" stroke-width=".8"${extra}/>`

const callout = (c: Ctx, at: Pt, lab: Pt, title: string, value: string, color = c.A): string => {
  const w = Math.max(title.length, value.length) * 5.6 + 12
  const [lx, ly] = lab
  const edge: Pt = [lx < at[0] ? lx + w : lx, ly + 11]
  return (
    `<circle cx="${f1(at[0])}" cy="${f1(at[1])}" r="2.2" fill="${color}"/>` +
    `<circle cx="${f1(at[0])}" cy="${f1(at[1])}" r="6" fill="none" stroke="${color}" stroke-width=".7" style="${anim('pulse', 2400, c.now + hash(title), undefined, 'ease-in-out')}"/>` +
    line(at, edge, color, 0.7, 0.7) +
    box(lx, ly, w, 22, color) +
    txt(lx + 6, ly + 9, cut(title, 26), { size: 6.5, fill: DIM }) +
    txt(lx + 6, ly + 18.5, cut(value, 26), { size: 8, fill: color, weight: 600 })
  )
}

const panel = (c: Ctx, x: number, y: number, w: number, h: number, title: string, rows: readonly (readonly [string, string?])[], color = c.A): string => {
  const room = Math.max(0, Math.floor((h - 18) / 10))
  const chars = Math.max(4, Math.floor((w - 12) / 5))
  let out = box(x, y, w, h, color) + `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="12" fill="${color}" opacity=".13"/>` + txt(x + 5, y + 8.6, cut(title, chars), { size: 6.5, fill: color, weight: 600 })
  rows.slice(0, room).forEach(([left, right], i) => {
    const ry = y + 21 + i * 10
    const rightLen = right ? right.length + 1 : 0
    out += txt(x + 5, ry, cut(left, chars - rightLen), { size: 6.8, fill: INK, opacity: 0.85 })
    if (right) out += txt(x + w - 5, ry, right, { size: 6.8, fill: color, anchor: 'end' })
  })
  return out
}

const bars = (x: number, y: number, w: number, h: number, values: readonly number[], color: string): string => {
  const max = Math.max(1, ...values)
  const bw = w / Math.max(1, values.length)
  return values
    .map((v, i) => {
      const bh = Math.max(1, (v / max) * h)
      return `<rect x="${f1(x + i * bw + 0.5)}" y="${f1(y + h - bh)}" width="${f1(Math.max(0.8, bw - 1.2))}" height="${f1(bh)}" fill="${color}" opacity="${f1(0.35 + 0.65 * (v / max))}"/>`
    })
    .join('')
}

const spark = (x: number, y: number, w: number, h: number, values: readonly number[], color: string): string => {
  if (values.length < 2) return ''
  const max = Math.max(1e-6, ...values)
  const pts = values.map((v, i) => `${f1(x + (i / (values.length - 1)) * w)},${f1(y + h - (v / max) * h)}`).join(' ')
  return `<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1" opacity=".9"/>`
}

const heat = (c: Ctx, x: number, y: number, cols: number, rows: number, cell: number, seed: number, color: string): string => {
  const rand = rng(seed)
  let out = ''
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const v = rand()
      out += `<rect x="${f1(x + i * cell)}" y="${f1(y + j * cell)}" width="${f1(cell - 1.2)}" height="${f1(cell - 1.2)}" fill="${color}" opacity="${f1(0.08 + v * v * 0.9)}"${v > 0.86 ? ` style="${anim('pulse', 1800 + r0(v * 2000), c.now + i * 97 + j * 31, undefined, 'ease-in-out')}"` : ''}/>`
    }
  return out
}

const gauge = (cx: number, cy: number, r: number, value: number | undefined, color: string, label: string): string => {
  const at = (t: number): Pt => {
    const a = ((-210 + 240 * t) * Math.PI) / 180
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)]
  }
  const arc = (t: number) => {
    const [x0, y0] = at(0)
    const [x1, y1] = at(t)
    return `M${f1(x0)} ${f1(y0)}A${r} ${r} 0 ${t * 240 > 180 ? 1 : 0} 1 ${f1(x1)} ${f1(y1)}`
  }
  const t = Math.min(1, Math.max(0, (value ?? 0) / 100))
  return (
    `<path d="${arc(1)}" fill="none" stroke="${color}" stroke-width="3" opacity=".15"/>` +
    (t > 0 ? `<path d="${arc(t)}" fill="none" stroke="${t > 0.8 ? BAD : color}" stroke-width="3"/>` : '') +
    txt(cx, cy + 3, pct(value), { size: 9, fill: '#fff', anchor: 'middle', weight: 600 }) +
    txt(cx, cy + r * 0.62 + 6, label, { size: 6, fill: DIM, anchor: 'middle' })
  )
}

const topTools = (s: Snapshot, n: number): [string, number][] =>
  Object.entries(s.toolCounts).sort((a, b) => b[1] - a[1]).slice(0, n)

const callRate = (s: Snapshot, n: number): number[] => {
  const out = new Array<number>(n).fill(0)
  const first = s.calls[0]
  const last = s.calls[s.calls.length - 1]
  if (!first || !last) return out
  const t0 = first.startedAt
  const span = Math.max(1, last.startedAt - t0)
  for (const call of s.calls) {
    const k = Math.min(n - 1, Math.floor(((call.startedAt - t0) / span) * n))
    out[k] = (out[k] ?? 0) + 1
  }
  return out
}

const callRow = (call: Call): readonly [string, string] => [
  `${call.tool.toLowerCase()} ${call.target ? shortTarget(call.target) : ''}`,
  call.endedAt === undefined ? '…' : call.isError ? '✗' : '✓',
]


function frame(c: Ctx, width: number, title: string, sub: string, isLive: boolean, body: string): string {
  const { W, H, A, now, s } = c
  const stats = `TURN ${s.turn} · CALLS ${fmt(s.totalCalls)} · FILES ${s.files.length} · CTX ${pct(s.usage.contextPct)} · ${usd(s.usage.costUsd)}${s.model ? ` · ${s.model.toUpperCase()}` : ''}`
  const corner = (x: number, y: number, dx: number, dy: number) => `<path d="M${x} ${y + dy * 12}V${y}H${x + dx * 12}" fill="none" stroke="${A}" stroke-width="1.2" opacity=".8"/>`
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${r0(width)}" height="${r0((width * H) / W)}" font-family="${FONT}">` +
    `<style>@keyframes spin{to{transform:rotate(360deg)}}@keyframes spinr{to{transform:rotate(-360deg)}}@keyframes flow{to{stroke-dashoffset:-80}}@keyframes pulse{0%,100%{opacity:.2}50%{opacity:1}}@keyframes glow{0%,100%{opacity:.7}50%{opacity:1}}@keyframes blink{0%,55%{opacity:1}56%,100%{opacity:.1}}@keyframes ping{from{transform:scale(.05);opacity:.9}to{transform:scale(1);opacity:0}}@keyframes breathe{0%,100%{transform:scale(1)}50%{transform:scale(1.035)}}@keyframes drift{0%,100%{transform:translate(0,0)}50%{transform:translate(9px,-6px)}}@keyframes scan{from{transform:translateY(0)}to{transform:translateY(${H}px)}}@keyframes slide{to{transform:translateX(-${W}px)}}</style>` +
    `<defs><radialGradient id="core"><stop offset="0" stop-color="#fff"/><stop offset=".22" stop-color="${A}"/><stop offset="1" stop-color="${A}" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="vig" cx=".5" cy=".5" r=".75"><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".9"/></radialGradient>` +
    `<linearGradient id="band" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${A}" stop-opacity="0"/><stop offset=".5" stop-color="${A}" stop-opacity=".22"/><stop offset="1" stop-color="${A}" stop-opacity="0"/></linearGradient>` +
    `<pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="${A}" stroke-width=".5" opacity=".07"/></pattern>` +
    `<pattern id="scan" width="4" height="3" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="#000" opacity=".28"/></pattern>` +
    `<filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>` +
    `<filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="7"/></filter></defs>` +
    `<rect width="${W}" height="${H}" fill="#04060a"/><rect width="${W}" height="${H}" fill="url(#grid)"/>` +
    body +
    `<rect width="${W}" height="${H}" fill="url(#vig)" pointer-events="none"/><rect width="${W}" height="${H}" fill="url(#scan)" pointer-events="none"/>` +
    `<rect width="${W}" height="20" fill="#000" opacity=".6"/>${line([0, 20], [W, 20], A, 0.6, 0.35)}` +
    txt(10, 13.5, `◢ CORTEX // ${title}`, { size: 8.5, fill: A, weight: 700 }) +
    txt(W / 2, 13.5, sub, { size: 7, fill: DIM, anchor: 'middle' }) +
    `<circle cx="${W - 82}" cy="10.5" r="2.6" fill="${isLive ? BAD : DIM}" style="${anim('blink', 1200, now)}"/>` +
    txt(W - 76, 13.5, isLive ? 'LIVE' : 'IDLE', { size: 7, fill: isLive ? '#fff' : DIM }) +
    txt(W - 10, 13.5, clock(now), { size: 8, fill: '#fff', anchor: 'end' }) +
    `<rect y="${H - 16}" width="${W}" height="16" fill="#000" opacity=".6"/>${line([0, H - 16], [W, H - 16], A, 0.6, 0.3)}` +
    txt(10, H - 5, stats, { size: 7, fill: INK, opacity: 0.85 }) +
    txt(W - 10, H - 5, 'ZERO-TOKEN TELEMETRY', { size: 6.5, fill: A, anchor: 'end', opacity: 0.7 }) +
    corner(4, 24, 1, 1) + corner(W - 4, 24, -1, 1) + corner(4, H - 20, 1, -1) + corner(W - 4, H - 20, -1, -1) +
    '</svg>'
  )
}

const ctxFor = (s: Snapshot, now: number, width: number, A: string): Ctx => {
  const W = r0(Math.min(1000, Math.max(480, width)))
  return { W, H: r0(W * 0.62), now, s, A }
}

const ring = (c: Ctx, cx: number, cy: number, r: number, n: number, squash: number, period: number, color: string, size: number, opacity: number, seed: number, jitter: number, reverse = false): string => {
  const rand = rng(seed)
  const pts: Pt[] = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rand() * 0.2
    const rr = r + (rand() - 0.5) * jitter
    pts.push([rr * Math.cos(a), rr * Math.sin(a)])
  }
  return `<g transform="translate(${f1(cx)} ${f1(cy)}) scale(1 ${squash})">${dots(pts, color, size, opacity, anim(reverse ? 'spinr' : 'spin', period, c.now + seed * 7919, [0, 0]))}</g>`
}


function vortex(c: Ctx): string {
  const { W, H, A, s, now } = c
  const cx = W * 0.5
  const cy = H * 0.47
  const R = W * 0.33
  const rand = rng(11)
  let out = `<circle cx="${cx}" cy="${cy}" r="${R * 0.55}" fill="${A}" opacity=".07" filter="url(#soft)"/>`
  let strands = ''
  for (let j = 0; j < 46; j++) {
    const sx = cx + (rand() - 0.5) * W * 0.62
    const ex = cx + (rand() - 0.5) * 24
    const up = j % 2 === 0
    const ty = up ? 26 : H * 0.86
    strands += `M${r0(sx)} ${r0(ty)}C${r0(sx * 0.5 + cx * 0.5)} ${r0(up ? cy - 50 : cy + 50)} ${r0(ex)} ${r0(up ? cy - 70 : cy + 70)} ${r0(ex)} ${r0(cy)}`
  }
  out += `<path d="${strands}" fill="none" stroke="${A}" stroke-width=".6" opacity=".22"/>`
  out += `<path d="${strands}" fill="none" stroke="#fff" stroke-width=".9" stroke-dasharray="3 77" opacity=".55" style="${anim('flow', 2600, now)}"/>`
  const K = 17
  for (let k = 0; k < K; k++) {
    const t = k / (K - 1)
    const r = 16 + (R - 16) * Math.pow(t, 1.25)
    const color = k < 4 ? '#ffffff' : k % 3 === 0 ? '#ffb3f0' : A
    out += ring(c, cx, cy, r, 50 + k * 19, 0.3, r0(5000 + r * 95), color, k < 4 ? 2 : 1.7, f1(1 - t * 0.5), 100 + k, 2 + t * 10)
  }
  out += ring(c, cx, cy, R * 1.12, 90, 0.3, 90000, A, 1, 0.35, 777, 1, true)
  out += `<g transform="translate(${f1(cx)} ${f1(cy)}) scale(1 .3)"><circle r="${f1(R * 1.25)}" fill="none" stroke="${A}" stroke-width="1.5" stroke-dasharray="2 10" opacity=".45" style="${anim('spinr', 70000, now, [0, 0])}"/>` +
    `<circle r="${f1(R)}" fill="none" stroke="${A}" stroke-width="1" opacity=".9" style="${anim('ping', 4200, now, [0, 0], 'ease-out')}"/></g>`
  out += `<circle cx="${cx}" cy="${cy}" r="38" fill="url(#core)" style="${anim('pulse', 3000, now, undefined, 'ease-in-out')}"/>`
  out += `<ellipse cx="${cx}" cy="${cy}" rx="${f1(R * 0.36)}" ry="${f1(R * 0.36 * 0.3)}" fill="none" stroke="#fff" stroke-width=".6" opacity=".6"/>`
  out += callout(c, [cx - R * 0.55, cy - R * 0.13], [W * 0.06 + 150, H * 0.2], 'CALLS / TOTAL', fmt(s.totalCalls))
  out += callout(c, [cx + R * 0.7, cy + R * 0.12], [W * 0.66, H * 0.66], 'GATE / CONTEXT', pct(s.usage.contextPct))
  out += callout(c, [cx + R * 0.3, cy - R * 0.2], [W * 0.64, H * 0.17], 'SIGNAL / FILES', fmt(s.files.length))
  out += callout(c, [cx - R * 0.25, cy + R * 0.2], [W * 0.27, H * 0.7], 'SPEND / USD', usd(s.usage.costUsd))
  const tools = topTools(s, 8)
  out += panel(c, 10, 30, 140, 92, 'TOOL MIX', tools.length ? tools.map(([n, v]) => [n.toLowerCase(), fmt(v)] as const) : [['awaiting signal', '--']])
  out += bars(16, 128, 128, 30, tools.length ? tools.map(([, v]) => v) : [3, 5, 2, 7, 4, 6, 3, 5], A)
  out += box(W - 150, 30, 140, 110, A) + txt(W - 145, 39, 'HANDOFFS', { size: 6.5, fill: A, weight: 600 }) + heat(c, W - 144, 46, 8, 6, 15.5, 4242 + s.totalCalls, A)
  out += gauge(W - 80, H * 0.36 + 34, 22, s.usage.contextPct, A, 'CONTEXT')
  const figs: [string, string][] = [['CALLS', fmt(s.totalCalls)], ['FILES', fmt(s.files.length)], ['SPEND', usd(s.usage.costUsd)], ['CTX', pct(s.usage.contextPct)]]
  const fw = (W - 20) / 4
  figs.forEach(([k, v], i) => {
    const x = 10 + i * fw
    out += box(x + 2, H - 64, fw - 4, 44, A) + txt(x + 8, H - 54, k, { size: 6.5, fill: DIM }) + txt(x + 8, H - 34, v, { size: 15, fill: '#fff', weight: 700 })
    out += spark(x + fw * 0.52, H - 52, fw * 0.4, 24, callRate(s, 16).map((n, j) => n + 1 + Math.sin(j + i) * 0.8), A)
  })
  return out
}


const DEFAULT_NODES = ['CLAUDE.md', 'memory.md', 'notes/', 'skills/', 'inbox.md', 'decisions.md', 'rules/', 'settings.json', 'MEMORY.md', 'hooks/']

function constellation(c: Ctx): string {
  const { W, H, A, s, now } = c
  const names = (s.files.length ? s.files.map(f => f.name) : DEFAULT_NODES).slice(0, 16)
  const hot = s.files.length ? [...s.files].sort((a, b) => b.reads + b.edits - (a.reads + a.edits))[0] : undefined
  const hubName = hot ? hot.name : 'CLAUDE.md'
  const top = 30
  const bottom = H * 0.74
  const hub: Pt = [W * 0.6, H * 0.33]
  const centres: Pt[] = [hub, [W * 0.3, H * 0.4], [W * 0.42, H * 0.6], [W * 0.74, H * 0.58]]
  const rand = rng(hash(names.join('|')) || 9)
  const clamp = ([x, y]: Pt): Pt => [Math.min(W - 60, Math.max(60, x)), Math.min(bottom - 10, Math.max(top + 14, y))]
  let out = ''
  const tones = [A, '#ff8a5c', '#ffd9a0', '#e0663f']
  centres.forEach(([x, y], k) => {
    const pts: Pt[] = []
    for (let i = 0; i < (k === 0 ? 320 : 520); i++) pts.push(clamp([x + gauss(rand) * W * (k === 0 ? 0.045 : 0.085), y + gauss(rand) * H * (k === 0 ? 0.05 : 0.08)]))
    out += `<g style="${anim('drift', 16000 + k * 5000, now + k * 3000, undefined, 'ease-in-out')}">${dots(pts, tones[k] ?? A, k === 0 ? 1.8 : 1.6, k === 0 ? 0.9 : 0.62)}</g>`
  })
  out += `<circle cx="${hub[0]}" cy="${hub[1]}" r="60" fill="${A}" opacity=".18" filter="url(#soft)"/>`
  let rays = ''
  for (let i = 0; i < 70; i++) {
    const a = rand() * Math.PI * 2
    const len = 20 + rand() * 70
    rays += `M${r0(hub[0])} ${r0(hub[1])}l${r0(Math.cos(a) * len)} ${r0(Math.sin(a) * len)}`
  }
  out += `<path d="${rays}" stroke="${A}" stroke-width=".5" opacity=".35"/>`
  const nodes = names.map((name, i): [string, Pt] => {
    const [x, y] = centres[(i % 3) + 1] ?? hub
    return [name, clamp([x + gauss(rand) * W * 0.09, y + gauss(rand) * H * 0.09])]
  })
  let links = ''
  nodes.forEach(([, p], i) => {
    links += `M${r0(hub[0])} ${r0(hub[1])}L${r0(p[0])} ${r0(p[1])}`
    const next = nodes[(i + 3) % nodes.length]?.[1] ?? p
    links += `M${r0(p[0])} ${r0(p[1])}L${r0(next[0])} ${r0(next[1])}`
  })
  out += `<path d="${links}" stroke="${A}" stroke-width=".55" opacity=".3"/>`
  out += `<path d="${links}" stroke="#fff" stroke-width="1.1" stroke-dasharray="2 38" opacity=".75" style="${anim('flow', 3200, now)}"/>`
  nodes.forEach(([name, [x, y]], i) => {
    const w = name.length * 5.2 + 10
    out += `<circle cx="${f1(x)}" cy="${f1(y)}" r="2.4" fill="#fff"/>`
    if (i < 11) out += box(x + 6, y - 15, w, 13, A) + txt(x + 11, y - 5.5, cut(name, 28), { size: 7, fill: '#ffe7c2' })
  })
  out += `<circle cx="${hub[0]}" cy="${hub[1]}" r="5" fill="#fff" filter="url(#glow)"/>`
  out += `<circle cx="${hub[0]}" cy="${hub[1]}" r="70" fill="none" stroke="${A}" stroke-width="1" style="${anim('ping', 3600, now, hub, 'ease-out')}"/>`
  out += line(hub, [W - 10, hub[1]], A, 0.8, 0.8)
  const label = `${hubName} / ${hot ? `${hot.reads}R ${hot.edits}E` : 'LOADED'}`
  out += box(W - 22 - label.length * 6, hub[1] - 10, label.length * 6 + 12, 18, A) + txt(W - 16, hub[1] + 3, cut(label, 40), { size: 8.5, fill: A, anchor: 'end', weight: 700 })
  const py = H * 0.77
  const ph = H - 20 - py
  const pw = (W - 20) / 4
  const queue = (s.files.length ? s.files : DEFAULT_NODES.map(name => ({ name, reads: 0, edits: 0 }))).slice(0, 8)
  out += panel(c, 10, py, pw - 4, ph, '01 LOAD QUEUE', queue.map(f => [f.name, f.reads + f.edits ? `${f.reads + f.edits}` : 'idle'] as const))
  out += panel(c, 10 + pw, py, pw - 4, ph, '02 FILE INSPECTOR', hot ? [[hot.name], ['reads', String(hot.reads)], ['edits', String(hot.edits)], ['path', cut(hot.path, 18)]] : [['CLAUDE.md'], ['map of the session'], ['every turn', 'on']])
  out += box(10 + pw * 2, py, pw - 4, ph, A) + txt(15 + pw * 2, py + 9, '03 RULE MATRIX', { size: 6.5, fill: A, weight: 600 }) + heat(c, 16 + pw * 2, py + 15, Math.floor((pw - 16) / 11), Math.max(1, Math.floor((ph - 20) / 11)), 11, 99 + s.turn, A)
  out += box(10 + pw * 3, py, pw - 4, ph, A) + txt(15 + pw * 3, py + 9, '04 GRAPH INDEX', { size: 6.5, fill: A, weight: 600 }) + gauge(10 + pw * 3.5, py + ph * 0.58, Math.min(22, ph * 0.32), Math.min(100, (s.files.length / 40) * 100), A, 'NODES')
  return out
}


function city(c: Ctx): string {
  const { W, H, A, s, now } = c
  const N = 8
  const u = W / 34
  const ox = W * 0.5
  const oy = H * 0.53
  const iso = (x: number, y: number, z: number): Pt => [ox + (x - y) * 0.866 * u, oy + (x + y) * 0.5 * u - z * u]
  const rand = rng(31337)
  const tools = topTools(s, 3)
  const max = Math.max(1, ...tools.map(([, v]) => v))
  type B = { x: number; y: number; h: number; tag?: string }
  const blocks: B[] = []
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      const d = Math.hypot(i - N / 2 + 0.5, j - N / 2 + 0.5)
      blocks.push({ x: i - N / 2, y: j - N / 2, h: 0.3 + rand() * (4.2 - d * 0.75) * (rand() > 0.15 ? 1 : 0.2) })
    }
  const middle = [[3, 3], [4, 3], [3, 4]] as const
  middle.forEach(([i, j], k) => {
    const b = blocks[i * N + j]
    if (!b) return
    b.h = tools[k] ? 3 + 3.2 * (tools[k][1] / max) : 4 + k * 0.6
    b.tag = tools[k] ? `${tools[k][0].toUpperCase()} / ${fmt(tools[k][1])}` : ['SECTOR / 4', 'CORRELATE / 8', 'GRID / 2'][k]
  })
  for (const b of blocks) b.h = Math.max(0.25, b.h)
  const area = blocks.reduce((sum, b) => sum + 0.72 * b.h * 2 + 0.5, 0)
  const density = 3500 / area
  const left: Pt[] = []
  const right: Pt[] = []
  const tops: Pt[] = []
  const lit: Pt[][] = [[], [], []]
  let edges = ''
  const fw = 0.72
  for (const b of [...blocks].sort((p, q) => p.x + p.y - (q.x + q.y))) {
    const n = Math.round(fw * b.h * density)
    for (let i = 0; i < n; i++) {
      const t = rand() * fw
      const z = Math.floor(rand() * b.h * 6) / 6
      const pr = iso(b.x + fw, b.y + t, z)
      const pl = iso(b.x + t, b.y + fw, z)
      right.push(pr)
      left.push(pl)
      if (rand() < 0.06) lit[i % 3]?.push(rand() < 0.5 ? pr : pl)
    }
    for (let i = 0; i < Math.round(0.5 * density * 0.6); i++) tops.push(iso(b.x + rand() * fw, b.y + rand() * fw, b.h))
    const corner = (dx: number, dy: number) => {
      const [x0, y0] = iso(b.x + dx, b.y + dy, 0)
      const [x1, y1] = iso(b.x + dx, b.y + dy, b.h)
      return `M${r0(x0)} ${r0(y0)}V${r0(y1)}`
    }
    const t1 = iso(b.x, b.y + fw, b.h)
    const t2 = iso(b.x + fw, b.y + fw, b.h)
    const t3 = iso(b.x + fw, b.y, b.h)
    edges += corner(fw, fw) + corner(0, fw) + corner(fw, 0) + `M${r0(t1[0])} ${r0(t1[1])}L${r0(t2[0])} ${r0(t2[1])}L${r0(t3[0])} ${r0(t3[1])}`
  }
  let grid = ''
  for (let k = -N / 2 - 1; k <= N / 2 + 1; k++) {
    const a = iso(k, -N / 2 - 1, 0)
    const b = iso(k, N / 2 + 1, 0)
    const p = iso(-N / 2 - 1, k, 0)
    const q = iso(N / 2 + 1, k, 0)
    grid += `M${r0(a[0])} ${r0(a[1])}L${r0(b[0])} ${r0(b[1])}M${r0(p[0])} ${r0(p[1])}L${r0(q[0])} ${r0(q[1])}`
  }
  const centre = iso(0, 0, 0)
  let out = `<g style="${anim('breathe', 14000, now, centre, 'ease-in-out')}">`
  out += `<path d="${grid}" stroke="${A}" stroke-width=".5" stroke-dasharray="1 4" opacity=".35"/>`
  out += `<g transform="translate(${f1(centre[0])} ${f1(centre[1])}) scale(1 .5)"><circle r="${f1(u * 7)}" fill="none" stroke="${A}" stroke-width="1" style="${anim('ping', 5000, now, [0, 0], 'ease-out')}"/></g>`
  out += dots(left, A, 1.1, 0.38) + dots(right, '#ffffff', 1.1, 0.55) + dots(tops, '#ffffff', 1.3, 0.85)
  out += `<path d="${edges}" fill="none" stroke="#fff" stroke-width=".55" opacity=".5"/>`
  lit.forEach((pts, i) => (out += dots(pts, '#ffffff', 1.8, 1, anim('blink', 1700 + i * 900, now + i * 400))))
  out += '</g>'
  out += `<rect x="0" y="-60" width="${W}" height="60" fill="url(#band)" style="${anim('scan', 7000, now)}"/>`
  middle.forEach(([i, j], k) => {
    const b = blocks[i * N + j]
    if (!b) return
    const peak = iso(b.x + fw / 2, b.y + fw / 2, b.h)
    out += `<circle cx="${f1(peak[0])}" cy="${f1(peak[1])}" r="1.8" fill="${BAD}" style="${anim('blink', 1100 + k * 300, now)}"/>`
    out += callout(c, peak, [k === 1 ? peak[0] + 40 : peak[0] - 150, peak[1] - 30 + k * 12], 'TOWER', b.tag ?? '')
  })
  const cloud: Pt[] = []
  const r2 = rng(5)
  for (let i = 0; i < 260; i++) cloud.push([80 + gauss(r2) * 26, 68 + gauss(r2) * 10])
  out += box(10, 28, 140, 74, A) + txt(15, 37, '01 / OPTICAL FEED', { size: 6.5, fill: A, weight: 600 }) + dots(cloud, '#fff', 1, 0.6, anim('drift', 9000, now, undefined, 'ease-in-out'))
  out += box(W - 150, 28, 140, 74, A) + txt(W - 145, 37, '02 / HEIGHT FIELD', { size: 6.5, fill: A, weight: 600 }) + heat(c, W - 144, 43, 13, 5, 10.2, 808 + s.files.length, A)
  const stream = s.calls.slice(-6).reverse().map(call => [`> ${call.tool.toLowerCase()}(${cut(call.target ? shortTarget(call.target) : '', 20)})`, call.endedAt === undefined ? 'run' : call.isError ? 'err' : 'ok'] as const)
  out += panel(c, 10, H - 92, 200, 72, 'EXEC / EVENT STREAM', stream.length ? stream : [['> mesh.groups = 64', 'ok'], ['> resolve(sample)', 'ok'], ['> register(city)', 'ok'], ['> awaiting events', '…']])
  out += box(W - 170, H - 92, 160, 72, A) + txt(W - 165, H - 83, 'RANGE RETURNS', { size: 6.5, fill: A, weight: 600 }) + bars(W - 164, H - 76, 148, 22, callRate(s, 24).map((n, i) => n + 1 + ((i * 7) % 5)), A) + spark(W - 164, H - 48, 148, 20, callRate(s, 24).map((n, i) => n + 2 + Math.sin(i / 2) * 1.5), '#fff')
  return out
}


function signal(c: Ctx): string {
  const { W, H, A, s, now } = c
  const cx = W * 0.5
  const cy = H * 0.55
  const rand = rng(2024)
  const GOLD = '#ffd166'
  let left = ''
  let right = ''
  const fan = (sy: number, n: number) => {
    for (let i = 0; i < n; i++) {
      const sx = W * 0.04 + (i / (n - 1)) * W * 0.92 + (rand() - 0.5) * 8
      const ex = cx + (rand() - 0.5) * 30
      const ey = cy + (rand() - 0.5) * 20
      const d = `M${r0(sx)} ${r0(sy)}C${r0(sx)} ${r0(sy + (cy - sy) * 0.6)} ${r0(cx + (sx - cx) * 0.25)} ${r0(ey + (sy < cy ? -40 : 40))} ${r0(ex)} ${r0(ey)}`
      if (sx < cx) left += d
      else right += d
    }
  }
  fan(H * 0.26, 64)
  fan(H * 0.82, 46)
  let out = `<circle cx="${cx}" cy="${cy}" r="110" fill="${OK}" opacity=".08" filter="url(#soft)"/>`
  out += `<path d="${left}" fill="none" stroke="${A}" stroke-width=".6" opacity=".28"/><path d="${right}" fill="none" stroke="${GOLD}" stroke-width=".6" opacity=".25"/>`
  out += `<path d="${left}" fill="none" stroke="#eafff3" stroke-width="1.1" stroke-dasharray="2 60" opacity=".8" style="${anim('flow', 1900, now)}"/>`
  out += `<path d="${right}" fill="none" stroke="#fff6d8" stroke-width="1.1" stroke-dasharray="2 70" opacity=".7" style="${anim('flow', 2300, now + 500)}"/>`
  let rays = ''
  for (let i = 0; i < 12; i++) {
    const len = 34 + ((i * 37) % 5) * 9
    rays += `<rect x="-3.5" y="${-len}" width="7" height="${len - 8}" rx="3.5" transform="rotate(${i * 30})"/>`
  }
  out += `<g transform="translate(${f1(cx)} ${f1(cy)})"><g fill="#fff" opacity=".88" filter="url(#glow)" style="${anim('spin', 30000, now, [0, 0])}">${rays}</g><circle r="9" fill="#fff"/></g>`
  const recent = s.calls.slice(-5).reverse()
  const tagNames = recent.length ? recent.map(call => call.tool.toLowerCase()) : ['live', 'ok', 'route', 'sync', 'idle']
  tagNames.forEach((name, i) => {
    const a = -0.6 + i * 1.25
    const x = cx + Math.cos(a) * (80 + i * 12)
    const y = cy + Math.sin(a) * 52
    out += `<g style="${anim('pulse', 2600 + i * 400, now + i * 600, undefined, 'ease-in-out')}"><rect x="${f1(x)}" y="${f1(y)}" width="${name.length * 5.4 + 10}" height="12" fill="${OK}" opacity=".22"/>${txt(x + 5, y + 8.6, name, { size: 7, fill: OK })}</g>`
  })
  const pw = (W - 20) / 5
  const tools = topTools(s, 6)
  const files = s.files.slice(0, 6)
  const agents = s.agents.slice(-6).reverse()
  const rows: [string, (readonly [string, string?])[]][] = [
    ['RECENT', recent.length ? recent.map(callRow) : [['awaiting', '…']]],
    ['TOOLS', tools.length ? tools.map(([n, v]) => [n.toLowerCase(), fmt(v)]) : [['none yet', '0']]],
    ['FILES', files.length ? files.map(f => [f.name, `${f.reads}r ${f.edits}e`]) : [['none yet', '-']]],
    ['AGENTS', agents.length ? agents.map(a => [a.type, a.endedAt === undefined ? 'run' : 'done']) : [['no subagents', '-']]],
    ['USAGE', [['context', pct(s.usage.contextPct)], ['spend', usd(s.usage.costUsd)], ['rate', pct(s.usage.ratePct)], ['turn', String(s.turn)]]],
  ]
  rows.forEach(([title, list], i) => (out += panel(c, 10 + i * pw, 26, pw - 4, H * 0.2, title, list)))
  const traffic = s.calls.slice(-9).reverse().map(call => [`${clock(call.startedAt).slice(0, 5)} ${call.tool.toUpperCase()} ${call.target ? shortTarget(call.target) : ''}`, call.endedAt === undefined ? 'live' : call.isError ? 'err' : 'ok'] as const)
  out += panel(c, W - 180, H * 0.36, 170, H * 0.36, 'POST / LIVE TRAFFIC', traffic.length ? traffic : [['--:-- quiet line', '—']], GOLD)
  out += box(10, H * 0.36, 150, H * 0.36, A) + txt(15, H * 0.36 + 9, 'SCHEDULE / RATE', { size: 6.5, fill: A, weight: 600 }) +
    bars(16, H * 0.36 + 16, 138, H * 0.14, callRate(s, 18).map((n, i) => n + 1 + (i % 3)), A) +
    spark(16, H * 0.36 + 22 + H * 0.14, 138, H * 0.14, callRate(s, 18).map((n, i) => n + 2 + Math.cos(i / 2)), '#fff')
  const by = H - 52
  const bw = (W - 20) / 4
  const figs: [string, string][] = [['DISPATCH', `${fmt(s.totalCalls)} calls`], ['FILES', fmt(s.files.length)], ['OUTPUT / SPEND', usd(s.usage.costUsd)], ['GATE / CONTEXT', pct(s.usage.contextPct)]]
  figs.forEach(([k, v], i) => (out += box(10 + i * bw + 2, by, bw - 4, 32, A) + txt(16 + i * bw, by + 10, k, { size: 6.5, fill: DIM }) + txt(16 + i * bw, by + 26, v, { size: 12, fill: '#fff', weight: 700 })))
  return out
}


const SPEED: Record<Snapshot['status'], number> = { thinking: 1, writing: 1.7, tool: 0.8, idle: 3.2 }

export function liveSvg(s: Snapshot, now: number, width: number): string {
  const c = ctxFor(s, now, width, LIVE)
  const { W, H } = c
  const cx = W * 0.47
  const cy = H * 0.5
  const open = s.calls.filter(call => call.endedAt === undefined)
  const head = open[open.length - 1]
  const status = head ? `${head.tool.toUpperCase()} ${cut(head.target ? shortTarget(head.target) : '', 40)}` : s.status === 'idle' ? 'TURN COMPLETE' : s.status.toUpperCase()
  const k = SPEED[s.status]
  let out = `<circle cx="${cx}" cy="${cy}" r="90" fill="${LIVE}" opacity=".1" filter="url(#soft)"/>`
  const rx1 = W * 0.17
  const rx2 = W * 0.29
  const sq = 0.42
  out += `<g transform="translate(${f1(cx)} ${f1(cy)}) scale(1 ${sq})"><circle r="${f1(rx1)}" fill="none" stroke="${LIVE}" stroke-width="1" stroke-dasharray="1 6" opacity=".5" style="${anim('spin', 40000, now, [0, 0])}"/><circle r="${f1(rx2)}" fill="none" stroke="${LIVE}" stroke-width="1" stroke-dasharray="3 9" opacity=".35" style="${anim('spinr', 70000, now, [0, 0])}"/></g>`
  const swirl = Math.min(500, 120 + Math.floor(s.thinkingChars / 40))
  out += ring(c, cx, cy, 22, Math.floor(swirl * 0.35), 0.5, r0(2400 * k), '#ffffff', 1.4, 0.9, 1, 8)
  out += ring(c, cx, cy, 40, Math.floor(swirl * 0.4), 0.45, r0(4200 * k), LIVE, 1.3, 0.7, 2, 14)
  out += ring(c, cx, cy, 62, Math.floor(swirl * 0.25), 0.4, r0(7000 * k), LIVE, 1.1, 0.45, 3, 20, true)
  out += `<circle cx="${cx}" cy="${cy}" r="30" fill="url(#core)" style="${anim('pulse', r0(1800 * k), now, undefined, 'ease-in-out')}"/>`
  out += `<circle cx="${cx}" cy="${cy}" r="${f1(rx1)}" fill="none" stroke="${LIVE}" stroke-width="1" transform="translate(${f1(cx)} ${f1(cy)}) scale(1 ${sq}) translate(${f1(-cx)} ${f1(-cy)})" style="${anim('ping', r0(2600 * k), now, [cx, cy], 'ease-out')}"/>`
  const files = s.files.slice(0, 16)
  const placed = new Map<string, Pt>()
  const taken: number[] = []
  files.forEach(f => {
    let a = (hash(f.path) % 360) * (Math.PI / 180)
    for (let tries = 0; tries < 24 && taken.some(t => Math.abs(Math.atan2(Math.sin(a - t), Math.cos(a - t))) < 0.32); tries++) a += 0.33
    taken.push(a)
    const r = f.edits > 0 ? rx1 : rx2
    placed.set(f.path, [cx + r * Math.cos(a), cy + r * sq * Math.sin(a)])
  })
  const portX = W - 190
  const portFor = (i: number): Pt => [portX, 70 + i * 26]
  const recent = s.calls.filter(call => call.endedAt !== undefined && now - (call.endedAt ?? 0) < 6000).slice(-5)
  let portIndex = 0
  const beam = (call: Call, isOpen: boolean) => {
    const to = placed.get(call.target) ?? portFor(portIndex++)
    const color = isOpen ? (placed.has(call.target) && files.find(f => f.path === call.target)?.edits ? WARM : LIVE) : call.isError ? BAD : OK
    out += line([cx, cy], to, color, isOpen ? 1.6 : 0.8, isOpen ? 0.9 : 0.35, isOpen ? ' filter="url(#glow)"' : '')
    if (isOpen) out += line([cx, cy], to, '#fff', 2.2, 1, ` stroke-dasharray="2 22" style="${anim('flow', 900, now)}"`)
    if (!placed.has(call.target)) {
      const label = `${call.tool.toUpperCase()} ${call.target ? cut(shortTarget(call.target), 26) : ''}`
      out += box(to[0], to[1] - 9, 180, 16, color) + txt(to[0] + 6, to[1] + 2.5, label, { size: 7.5, fill: color })
    }
  }
  open.slice(-6).forEach(call => beam(call, true))
  recent.forEach(call => beam(call, false))
  files.forEach((f, i) => {
    const p = placed.get(f.path)
    if (!p) return
    const isHot = open.some(call => call.target === f.path) || i === 0
    const color = f.edits > 0 ? WARM : LIVE
    const r = 2.5 + Math.min(5, Math.log2(1 + f.reads + f.edits) * 1.3)
    out += `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1(r)}" fill="${color}"${isHot ? ' filter="url(#glow)"' : ''}/>`
    if (isHot) out += `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="16" fill="none" stroke="${color}" style="${anim('ping', 1600, now, p, 'ease-out')}"/>`
    out += txt(p[0] + r + 4, p[1] + 3, cut(f.name, 24), { size: 7.5, fill: isHot ? '#fff' : color, opacity: isHot ? 1 : 0.8 })
  })
  const live = s.agents.filter(a => a.endedAt === undefined).slice(-5)
  live.forEach((a, i) => {
    const ang = Math.PI * (0.25 + (i + 0.5) * (0.5 / Math.max(1, live.length)))
    const p: Pt = [cx + rx2 * 1.15 * Math.cos(ang), cy + rx2 * 0.62 * Math.sin(ang)]
    out += line([cx, cy], p, OK, 0.8, 0.6, ` stroke-dasharray="3 5" style="${anim('flow', 1400, now)}"`)
    out += `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="7" fill="url(#core)"/><circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="12" fill="none" stroke="${OK}" stroke-width=".8" stroke-dasharray="2 3" style="${anim('spin', 5000, now + i * 700, p)}"/>`
    out += txt(p[0], p[1] + 22, cut(`${a.type} · ${a.description}`, 30), { size: 7, fill: OK, anchor: 'middle' })
  })
  const t = s.turnStartedAt === undefined ? 0 : now - s.turnStartedAt
  const turnCalls = s.turnStartedAt === undefined ? 0 : s.calls.filter(call => call.startedAt >= (s.turnStartedAt ?? 0)).length
  out += txt(14, 44, cut(status, 46), { size: 15, fill: '#fff', weight: 700, style: s.status === 'idle' ? '' : anim('glow', 2000, now, undefined, 'ease-in-out') })
  out += txt(14, 58, `TURN ${s.turn} · T+${elapsed(t)} · ${turnCalls} CALLS${s.model ? ` · ${s.model.toUpperCase()}` : ''}`, { size: 7.5, fill: LIVE })
  out += panel(c, 10, 68, 150, 62, 'STREAM', [['thinking', s.thinkingChars ? `${fmt(s.thinkingChars)} ch` : 'hidden'], ['writing', `${fmt(s.textChars)} ch`], ['open calls', String(open.length)], ['subagents', String(live.length)]])
  const log = s.calls.slice(-10).reverse().map(call => {
    const ms = (call.endedAt ?? now) - call.startedAt
    return [`${call.tool.toLowerCase()} ${call.target ? shortTarget(call.target) : ''}`, `${call.endedAt === undefined ? '…' : call.isError ? '✗' : '✓'} ${ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`}`] as const
  })
  out += panel(c, W - 190, H - 152, 180, 132, 'CALL LOG', log.length ? log : [['no calls yet', '']])
  out += gauge(W - 40, 50, 18, s.usage.contextPct, LIVE, 'CTX')
  out += txt(W - 70, 82, usd(s.usage.costUsd), { size: 9, fill: '#fff', anchor: 'end' })
  const amp = 4 + Math.min(26, (s.thinkingChars + s.textChars) / 300) * (s.status === 'idle' ? 0.3 : 1)
  const base = H - 34
  const pts: string[] = []
  for (let x = 0; x <= W * 2; x += 6) pts.push(`${x},${f1(base + amp * Math.sin((x / W) * Math.PI * 14) * Math.cos((x / W) * Math.PI * 6))}`)
  out += `<g style="${anim('slide', r0(6000 * k), now)}"><polyline points="${pts.join(' ')}" fill="none" stroke="${LIVE}" stroke-width="1" opacity=".75"/></g>`
  return frame(c, width, 'NEURAL CORE', s.status === 'idle' ? 'standing by' : `${s.status} · live telemetry`, s.status !== 'idle', out)
}

const DEFS = [
  { sub: 'orbital signal engine', title: 'VORTEX', accent: '#ff4fd8', draw: vortex },
  { sub: 'memory graph · second brain', title: 'CONSTELLATION', accent: '#ffb547', draw: constellation },
  { sub: 'sector map · point cloud', title: 'CITY', accent: '#cfd8e3', draw: city },
  { sub: 'signal router · live traffic', title: 'SIGNAL', accent: '#5dffa8', draw: signal },
] as const

export function idleSvg(index: number, s: Snapshot, now: number, width: number): string {
  const i = ((index % SCENES.length) + SCENES.length) % SCENES.length
  const d = DEFS[i] ?? DEFS[0]
  const c = ctxFor(s, now, width, d.accent)
  return frame(c, width, d.title, d.sub, false, d.draw(c))
}
