import { baseName } from './model'
import type { Call, Snapshot } from './model'

export const SCENES2 = ['helix', 'radar', 'terrain'] as const

const FONT = 'ui-monospace,SFMono-Regular,Menlo,Consolas,monospace'
const WARM = '#ff8a4c'
const COOL = '#7ad7ff'
const BAD = '#ff5470'
const DIM = '#7d8796'
const INK = '#c9d3df'
const VIOLET = '#9d7bff'
const CYAN = '#5df2ff'
const GREEN = '#39ff88'
const AMBER = '#ff9f43'
const BLUE = '#3b82f6'
const SINE = 'cubic-bezier(.37,0,.63,1)'
const TAU = Math.PI * 2

type Ctx = { W: number; H: number; now: number; s: Snapshot; A: string }
type Pt = readonly [number, number]
type Scene = { css: string; defs: string; body: string }

const esc = (text: string): string =>
  text.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] ?? ch)

const cut = (text: string, n: number): string => (text.length > n ? `${text.slice(0, Math.max(1, n - 1))}…` : text)
const r0 = Math.round
const f1 = (n: number): number => Math.round(n * 10) / 10
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n))
const fmt = (n: number): string => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
const pct = (n?: number): string => (n === undefined ? '--' : `${Math.round(n)}%`)
const usd = (n?: number): string => (n === undefined ? '$--' : `$${n.toFixed(2)}`)
const two = (n: number): string => String(Math.floor(n)).padStart(2, '0')
const clock = (now: number): string => {
  const d = new Date(now)
  return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`
}

const rng = (seed: number): (() => number) => {
  let x = seed >>> 0 || 1
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0
    return x / 4294967296
  }
}
const hash = (text: string): number => {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

type AnimOpts = { shift?: number; origin?: Pt; ease?: string }
const delayOf = (ms: number, now: number, shift = 0): number => Math.floor((((now - shift) % ms) + ms) % ms)
const anim = (name: string, ms: number, now: number, o: AnimOpts = {}): string =>
  `animation:${name} ${ms}ms ${o.ease ?? 'linear'} infinite;animation-delay:-${delayOf(ms, now, o.shift)}ms${o.origin ? `;transform-origin:${f1(o.origin[0])}px ${f1(o.origin[1])}px` : ''}`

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
    `<circle cx="${f1(at[0])}" cy="${f1(at[1])}" r="6" fill="none" stroke="${color}" stroke-width=".7" style="${anim('pulse', 2400, c.now, { shift: -hash(title), ease: 'ease-in-out' })}"/>` +
    line(at, edge, color, 0.7, 0.7) +
    box(lx, ly, w, 22, color) +
    txt(lx + 6, ly + 9, title, { size: 6.5, fill: DIM }) +
    txt(lx + 6, ly + 18.5, value, { size: 8, fill: color, weight: 600 })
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

const topTools = (s: Snapshot, n: number): [string, number][] =>
  Object.entries(s.toolCounts).sort((a, b) => b[1] - a[1]).slice(0, n)

const EDITS = new Set(['Edit', 'Write', 'NotebookEdit', 'MultiEdit'])
const READS = new Set(['Read', 'Grep', 'Glob'])
const toolColor = (call: Call): string =>
  call.isError ? BAD : EDITS.has(call.tool) ? WARM : READS.has(call.tool) ? COOL : call.tool === 'Bash' ? '#ffffff' : '#c8b6ff'

const mark = (call: Call): string => (call.endedAt === undefined ? '…' : call.isError ? '✗' : '✓')

const rising = (c: Ctx, seed: number, n: number, color: string, size: number, opacity: number, period: number): string => {
  const rand = rng(seed)
  const pts: Pt[] = []
  for (let i = 0; i < n; i++) {
    const x = rand() * c.W
    const y = rand() * c.H
    pts.push([x, y], [x, y + c.H])
  }
  return dots(pts, color, size, opacity, anim('rise', period, c.now))
}

function frame(c: Ctx, width: number, title: string, sub: string, scene: Scene): string {
  const { W, H, A, now, s } = c
  const stats = `TURN ${s.turn} · CALLS ${fmt(s.totalCalls)} · FILES ${s.files.length} · CTX ${pct(s.usage.contextPct)} · ${usd(s.usage.costUsd)}${s.model ? ` · ${s.model.toUpperCase()}` : ''}`
  const corner = (x: number, y: number, dx: number, dy: number) => `<path d="M${x} ${y + dy * 12}V${y}H${x + dx * 12}" fill="none" stroke="${A}" stroke-width="1.2" opacity=".8"/>`
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${r0(width)}" height="${r0((width * H) / W)}" font-family="${FONT}">` +
    `<style>@keyframes spin{to{transform:rotate(360deg)}}@keyframes pulse{0%,100%{opacity:.2}50%{opacity:1}}@keyframes blink{0%,55%{opacity:1}56%,100%{opacity:.1}}@keyframes rise{from{transform:translateY(0)}to{transform:translateY(-${H}px)}}${scene.css}</style>` +
    `<defs><radialGradient id="vig" cx=".5" cy=".5" r=".75"><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".9"/></radialGradient>` +
    `<linearGradient id="band" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${A}" stop-opacity="0"/><stop offset=".5" stop-color="${A}" stop-opacity=".3"/><stop offset="1" stop-color="${A}" stop-opacity="0"/></linearGradient>` +
    `<pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="${A}" stroke-width=".5" opacity=".07"/></pattern>` +
    `<pattern id="scan" width="4" height="3" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="#000" opacity=".28"/></pattern>` +
    `<filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>` +
    `<filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="7"/></filter>${scene.defs}</defs>` +
    `<rect width="${W}" height="${H}" fill="#04060a"/><rect width="${W}" height="${H}" fill="url(#grid)"/>` +
    scene.body +
    `<rect width="${W}" height="${H}" fill="url(#vig)" pointer-events="none"/><rect width="${W}" height="${H}" fill="url(#scan)" pointer-events="none"/>` +
    `<rect width="${W}" height="20" fill="#000" opacity=".6"/>${line([0, 20], [W, 20], A, 0.6, 0.35)}` +
    txt(10, 13.5, `◢ CORTEX // ${title}`, { size: 8.5, fill: A, weight: 700 }) +
    txt(W / 2, 13.5, sub, { size: 7, fill: DIM, anchor: 'middle' }) +
    `<circle cx="${W - 82}" cy="10.5" r="2.6" fill="${DIM}" style="${anim('blink', 1200, now)}"/>` +
    txt(W - 76, 13.5, 'IDLE', { size: 7, fill: DIM }) +
    txt(W - 10, 13.5, clock(now), { size: 8, fill: '#fff', anchor: 'end' }) +
    `<rect y="${H - 16}" width="${W}" height="16" fill="#000" opacity=".6"/>${line([0, H - 16], [W, H - 16], A, 0.6, 0.3)}` +
    txt(10, H - 5, stats, { size: 7, fill: INK, opacity: 0.85 }) +
    txt(W - 10, H - 5, 'ZERO-TOKEN TELEMETRY', { size: 6.5, fill: A, anchor: 'end', opacity: 0.7 }) +
    corner(4, 24, 1, 1) + corner(W - 4, 24, -1, 1) + corner(4, H - 20, 1, -1) + corner(W - 4, H - 20, -1, -1) +
    '</svg>'
  )
}

