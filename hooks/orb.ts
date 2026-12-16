export type OrbProps = { status: 'idle' | 'thinking' | 'writing' | 'tool'; label: string; color: string; calls: number }

const W = 8
const BITS = [[0x01, 0x08], [0x02, 0x10], [0x04, 0x20], [0x40, 0x80]] as const
const C = (W - 1) / 2

const lit = (p: OrbProps, t: number, x: number, y: number) => {
  const dx = x - C
  const dy = y - C
  const d = Math.hypot(dx, dy)
  const a = Math.atan2(dy, dx)
  if (p.status === 'thinking') {
    const arm = (a - d * 1.1 - t * 0.9) % Math.PI
    return d < 3.9 && Math.min(Math.abs(arm), Math.PI - Math.abs(arm)) < 0.55
  }
  if (p.status === 'writing') {
    const head = Math.cos(a - t * 0.25) > 0.9
    return (d > 2.2 && d < 3.7 && head) || d < 1.1
  }
  if (p.status === 'tool') {
    const r = 0.8 + 3 * ((t % 6) / 5)
    return d < 1 || Math.abs(d - r) < 0.75
  }
  return d < 1.7 + 0.9 * Math.sin(t * 0.2) || (d > 2.8 && Math.cos(a - t * 0.4) > 0.97)
}

const cell = (p: OrbProps, t: number, cx: number, cy: number) => {
  let v = 0
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 2; c++) {
      if (lit(p, t, cx * 2 + c, cy * 4 + r)) v |= BITS[r]?.[c] ?? 0
    }
  }
  return String.fromCharCode(0x2800 + v)
}

const fit = (text: string, room: number) => {
  const chars = [...text.replace(/\s+/g, ' ').trim()]
  if (chars.length <= room) return chars.join('').padEnd(room)
  return room < 1 ? '' : `${chars.slice(0, room - 1).join('')}…`
}

export function orbFrame(p: OrbProps, t: number, cols: number): string[] {
  const room = Math.max(0, cols - 5)
  const orb = (row: number) => [0, 1, 2, 3].map(cx => cell(p, t, cx, row)).join('')
  const second = p.calls > 0 ? `×${p.calls}` : ''
  return [`${orb(0)} ${fit(p.label, room)}`, `${orb(1)} ${fit(second, room)}`]
}
