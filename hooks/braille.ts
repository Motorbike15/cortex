export type TermProps = {
  mode: 'live' | 'idle'
  scene: 'vortex' | 'constellation' | 'city' | 'signal'
  status: string
  intensity: number
  accent: string
  labels: string[]
}

export type Canvas = { cols: number; rows: number; cells: Uint8Array }

const BITS = [[0x01, 0x02, 0x04, 0x40], [0x08, 0x10, 0x20, 0x80]] as const
const BLANK = 0x2800

export const makeCanvas = (cols: number, rows: number): Canvas => ({ cols, rows, cells: new Uint8Array(Math.max(0, cols * rows)) })

export const plot = (c: Canvas, x: number, y: number): void => {
  const dx = Math.floor(x)
  const dy = Math.floor(y)
  if (!(dx >= 0 && dy >= 0 && dx < c.cols * 2 && dy < c.rows * 4)) return
  const i = (dy >> 2) * c.cols + (dx >> 1)
  c.cells[i] = (c.cells[i] ?? 0) | (BITS[dx & 1]?.[dy & 3] ?? 0)
}

export const rows = (c: Canvas): string[] => {
  const out: string[] = []
  for (let r = 0; r < c.rows; r++) {
    let s = ''
    for (let k = 0; k < c.cols; k++) s += String.fromCharCode(BLANK + (c.cells[r * c.cols + k] ?? 0))
    out.push(s)
  }
  return out
}

const rng = (seed: number) => {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const line = (c: Canvas, x0: number, y0: number, x1: number, y1: number, step = 1) => {
  let x = Math.round(x0)
  let y = Math.round(y0)
  const ex = Math.round(x1)
  const ey = Math.round(y1)
  const dx = Math.abs(ex - x)
  const dy = -Math.abs(ey - y)
  const sx = x < ex ? 1 : -1
  const sy = y < ey ? 1 : -1
  let err = dx + dy
  for (let n = 0; n < 4096; n++) {
    if (n % step === 0) plot(c, x, y)
    if (x === ex && y === ey) break
    const e2 = 2 * err
    if (e2 >= dy) { err += dy; x += sx }
    if (e2 <= dx) { err += dx; y += sy }
  }
}

const blob = (c: Canvas, x: number, y: number, r: number) => {
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r + 1) plot(c, x + i, y + j)
}

const TAU = Math.PI * 2

const live = (c: Canvas, t: number, k: number) => {
  const W = c.cols * 2
  const H = c.rows * 4
  const cx = W / 2
  const cy = H / 2
  const R = Math.min(W / 2, H) * 0.9
  const rnd = rng(11)
  const n = Math.round(50 + k * 450)
  const w = 0.015 + k * 0.1
  for (let i = 0; i < n; i++) {
    const r = 0.12 + rnd() * 0.88
    const a0 = rnd() * TAU
    const a = a0 + r * 4 + (t * w) / (0.3 + r)
    plot(c, cx + Math.cos(a) * r * R * 1.9, cy + Math.sin(a) * r * R * 0.9 * 0.5 * 1.9 * 0.55)
  }
  for (let o = 0; o < 2; o++) {
    const tilt = o ? -0.5 : 0.5
    const rx = (W / 2 - 2) * (o ? 0.62 : 0.98)
    const ry = (H / 2 - 2) * (o ? 0.8 : 0.45)
    for (let s = 0; s < 120; s++) {
      const a = (s / 120) * TAU
      const ex = Math.cos(a) * rx
      const ey = Math.sin(a) * ry
      plot(c, cx + ex * Math.cos(tilt) - ey * Math.sin(tilt) * 0.6, cy + ex * Math.sin(tilt) * 0.3 + ey * Math.cos(tilt))
    }
    const a = t * (0.05 + k * 0.1) * (o ? -1 : 1)
    const ex = Math.cos(a) * rx
    const ey = Math.sin(a) * ry
    blob(c, cx + ex * Math.cos(tilt) - ey * Math.sin(tilt) * 0.6, cy + ex * Math.sin(tilt) * 0.3 + ey * Math.cos(tilt), 1)
  }
  blob(c, cx, cy, 2 + Math.round(Math.sin(t * 0.3) * k))
}