function helix(c: Ctx): Scene {
  const { W, H, s, now } = c
  const pw = clamp(W * 0.15, 100, 150)
  const lw = clamp(W * 0.2, 120, 190)
  const xl = pw + 24
  const xr = W - lw - 24
  const cx = (xl + xr) / 2
  const R = Math.min(W * 0.085, (xr - xl) / 2 - 6)
  const yT = 44
  const yB = H - 34
  const P = 7200
  const N = 16
  const BK = 24
  const phiAt = (y: number): number => ((y - yT) / (yB - yT)) * TAU * 2.5
  const shiftOf = (phi: number): number => {
    const u = (phi + Math.PI / 2) / TAU
    return -(u - Math.floor(u)) * P
  }
  const nodeStyle = (phi: number): string => {
    const d = delayOf(P, now, shiftOf(phi))
    return `animation:hx ${P}ms ${SINE} infinite,hxd ${P}ms ${SINE} infinite;animation-delay:-${d}ms,-${d}ms`
  }
  const zoomStyle = (phi: number, y: number): string => anim('hxz', P, now, { shift: shiftOf(phi), origin: [cx, y], ease: SINE })
  const css =
    `@keyframes hx{0%,100%{transform:translateX(${f1(-R)}px)}50%{transform:translateX(${f1(R)}px)}}` +
    '@keyframes hxs{0%,100%{transform:scaleX(-1)}50%{transform:scaleX(1)}}' +
    '@keyframes hxd{0%,50%,100%{opacity:.55}25%{opacity:1}75%{opacity:.16}}' +
    '@keyframes hxz{0%,50%,100%{transform:scale(1)}25%{transform:scale(1.45)}75%{transform:scale(.62)}}'
  const ys = Array.from({ length: N }, (_, k) => yT + 10 + (k * (yB - yT - 20)) / (N - 1))
  const calls = [...s.calls].reverse().slice(0, N)

  let out = `<ellipse cx="${f1(cx)}" cy="${f1((yT + yB) / 2)}" rx="${f1(R * 1.9)}" ry="${f1((yB - yT) / 2)}" fill="url(#hglow)"/>`
  out += rising(c, 31, 26, CYAN, 1.2, 0.35, 21000) + rising(c, 32, 16, VIOLET, 1.8, 0.4, 33000)
  out += line([cx, yT - 4], [cx, yB + 4], VIOLET, 0.6, 0.25, ' stroke-dasharray="2 5"')

  const strand = (offset: number, color: string, size: number): string => {
    const buckets: Pt[][] = Array.from({ length: BK }, () => [])
    const M = 210
    for (let j = 0; j < M; j++) {
      const y = yT + ((yB - yT) * j) / (M - 1)
      const ph = (((phiAt(y) + offset) % TAU) + TAU) % TAU
      buckets[Math.floor((ph / TAU) * BK)]?.push([cx, y])
    }
    return buckets.map((pts, b) => dots(pts, color, size, 1, nodeStyle(((b + 0.5) / BK) * TAU))).join('')
  }
  out += strand(0, VIOLET, 3) + strand(Math.PI, CYAN, 3)

  ys.forEach((y, k) => {
    const call = calls[k]
    const color = call ? toolColor(call) : DIM
    const phi = phiAt(y)
    const live = call !== undefined && call.endedAt === undefined
    out += `<line x1="${f1(cx - R)}" y1="${f1(y)}" x2="${f1(cx + R)}" y2="${f1(y)}" stroke="${color}" stroke-width="${call ? 1.5 : 0.8}" opacity="${call ? 0.85 : 0.3}" style="${anim('hxs', P, now, { shift: shiftOf(phi), origin: [cx, y], ease: SINE })}"/>`
    out += `<circle cx="${f1(cx)}" cy="${f1(y)}" r="${call ? 2 : 1.2}" fill="${color}" opacity="${call ? 1 : 0.35}"${live ? ` style="${anim('pulse', 900, now)}"` : ''}/>`
    for (const [off, fill] of [[0, VIOLET], [Math.PI, CYAN]] as const) {
      out += `<g style="${nodeStyle(phi + off)}"><g style="${zoomStyle(phi + off, y)}"><circle cx="${f1(cx)}" cy="${f1(y)}" r="6" fill="${fill}" opacity=".18"/><circle cx="${f1(cx)}" cy="${f1(y)}" r="3.1" fill="${fill}"/><circle cx="${f1(cx)}" cy="${f1(y)}" r="1.2" fill="#fff"/></g></g>`
    }
  })

  const lx = W - lw - 10
  const nameChars = Math.floor((lw - 62) / 4.4)
  calls.slice(0, 8).forEach((call, k) => {
    const y = ys[k] ?? yT
    const color = toolColor(call)
    out += line([cx + R + 8, y], [lx - 4, y], color, 0.5, 0.35, ' stroke-dasharray="1 3"')
    out += `<circle cx="${f1(lx - 4)}" cy="${f1(y)}" r="1.6" fill="${color}"/>`
    out += txt(lx + 2, y + 2.6, cut(call.tool.toUpperCase(), 7), { size: 7, fill: color, weight: 700 })
    out += txt(lx + 40, y + 2.6, cut(call.target ? baseName(call.target) : '·', nameChars), { size: 6.8, fill: INK, opacity: 0.85 })
    out += txt(lx + lw - 2, y + 2.6, mark(call), { size: 7, fill: color, anchor: 'end' })
  })
  if (calls.length === 0) out += txt(lx + 2, (yT + yB) / 2, 'AWAITING SEQUENCE', { size: 7, fill: DIM })

  const tools = topTools(s, 6)
  const errors = s.calls.filter(x => x.isError).length
  const edits = s.calls.filter(x => EDITS.has(x.tool)).length
  const reads = s.calls.filter(x => READS.has(x.tool)).length
  out += panel(c, 10, 28, pw, 82, 'TOOL MIX', tools.length ? tools.map(([n, v]) => [n.toLowerCase(), fmt(v)] as const) : [['awaiting signal', '--']])
  out += bars(16, 116, pw - 12, 26, tools.length ? tools.map(([, v]) => v) : [3, 5, 2, 7, 4, 6], VIOLET)
  out += panel(c, 10, 150, pw, 72, 'ASSAY', [['rungs', String(Math.min(N, s.calls.length))], ['edits', String(edits)], ['reads', String(reads)], ['errors', String(errors)], ['turn', String(s.turn)]], CYAN)
  out += callout(c, [cx, ys[13] ?? yB], [lx, H - 76], 'BASE PAIRS / TOTAL', fmt(s.totalCalls), VIOLET)
  return { css, defs: `<radialGradient id="hglow"><stop offset="0" stop-color="${VIOLET}" stop-opacity=".22"/><stop offset=".6" stop-color="${VIOLET}" stop-opacity=".07"/><stop offset="1" stop-color="${VIOLET}" stop-opacity="0"/></radialGradient>`, body: out }
}

function radar(c: Ctx): Scene {
  const { W, H, s, now, A } = c
  const pw = clamp(W * 0.15, 100, 150)
  const Rr = Math.min((H - 60) / 2 - 10, W / 2 - pw - 34)
  const cx = W / 2
  const cy = H / 2 + 2
  const P = 6000
  const pol = (deg: number, d: number): Pt => [cx + d * Math.sin((deg * Math.PI) / 180), cy - d * Math.cos((deg * Math.PI) / 180)]
  const css =
    '@keyframes blip{0%{opacity:1;transform:scale(1.9)}9%{opacity:1;transform:scale(1)}70%,100%{opacity:.3;transform:scale(1)}}' +
    '@keyframes blipring{0%{opacity:.9;transform:scale(.4)}22%{opacity:0;transform:scale(2.6)}100%{opacity:0;transform:scale(2.6)}}' +
    '@keyframes blipfade{0%{opacity:1}60%,100%{opacity:.08}}'
  const defs = `<radialGradient id="scope" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${A}" stop-opacity=".16"/><stop offset=".7" stop-color="${A}" stop-opacity=".06"/><stop offset="1" stop-color="${A}" stop-opacity=".02"/></radialGradient>`

  let out = `<circle cx="${cx}" cy="${cy}" r="${f1(Rr * 1.12)}" fill="${A}" opacity=".06" filter="url(#soft)"/>`
  out += `<circle cx="${cx}" cy="${cy}" r="${f1(Rr)}" fill="url(#scope)" stroke="${A}" stroke-width="1.6" opacity=".95"/>`
  for (let i = 1; i <= 3; i++) out += `<circle cx="${cx}" cy="${cy}" r="${f1((Rr * i) / 4)}" fill="none" stroke="${A}" stroke-width=".6" opacity=".3"${i % 2 ? ' stroke-dasharray="2 4"' : ''}/>`
  let ticks = ''
  let cross = ''
  for (let d = 0; d < 360; d += 5) {
    const major = d % 30 === 0
    const [x0, y0] = pol(d, Rr)
    const [x1, y1] = pol(d, Rr + (major ? 7 : d % 10 === 0 ? 4.5 : 2.5))
    ticks += `M${f1(x0)} ${f1(y0)}L${f1(x1)} ${f1(y1)}`
    if (major) {
      const [tx, ty] = pol(d, Rr + 15)
      out += txt(tx, ty + 2, String(d).padStart(3, '0'), { size: 6, fill: A, anchor: 'middle', opacity: 0.75 })
    }
    if (d % 45 === 0 && d < 180) {
      const [ax, ay] = pol(d, Rr)
      const [bx, by] = pol(d + 180, Rr)
      cross += `M${f1(ax)} ${f1(ay)}L${f1(bx)} ${f1(by)}`
    }
  }
  out += `<path d="${ticks}" stroke="${A}" stroke-width=".8" opacity=".8" fill="none"/><path d="${cross}" stroke="${A}" stroke-width=".5" opacity=".22" fill="none"/>`
  for (let i = 1; i <= 3; i++) out += txt(cx + 3, cy - (Rr * i) / 4 - 2, `${i * 25}`, { size: 5.5, fill: A, opacity: 0.5 })

  const rand = rng(5)
  const clutter: Pt[] = []
  for (let i = 0; i < 70; i++) {
    const a = rand() * 360
    clutter.push(pol(a, Math.sqrt(rand()) * Rr * 0.98))
  }
  out += dots(clutter, A, 1, 0.22)

  const SLICES = 30
  const SPAN = 95
  const arc = (a0: number, a1: number): string => {
    const [x0, y0] = pol(a0, Rr)
    const [x1, y1] = pol(a1, Rr)
    return `M${cx} ${cy}L${f1(x0)} ${f1(y0)}A${f1(Rr)} ${f1(Rr)} 0 0 0 ${f1(x1)} ${f1(y1)}Z`
  }
  let wedge = ''
  for (let k = 0; k < SLICES; k++) {
    const o = 0.55 * Math.pow(1 - k / SLICES, 2.2)
    wedge += `<path d="${arc(-(k * SPAN) / SLICES, -((k + 1) * SPAN) / SLICES - 1.4)}" fill="${A}" opacity="${f1(o * 100) / 100}"/>`
  }
  const [tipx, tipy] = pol(0, Rr)
  const sweep = `<g style="${anim('spin', P, now, { origin: [cx, cy] })}">${wedge}<line x1="${cx}" y1="${cy}" x2="${f1(tipx)}" y2="${f1(tipy)}" stroke="#d8ffe6" stroke-width="1.4" filter="url(#glow)"/></g>`

  const files = s.files.slice(0, 28)
  const info = files.map((f, i) => {
    const brg = hash(f.path) % 360
    const range = clamp(0.14 + 0.8 * (i / Math.max(1, files.length - 1)) + ((hash(f.name) % 7) - 3) * 0.008, 0.1, 0.96)
    return { f, brg, range, p: pol(brg, Rr * range), heat: f.reads + f.edits }
  })
  const hottest = info.reduce<(typeof info)[number] | undefined>((best, x) => (best === undefined || x.heat > best.heat ? x : best), undefined)
  const labelled = new Set([...info].sort((a, b) => b.heat - a.heat).slice(0, 6).map(x => x.f.path))
  let blips = ''
  for (const { f, brg, p, heat } of info) {
    const shift = (brg / 360) * P
    const color = f.edits > 0 ? '#eaffef' : A
    const r = 2.4 + Math.min(3, Math.log2(1 + heat) * 0.7)
    blips += `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1(r * 2.8)}" fill="none" stroke="${color}" stroke-width=".8" style="${anim('blipring', P, now, { shift, origin: p })}"/>`
    blips += `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1(r)}" fill="${color}" style="${anim('blip', P, now, { shift, origin: p })}"/>`
    if (labelled.has(f.path)) blips += txt(p[0] + r + 3, p[1] - 3, cut(f.name, 16), { size: 6, fill: color, style: anim('blipfade', P, now, { shift }) })
  }
  out += sweep + blips
  out += `<circle cx="${cx}" cy="${cy}" r="2.4" fill="#fff"/><circle cx="${cx}" cy="${cy}" r="5" fill="none" stroke="${A}" stroke-width=".8" opacity=".7"/>`
  if (files.length === 0) out += txt(cx, cy + Rr * 0.55, 'NO CONTACTS', { size: 8, fill: A, anchor: 'middle', style: anim('pulse', 2600, now, { ease: 'ease-in-out' }) })

  const list = info.map(({ f, brg }, i) => [`${two(i + 1)} ${f.name}`, `${String(brg).padStart(3, '0')}°`] as const)
  out += panel(c, 10, 28, pw, H - 60, 'CONTACTS', list.length ? list : [['no contacts', '--']])

  const rx = W - pw - 10
  const edited = s.files.filter(f => f.edits > 0).length
  const since = s.lastEventAt > 0 ? `${Math.max(0, Math.round((now - s.lastEventAt) / 1000))}s` : '--'
  out += panel(c, rx, 28, pw, 104, 'BEARING / RANGE', [
    ['sweep', `${P / 1000}s`],
    ['contacts', String(s.files.length)],
    ['edited', String(edited)],
    ['read-only', String(s.files.length - edited)],
    ['hot brg', hottest ? `${String(hottest.brg).padStart(3, '0')}°` : '--'],
    ['hot rng', hottest ? hottest.range.toFixed(2) : '--'],
    ['last act', since],
    ['calls', fmt(s.totalCalls)],
  ])
  if (hottest) out += callout(c, hottest.p, [rx, 148], 'HOT CONTACT', cut(hottest.f.name, Math.floor((pw - 12) / 5.6)))
  return { css, defs, body: out }
}