const vortex = (c: Canvas, t: number, k: number) => {
  const W = c.cols * 2
  const H = c.rows * 4
  const cx = W / 2
  const cy = H / 2
  const R = W / 2 - 1
  const rnd = rng(23)
  const n = Math.round(60 + k * 340)
  for (let i = 0; i < n; i++) {
    const r = 0.1 + rnd() * 0.9
    const a = rnd() * TAU + (t * (0.04 + k * 0.08)) / Math.sqrt(r)
    plot(c, cx + Math.cos(a) * r * R, cy + 2 + Math.sin(a) * r * R * 0.28)
  }
  for (let s = 0; s < 4; s++) {
    for (let p = 0; p < 40; p++) {
      const u = p / 40
      const a = (s / 4) * TAU + u * 5 + t * 0.07
      const rr = (1 - u) * R * 0.8 + 2
      plot(c, cx + Math.cos(a) * rr, cy + 2 - u * (cy - 1) * 1.1 + Math.sin(a) * rr * 0.28 * u)
    }
  }
  blob(c, cx, cy + 2, 1)
}

const constellation = (c: Canvas, t: number, k: number, labels: string[]): [number, number][] => {
  const W = c.cols * 2
  const H = c.rows * 4
  const rnd = rng(37)
  for (let g = 0; g < 6; g++) {
    const gx = rnd() * W
    const gy = rnd() * H
    const vx = (rnd() - 0.5) * 0.5
    const vy = (rnd() - 0.5) * 0.3
    for (let i = 0; i < 14; i++) {
      const ox = (rnd() - 0.5) * 14
      const oy = (rnd() - 0.5) * 8
      const x = (((gx + ox + t * vx) % W) + W) % W
      const y = (((gy + oy + t * vy) % H) + H) % H
      plot(c, x, y)
    }
  }
  const nodes: [number, number][] = [[W / 2, H / 2]]
  const count = Math.max(2, Math.min(5, labels.length || 4))
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + 0.4
    nodes.push([W / 2 + Math.cos(a) * (W * 0.38) + Math.sin(t * 0.07 + i) * 2, H / 2 + Math.sin(a) * (H * 0.38) + Math.cos(t * 0.05 + i) * 1.5])
  }
  for (let i = 1; i < nodes.length; i++) {
    const a = nodes[i] as [number, number]
    const h = nodes[0] as [number, number]
    line(c, h[0], h[1], a[0], a[1], 3)
    const b = nodes[i % (nodes.length - 1) + 1] as [number, number]
    line(c, a[0], a[1], b[0], b[1], 3)
    blob(c, a[0], a[1], 1)
  }
  blob(c, W / 2, H / 2, 2 + (Math.floor(t / 4) % 2) + Math.round(k))
  return nodes.slice(1)
}

const city = (c: Canvas, t: number) => {
  const W = c.cols * 2
  const H = c.rows * 4
  const N = 7
  const sp = Math.max(2, Math.min(W / (N * 2.4), H / (N * 0.9)))
  const rnd = rng(53)
  for (let gy = 0; gy < N; gy++) {
    for (let gx = 0; gx < N; gx++) {
      const h = (1 + Math.floor(rnd() * 5) + (gx + gy === N - 1 ? 2 : 0)) * sp * 0.55
      const sx = W / 2 + (gx - gy) * sp
      const sy = H * 0.3 + (gx + gy) * sp * 0.5
      const w = sp * 0.45
      line(c, sx, sy, sx, sy - h, 2)
      line(c, sx - w, sy - w * 0.5, sx - w, sy - w * 0.5 - h, 3)
      line(c, sx + w, sy - w * 0.5, sx + w, sy - w * 0.5 - h, 3)
      line(c, sx - w, sy - w * 0.5 - h, sx, sy - h - w, 2)
      line(c, sx, sy - h - w, sx + w, sy - w * 0.5 - h, 2)
    }
  }
  const sy = (t * 2) % H
  for (let x = t % 2; x < W; x += 2) plot(c, x, sy)
}

const signal = (c: Canvas, t: number, k: number) => {
  const W = c.cols * 2
  const H = c.rows * 4
  const cx = W / 2
  const cy = H / 2
  const K = 7
  for (let side = 0; side < 2; side++) {
    const y0 = side ? H - 1 : 0
    for (let i = 0; i < K; i++) {
      const x0 = ((i + 0.5) / K) * W
      const px = (u: number) => (1 - u) * (1 - u) * x0 + 2 * u * (1 - u) * x0 + u * u * cx
      const py = (u: number) => (1 - u) * (1 - u) * y0 + 2 * u * (1 - u) * (y0 + (cy - y0) * 0.9) + u * u * cy
      for (let s = 0; s <= 50; s++) plot(c, px(s / 50), py(s / 50))
      const u = (t * (0.02 + k * 0.03) + i * 0.137 + side * 0.5) % 1
      blob(c, px(u), py(u), 1)
    }
  }
  const len = 3 + Math.abs(Math.sin(t * 0.2)) * (3 + k * 5)
  for (let a = 0; a < 12; a++) {
    const ang = (a / 12) * TAU + t * 0.03
    line(c, cx, cy, cx + Math.cos(ang) * len * 1.6, cy + Math.sin(ang) * len * 0.8)
  }
  blob(c, cx, cy, 1)
}

const put = (grid: string[][], r: number, col: number, text: string) => {
  const row = grid[r]
  if (!row) return
  const chars = [...text]
  for (let i = 0; i < chars.length; i++) if (col + i >= 0 && col + i < row.length) row[col + i] = chars[i] as string
}

export const frame = (p: TermProps, t: number, cols: number, nrows: number): string[] => {
  if (cols <= 0 || nrows <= 0) return Array.from({ length: Math.max(0, nrows) }, () => '')
  const c = makeCanvas(cols, nrows)
  const k = Math.max(0, Math.min(1, Number.isFinite(p.intensity) ? p.intensity : 0))
  const labels = p.labels.slice(0, 8)
  let nodes: [number, number][] = []
  if (p.mode === 'live') live(c, t, k)
  else if (p.scene === 'vortex') vortex(c, t, k)
  else if (p.scene === 'constellation') nodes = constellation(c, t, k, labels)
  else if (p.scene === 'city') city(c, t)
  else signal(c, t, k)
  const grid = rows(c).map(s => [...s])
  if (p.mode === 'live') {
    const rx = Math.max(1, cols / 2 - 2)
    const ry = Math.max(1, (nrows - 3) / 2)
    labels.forEach((l, i) => {
      const a = (i / labels.length) * TAU + t * 0.004
      const r = Math.max(1, Math.min(nrows - 1, Math.round(nrows / 2 + Math.sin(a) * ry)))
      const text = [...l].slice(0, Math.max(1, cols - 2)).join('')
      const col = Math.max(0, Math.min(cols - [...text].length, Math.round(cols / 2 + Math.cos(a) * rx - [...text].length / 2)))
      put(grid, r, col, text)
    })
  } else if (p.scene === 'constellation') {
    nodes.forEach(([x, y], i) => {
      const l = labels[i]
      if (!l) return
      const text = [...l].slice(0, Math.max(1, cols - 2)).join('')
      const col = Math.min(cols - [...text].length, Math.floor(x / 2) + 2)
      put(grid, Math.max(1, Math.min(nrows - 1, Math.floor(y / 4))), Math.max(0, col), text)
    })
  }
  put(grid, 0, 0, [...p.status].slice(0, cols).join(''))
  return grid.map(r => r.join(''))
}