function terrain(c: Ctx): Scene {
  const { W, H, s, now } = c
  const cx = W / 2
  const hy = r0(H * 0.43)
  const G = H - hy
  const K = 6
  const N = 26
  const q = 1.14
  const D0 = (G * 1.08) / Math.pow(q, N - 1)
  const dyAt = (j: number): number => D0 * Math.pow(q, j)
  const Q = Math.pow(q, K)
  const PT = 4200
  const NS = 101
  const Xi = (W * 0.36) / dyAt(K)
  const sr = Math.min(W * 0.11, hy * 0.45)
  const sy = hy - sr * 0.25
  const ax = W - 60
  const ay = r0(H * 0.2)
  const ah = r0(H * 0.5)
  const css = `@keyframes fwd{to{transform:scale(${f1(Q * 1000) / 1000})}}@keyframes tape{to{transform:translateY(40px)}}@keyframes sunpulse{0%,100%{opacity:.5}50%{opacity:.85}}`
  const defs =
    `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#04060a"/><stop offset=".7" stop-color="#0a1736"/><stop offset="1" stop-color="#1b2a5e"/></linearGradient>` +
    `<linearGradient id="sun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe3a3"/><stop offset=".5" stop-color="${AMBER}"/><stop offset="1" stop-color="#ff4d6d"/></linearGradient>` +
    `<linearGradient id="fog" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#04060a" stop-opacity="1"/><stop offset="${f1(Math.pow(q, -5) * 100) / 100}" stop-color="#04060a" stop-opacity=".97"/><stop offset="1" stop-color="#04060a" stop-opacity="0"/></linearGradient>` +
    `<linearGradient id="mtn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16295c"/><stop offset="1" stop-color="#050a18"/></linearGradient>` +
    `<clipPath id="sunclip"><circle cx="${cx}" cy="${r0(sy)}" r="${r0(sr)}"/></clipPath>` +
    `<clipPath id="altclip"><rect x="${ax}" y="${ay}" width="50" height="${ah}"/></clipPath>`

  let out = `<rect y="20" width="${W}" height="${hy - 20}" fill="url(#sky)"/>`
  const rand = rng(77)
  const stars: Pt[][] = [[], [], []]
  for (let i = 0; i < 90; i++) stars[i % 3]?.push([rand() * W, 24 + rand() * (hy * 0.8)])
  stars.forEach((pts, i) => (out += dots(pts, '#cfe0ff', 1.1, 0.8, anim('pulse', 2600 + i * 900, now, { shift: i * 700, ease: 'ease-in-out' }))))

  out += `<circle cx="${cx}" cy="${r0(sy)}" r="${f1(sr * 1.7)}" fill="${AMBER}" filter="url(#soft)" style="${anim('sunpulse', 5000, now, { ease: 'ease-in-out' })}"/>`
  out += `<circle cx="${cx}" cy="${r0(sy)}" r="${r0(sr)}" fill="url(#sun)"/><g clip-path="url(#sunclip)">`
  for (let i = 0; i < 8; i++) out += `<rect x="${r0(cx - sr)}" y="${f1(sy + sr * 0.05 + i * sr * 0.13)}" width="${r0(sr * 2)}" height="${f1(0.8 + i * 0.75)}" fill="#04060a"/>`
  out += '</g>'

  const tools = topTools(s, 4)
  const slots = [0.46, 0.6, 0.34, 0.74]
  const maxCount = Math.max(1, ...tools.map(([, v]) => v))
  const peaks = tools.map(([name, count], i) => ({ name, count, x: W * (slots[i] ?? 0.5), h: hy * (0.14 + 0.4 * Math.pow(count / maxCount, 0.8)), w: W * (0.07 + 0.05 * (count / maxCount)) }))
  const base = (x: number): number => hy * 0.045 * (1 + Math.sin(x * 0.045) * 0.5 + Math.sin(x * 0.13 + 1) * 0.35)
  const hillY = (x: number): number =>
    hy - base(x) - peaks.reduce((m, p) => Math.max(m, p.h * Math.pow(Math.max(0, 1 - Math.abs(x - p.x) / p.w), 1.25) * (1 + 0.05 * Math.sin(x * 0.7))), 0)
  let ridge = `M0 ${hy}`
  for (let x = 0; x <= W; x += 4) ridge += `L${x} ${f1(hillY(x))}`
  out += `<path d="${ridge}L${W} ${hy}Z" fill="url(#mtn)" stroke="${BLUE}" stroke-width="1" opacity=".95"/>`
  let facets = ''
  for (const p of peaks) for (const f of [-0.7, -0.35, 0, 0.35, 0.7]) facets += `M${f1(p.x)} ${f1(hillY(p.x))}L${f1(p.x + f * p.w)} ${hy}`
  out += `<path d="${facets}" stroke="${BLUE}" stroke-width=".6" opacity=".4" fill="none"/>`
  for (const p of peaks) {
    const ty = hillY(p.x)
    out += line([p.x, ty - 3], [p.x, ty - 12], AMBER, 0.7, 0.8)
    out += `<path d="M${f1(p.x - 3)} ${f1(ty)}L${f1(p.x)} ${f1(ty - 5)}L${f1(p.x + 3)} ${f1(ty)}Z" fill="${AMBER}"/>`
    out += txt(p.x, ty - 24, cut(p.name.toUpperCase(), 10), { size: 7, fill: AMBER, anchor: 'middle', weight: 700 })
    out += txt(p.x, ty - 15.5, fmt(p.count), { size: 6.5, fill: '#fff', anchor: 'middle' })
  }
  if (peaks.length === 0) out += txt(cx, hy - hy * 0.3, 'AWAITING ELEVATION DATA', { size: 7, fill: DIM, anchor: 'middle' })

  out += `<rect y="${hy}" width="${W}" height="${G}" fill="#04060a"/>`
  const ph = [0.7, 1.9, 3.1]
  const hgt = (xi: number, jm: number): number => {
    const ridged = (lam: number, g: number, p: number): number => 1 - Math.abs(Math.sin((TAU * xi) / lam + p + (TAU * g * jm) / K))
    const h = 0.55 * ridged(2.3, 1, ph[0] ?? 0) + 0.3 * ridged(1.05, 2, ph[1] ?? 0) + 0.15 * ridged(0.5, 3, ph[2] ?? 0)
    const m = clamp((Math.abs(xi) - 0.35) / 0.9, 0, 1)
    return h * m * m * (3 - 2 * m)
  }
  let rows = ''
  for (let j = 0; j < N; j++) {
    const dy = dyAt(j)
    let d = ''
    let top = ''
    const jm = j % K
    for (let i = 0; i < NS; i++) {
      const t = (i / (NS - 1)) * 2 - 1
      const xi = Xi * Math.sign(t) * Math.pow(Math.abs(t), 1.7)
      const h = hgt(xi, jm)
      const x = r0(cx + xi * dy)
      const y = r0(hy + dy - h * dy * 0.42)
      d += `${i === 0 ? 'M' : 'L'}${x} ${y}`
      if (h > 0.8 && Math.abs(x - cx) < W * 0.7) top += `M${x} ${y}h0`
    }
    const accent = jm === 0
    rows += `<path d="${d}V${r0(hy + G * 9)}H${r0(cx - Xi * dy)}Z" fill="#050b16" stroke="${accent ? AMBER : BLUE}" stroke-width="${accent ? 1.1 : 0.9}" stroke-opacity="${accent ? 0.9 : 0.75}" vector-effect="non-scaling-stroke"/>`
    if (top) rows += `<path d="${top}" stroke="${AMBER}" stroke-width="2.4" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`
  }
  out += `<g style="${anim('fwd', PT, now, { origin: [cx, hy] })}">${rows}</g>`
  out += `<rect y="${hy}" width="${W}" height="${f1(dyAt(K + 5))}" fill="url(#fog)"/>`
  out += `<rect y="${hy - 22}" width="${W}" height="44" fill="url(#band)"/>${line([0, hy], [W, hy], AMBER, 1.2, 0.9, ' filter="url(#glow)"')}`

  const recent = s.calls.filter(x => now - x.startedAt < 60000).length
  const errors = s.calls.filter(x => x.isError).length
  const pw = clamp(W * 0.14, 100, 140)
  out += panel(c, 10, 28, pw, 82, 'TELEMETRY', [['calls/min', String(recent)], ['errors', String(errors)], ['files', String(s.files.length)], ['turn', String(s.turn)], ['context', pct(s.usage.contextPct)], ['spend', usd(s.usage.costUsd)]], BLUE)

  let tape = ''
  for (let y = -40; y < ah + 40; y += 8) tape += `M${ax + 50} ${ay + y}h${(y / 8) % 5 === 0 ? -14 : -7}`
  out += box(ax, ay, 50, ah, AMBER) + `<g clip-path="url(#altclip)"><path d="${tape}" stroke="${AMBER}" stroke-width="1" opacity=".7" style="${anim('tape', 2400, now)}"/></g>`
  const value = fmt(s.totalCalls)
  const my = ay + ah / 2
  out += txt(ax + 25, ay - 4, 'ALT / CALLS', { size: 5.5, fill: AMBER, anchor: 'middle', opacity: 0.8 })
  out += `<rect x="${ax - 4}" y="${f1(my - 9)}" width="44" height="18" fill="#04060a" stroke="${AMBER}" stroke-width="1"/><path d="M${ax + 40} ${f1(my - 5)}L${ax + 47} ${f1(my)}L${ax + 40} ${f1(my + 5)}Z" fill="${AMBER}"/>`
  out += txt(ax + 18, my + 3.8, value, { size: clamp(80 / value.length, 6, 11), fill: '#fff', anchor: 'middle', weight: 700 })
  return { css, defs, body: out }
}

export function scene2Svg(index: number, s: Snapshot, now: number, width: number): string {
  const i = ((Math.floor(index) % SCENES2.length) + SCENES2.length) % SCENES2.length
  const W = r0(clamp(width, 480, 1000))
  const make = (A: string): Ctx => ({ W, H: r0(W * 0.62), now, s, A })
  if (i === 0) return frame(make(VIOLET), width, 'HELIX', 'SEQUENCE ASSEMBLY · RECENT TOOL CALLS', helix(make(VIOLET)))
  if (i === 1) return frame(make(GREEN), width, 'RADAR', 'FILE CONTACTS · 6.0s SWEEP', radar(make(GREEN)))
  return frame(make(AMBER), width, 'TERRAIN', 'ELEVATION MODEL · TOOL PEAKS', terrain(make(AMBER)))
}
