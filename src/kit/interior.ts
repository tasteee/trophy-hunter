// Procedural house interiors: a floor plan fitted to the footprint (living room at the front door, kitchen,
// bedrooms and baths behind it), kit partition walls with doorways, a chimney and fireplace, a Christmas tree with
// presents, simple furniture, and lights that are on in some rooms and off in others.
import { Mesh3, type P3 } from './mesh3'
import { wallSolids, type OpeningProfiles, type Wall } from './fixture-room'

const T = 0.00635
const INSET = 0.16 // inside face of the exterior wall

export type Side = 'v0' | 'v1' | 'u0' | 'u1'
export type InteriorInput = {
  main: Mesh3
  glow: Mesh3
  box: { ang: number; u0: number; u1: number; v0: number; v1: number }
  front: Side
  baseY: number
  floorTicks: number
  floors: number
  wallTopM: number // height of the walls above baseY, metres
  chimneyTopM: number
  rnd: () => number
  wallColor: number[]
  /** Library models the interior places (the Christmas tree), for the caller to load. */
  models?: { model: string; position: P3; yaw: number }[]
}

const christmasTree = 'christmas-starter/christmas-tree-decorated-fir.glb'

type Room = { kind: 'living' | 'kitchen' | 'bed' | 'bath'; x0: number; y0: number; x1: number; y1: number; lit: boolean }
type Part = { vertical: boolean; pos: number; from: number; to: number; doors: number[]; wide?: boolean }

const passageKey = 'passage.32x80.partition.v1'
const wideKey = 'passage.60x80.partition.v1'
const partitionProfiles: OpeningProfiles = {
  [passageKey]: { width: 128, height: 320, wall: 'wall.partition.4in.v1', kind: 'passage' },
  [wideKey]: { width: 240, height: 320, wall: 'wall.partition.4in.v1', kind: 'passage' },
}

export function sideFacing(box: InteriorInput['box'], mid: { u: number; v: number }): Side {
  const d: [Side, number][] = [['v0', Math.abs(mid.v - box.v0)], ['v1', Math.abs(mid.v - box.v1)],
    ['u0', Math.abs(mid.u - box.u0)], ['u1', Math.abs(mid.u - box.u1)]]
  return d.sort((a, b) => a[1] - b[1])[0][0]
}

const palettes = {
  plain: { couch: [[0.42, 0.34, 0.28], [0.35, 0.4, 0.45], [0.5, 0.32, 0.3]], rug: [0.55, 0.45, 0.35], wood: [0.45, 0.32, 0.22] },
  cluttered: { couch: [[0.6, 0.35, 0.25], [0.3, 0.45, 0.4], [0.65, 0.5, 0.2]], rug: [0.6, 0.3, 0.35], wood: [0.4, 0.28, 0.2] },
  minimal: { couch: [[0.8, 0.8, 0.78], [0.25, 0.25, 0.27]], rug: [0.85, 0.84, 0.8], wood: [0.7, 0.6, 0.45] },
  fancy: { couch: [[0.2, 0.3, 0.45], [0.45, 0.15, 0.2], [0.2, 0.38, 0.3]], rug: [0.5, 0.12, 0.15], wood: [0.25, 0.15, 0.1] },
}
type Style = keyof typeof palettes

function planRooms(W: number, D: number, rnd: () => number, upper: boolean, dark: boolean): { rooms: Room[]; parts: Part[] } {
  const sqft = W * D * 10.764
  const lit = () => !dark && rnd() < 0.55
  const rooms: Room[] = []
  const parts: Part[] = []
  const front = upper ? 'bed' : 'living'
  if (W < 3.4 || D < 3.4 || sqft < 330) {
    rooms.push({ kind: front, x0: 0, y0: 0, x1: W, y1: D, lit: !dark })
    return { rooms, parts }
  }
  const df = Math.max(3.4, Math.min(5.2, D * 0.5))
  const rearDepth = D - df
  const hasRear = rearDepth >= 2.6
  const bandD = hasRear ? df : D
  // Front band: living room (with the front door) and, when wide enough, a kitchen beside it.
  if (W >= 7.5 && !upper) {
    const wl = Math.max(4.2, Math.min(W - 2.8, W * 0.6))
    rooms.push({ kind: 'living', x0: 0, y0: 0, x1: wl, y1: bandD, lit: !dark })
    rooms.push({ kind: 'kitchen', x0: wl, y0: 0, x1: W, y1: bandD, lit: lit() })
    parts.push({ vertical: true, pos: wl, from: 0, to: bandD, doors: [bandD / 2], wide: true })
  } else {
    rooms.push({ kind: front, x0: 0, y0: 0, x1: W, y1: bandD, lit: !dark })
  }
  if (hasRear) {
    let beds = sqft < 700 ? 1 : Math.max(1, Math.min(4, Math.floor((sqft - 600) / 380) + 1))
    let baths = sqft < 700 ? 1 : sqft > 1500 ? 2 : 1
    while (beds * 2.8 + baths * 2.1 > W && (beds > 1 || baths > 0)) { if (beds > 1) beds--; else baths-- }
    const kinds: Room['kind'][] = []
    for (let i = 0; i < beds; i++) kinds.push('bed')
    for (let i = 0; i < baths; i++) kinds.splice(1 + Math.floor(rnd() * kinds.length), 0, 'bath')
    const fixed = kinds.filter((k) => k === 'bath').length * 2.1
    const bedW = (W - fixed) / Math.max(1, beds)
    let x = 0
    const doors: number[] = []
    kinds.forEach((kind, i) => {
      const w = kind === 'bath' ? 2.1 : bedW
      rooms.push({ kind, x0: x, y0: df, x1: x + w, y1: D, lit: lit() })
      doors.push(x + w / 2)
      x += w
      if (i < kinds.length - 1) parts.push({ vertical: true, pos: x, from: df, to: D, doors: [] })
    })
    parts.push({ vertical: false, pos: df, from: 0, to: W, doors })
  }
  return { rooms, parts }
}

export function buildInterior(input: InteriorInput) {
  const { main, glow, box, front, baseY, floorTicks, floors, rnd } = input
  const c = Math.cos(box.ang), s = Math.sin(box.ang)
  const alongU = front === 'v0' || front === 'v1'
  const W = (alongU ? box.u1 - box.u0 : box.v1 - box.v0) - 2 * INSET
  const D = (alongU ? box.v1 - box.v0 : box.u1 - box.u0) - 2 * INSET
  if (W < 2.6 || D < 2.6) return
  const flip = rnd() < 0.5 // mirror left-right so houses are not all alike
  const fx = (x: number) => (flip ? W - x : x)
  // Interior (X across the front, Y inward from the front wall, Z up) to world.
  const world = (x: number, y: number, z: number): P3 => {
    const X = fx(x)
    let u: number, v: number
    switch (front) {
      case 'v0': u = box.u0 + INSET + X; v = box.v0 + INSET + y; break
      case 'v1': u = box.u0 + INSET + X; v = box.v1 - INSET - y; break
      case 'u0': v = box.v0 + INSET + X; u = box.u0 + INSET + y; break
      default: v = box.v0 + INSET + X; u = box.u1 - INSET - y
    }
    return [u * c - v * s, baseY + z, u * s + v * c]
  }
  const axis = (dx: number, dy: number, dz: number): P3 => {
    const a = world(0, 0, 0), b = world(dx, dy, dz)
    const d: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const l = Math.hypot(...d) || 1
    return [d[0] / l, d[1] / l, d[2] / l]
  }
  const ax = [axis(1, 0, 0), axis(0, 1, 0), axis(0, 0, 1)]
  const neg = (p: P3): P3 => [-p[0], -p[1], -p[2]]
  const put = (m: Mesh3, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col: number[], topCol?: number[]) => {
    const w = (x: number, y: number, z: number) => world(x, y, z)
    const q = (a: P3, b: P3, cc: P3, d: P3, n: P3, color = col) => m.quad(a, b, cc, d, n, color)
    q(w(x0, y0, z0), w(x0, y1, z0), w(x0, y1, z1), w(x0, y0, z1), neg(ax[0]))
    q(w(x1, y0, z0), w(x1, y1, z0), w(x1, y1, z1), w(x1, y0, z1), ax[0])
    q(w(x0, y0, z0), w(x1, y0, z0), w(x1, y0, z1), w(x0, y0, z1), neg(ax[1]))
    q(w(x0, y1, z0), w(x1, y1, z0), w(x1, y1, z1), w(x0, y1, z1), ax[1])
    q(w(x0, y0, z1), w(x1, y0, z1), w(x1, y1, z1), w(x0, y1, z1), ax[2], topCol ?? col)
  }

  // Light state for the whole house: some are asleep with every light out.
  const dark = rnd() < 0.3
  const style: Style = (['plain', 'cluttered', 'minimal', 'fancy'] as Style[])[Math.floor(rnd() * 4)]
  const pal = palettes[style]
  const ceilingZ = floorTicks * T - 0.12

  for (let f = 0; f < floors; f++) {
    const z0 = f * floorTicks * T
    const upper = f > 0
    const { rooms, parts } = planRooms(W, D, rnd, upper, dark)
    // Partition walls from the kit: 4 inch profile with open doorways.
    for (const part of parts) {
      const lenTicks = Math.round((part.to - part.from) / T)
      const wall: Wall = {
        id: 'p', profile: 'wall.partition.4in.v1', pivot: [0, 0, 0], quarterTurn: 0, length: lenTicks,
        height: floorTicks - 20, finish: { inside: 'plaster', outside: 'plaster' }, openings: [],
      }
      const key = part.wide ? wideKey : passageKey
      for (const centre of part.doors) {
        const pw = partitionProfiles[key].width
        const x = Math.round((centre - part.from) / T - pw / 2)
        if (x >= 16 && x + pw <= lenTicks - 16) wall.openings.push({ id: `d${wall.openings.length}`, key, x, z: 0, width: pw, height: partitionProfiles[key].height })
      }
      let solids
      try { solids = wallSolids(wall, partitionProfiles) } catch { wall.openings = []; solids = wallSolids(wall, partitionProfiles) }
      for (const sd of solids) {
        const a = [sd.min[0] * T, sd.min[1] * T, sd.min[2] * T], b = [sd.max[0] * T, sd.max[1] * T, sd.max[2] * T]
        const [x0, x1, y0, y1] = part.vertical
          ? [part.pos + a[1], part.pos + b[1], part.from + a[0], part.from + b[0]]
          : [part.from + a[0], part.from + b[0], part.pos + a[1], part.pos + b[1]]
        put(main, x0, y0, z0 + a[2] + 0.02, x1, y1, z0 + b[2] + 0.02, [0.86, 0.83, 0.76])
      }
    }
    for (const room of rooms) furnish(room, z0)
  }

  function furnish(room: Room, z0: number) {
    const { x0, y0, x1, y1 } = room
    const w = x1 - x0, d = y1 - y0
    const yc = (y0 + y1) / 2
    const couch = pal.couch[Math.floor(rnd() * pal.couch.length)]
    const off = [0.35, 0.34, 0.3]
    // Ceiling fixture.
    {
      const on = room.lit
      put(on ? glow : main, (x0 + x1) / 2 - 0.15, yc - 0.15, z0 + ceilingZ - 0.04, (x0 + x1) / 2 + 0.15, yc + 0.15, z0 + ceilingZ,
        on ? [1, 0.88, 0.62] : off)
    }
    if (room.kind === 'living') {
      const side = x0 < 0.01 ? 0 : 1 // fireplace on the outside wall
      const sx = (x: number) => (side === 0 ? x0 + x : x1 - x)
      const span = (a: number, b: number): [number, number] => (side === 0 ? [x0 + a, x0 + b] : [x1 - b, x1 - a])
      // Fireplace and chimney share one wall so they line up inside and out.
      if (d >= 2.4 && z0 === 0) {
        const cy = yc
        const [fa, fb] = span(0, 0.55)
        put(main, fa, cy - 0.75, 0.02, fb, cy + 0.75, 1.15, [0.55, 0.52, 0.48])
        const [ma, mb] = span(0, 0.7)
        put(main, ma, cy - 0.85, 1.15, mb, cy + 0.85, 1.23, pal.wood)
        const [ba, bb] = span(0.55, 0.57)
        put(main, ba, cy - 0.35, 0.1, bb, cy + 0.35, 0.7, [0.05, 0.04, 0.04])
        const [ga, gb] = span(0.5, 0.54)
        put(room.lit ? glow : main, ga, cy - 0.2, 0.12, gb, cy + 0.2, 0.32, room.lit ? [1, 0.55, 0.15] : [0.1, 0.07, 0.06])
        // Chimney stack outside the wall, up through the roof.
        const [ca, cb] = side === 0 ? [-INSET - 0.55, 0.0] : [x1 - 0.0, x1 + INSET + 0.55]
        put(main, ca, cy - 0.5, 0, cb, cy + 0.5, input.chimneyTopM, [0.52, 0.28, 0.23])
        put(main, ca - 0.05, cy - 0.55, input.chimneyTopM, cb + 0.05, cy + 0.55, input.chimneyTopM + 0.15, [0.35, 0.33, 0.32])
      }
      // Christmas tree near the front windows.
      const tx = Math.min(x1 - 0.9, Math.max(x0 + 1.4, x0 + w * 0.72)), ty = Math.min(y0 + 1.0, y1 - 0.8)
      if (input.models) {
        // The library's decorated fir; the box tree below only when nobody loads models.
        input.models.push({ model: christmasTree, position: world(tx, ty, z0), yaw: rnd() * Math.PI * 2 })
      } else {
        const green = [0.1, 0.33, 0.14]
        put(main, tx - 0.07, ty - 0.07, z0 + 0.02, tx + 0.07, ty + 0.07, z0 + 0.35, [0.3, 0.2, 0.12])
        put(main, tx - 0.5, ty - 0.5, z0 + 0.3, tx + 0.5, ty + 0.5, z0 + 0.8, green)
        put(main, tx - 0.36, ty - 0.36, z0 + 0.8, tx + 0.36, ty + 0.36, z0 + 1.2, green)
        put(main, tx - 0.22, ty - 0.22, z0 + 1.2, tx + 0.22, ty + 0.22, z0 + 1.55, green)
        put(main, tx - 0.07, ty - 0.07, z0 + 1.55, tx + 0.07, ty + 0.07, z0 + 1.68, [0.95, 0.8, 0.2])
        const bulb = [[1, 0.2, 0.2], [0.3, 0.5, 1], [1, 0.85, 0.3], [0.3, 1, 0.4]]
        for (let i = 0; i < 12; i++) {
          const t = rnd() * Math.PI * 2, tier = Math.floor(rnd() * 3)
          const r = [0.5, 0.36, 0.22][tier] + 0.01, zz = [0.55, 1.0, 1.35][tier]
          const col = bulb[i % bulb.length]
          put(dark ? main : glow, tx + Math.cos(t) * r - 0.035, ty + Math.sin(t) * r - 0.035, z0 + zz, tx + Math.cos(t) * r + 0.035, ty + Math.sin(t) * r + 0.035, z0 + zz + 0.07, dark ? col.map((v) => v * 0.45) : col)
        }
      }
      const presents = style === 'minimal' ? 1 : 2 + Math.floor(rnd() * (style === 'cluttered' ? 6 : 4))
      for (let i = 0; i < presents; i++) {
        const px = tx + (rnd() - 0.5) * 1.6, py = ty + (rnd() - 0.5) * 1.4
        const sz = 0.18 + rnd() * 0.2
        if (Math.abs(px - tx) < 0.35 && Math.abs(py - ty) < 0.35) continue
        if (px < x0 + 0.1 || px > x1 - 0.3 || py < y0 + 0.1 || py > y1 - 0.3) continue
        const col = [[0.75, 0.1, 0.12], [0.15, 0.45, 0.2], [0.85, 0.75, 0.3], [0.2, 0.3, 0.7]][i % 4]
        put(main, px, py, z0 + 0.02, px + sz, py + sz, z0 + 0.02 + sz * 0.8, col)
        put(main, px + sz * 0.42, py, z0 + 0.02, px + sz * 0.58, py + sz, z0 + 0.02 + sz * 0.8 + 0.005, [0.95, 0.9, 0.7])
      }
      // Sofa facing the fireplace, with a coffee table and rug.
      if (w >= 3.6 && d >= 2.8) {
        const cx = sx(2.0)
        const len = Math.min(2.0, d - 0.8)
        const [sa, sb] = side === 0 ? [cx, cx + 0.85] : [cx - 0.85, cx]
        const [ba, bb] = side === 0 ? [cx + 0.7, cx + 0.85] : [cx - 0.85, cx - 0.7]
        if (style !== 'minimal') {
          const [ra, rb] = span(0.7, 3.0)
          put(main, ra, yc - 1.2, z0 + 0.02, rb, yc + 1.2, z0 + 0.035, pal.rug)
        }
        put(main, sa, yc - len / 2, z0 + 0.02, sb, yc + len / 2, z0 + 0.45, couch)
        put(main, ba, yc - len / 2, z0 + 0.45, bb, yc + len / 2, z0 + 0.95, couch)
        put(main, sa, yc - len / 2, z0 + 0.45, sb, yc - len / 2 + 0.15, z0 + 0.65, couch)
        put(main, sa, yc + len / 2 - 0.15, z0 + 0.45, sb, yc + len / 2, z0 + 0.65, couch)
        const [ta, tb] = span(1.1, 1.7)
        put(main, ta, yc - 0.5, z0 + 0.02, tb, yc + 0.5, z0 + 0.42, pal.wood)
        if (style === 'fancy' || style === 'cluttered') {
          const [aa, ab] = span(1.0, 1.7)
          put(main, aa, yc + len / 2 + 0.1, z0 + 0.02, ab, Math.min(y1 - 0.1, yc + len / 2 + 0.8), z0 + 0.7, couch)
        }
      }
      // Floor lamp in the back corner.
      const lx = side === 0 ? x1 - 0.4 : x0 + 0.4, ly = y1 - 0.4
      put(main, lx - 0.02, ly - 0.02, z0 + 0.02, lx + 0.02, ly + 0.02, z0 + 1.5, [0.15, 0.15, 0.15])
      put(room.lit ? glow : main, lx - 0.17, ly - 0.17, z0 + 1.5, lx + 0.17, ly + 0.17, z0 + 1.8, room.lit ? [1, 0.85, 0.55] : [0.6, 0.55, 0.45])
      if (style === 'cluttered') {
        put(main, x0 + 0.2, y1 - 0.35, z0 + 0.02, x0 + 1.4, y1 - 0.05, z0 + 1.8, pal.wood)
        for (let i = 0; i < 6; i++) { const bx = x0 + 0.25 + i * 0.18; put(main, bx, y1 - 0.4, z0 + 0.6 + (i % 2) * 0.5, bx + 0.12, y1 - 0.3, z0 + 0.95 + (i % 2) * 0.5, [0.6 - i * 0.07, 0.3 + i * 0.08, 0.3]) }
        put(main, x1 - 0.9, y0 + 0.2, z0 + 0.02, x1 - 0.65, y0 + 0.45, z0 + 0.4, [0.5, 0.3, 0.2])
        put(main, x1 - 0.95, y0 + 0.15, z0 + 0.4, x1 - 0.6, y0 + 0.5, z0 + 0.85, [0.2, 0.45, 0.2])
      }
    } else if (room.kind === 'kitchen') {
      put(main, x0 + 0.2, y1 - 0.65, z0 + 0.02, x1 - 0.2, y1 - 0.05, z0 + 0.9, [0.8, 0.78, 0.72], [0.35, 0.33, 0.32])
      put(main, x0 + 0.2, y1 - 0.4, z0 + 1.5, x1 - 0.2, y1 - 0.05, z0 + 2.0, pal.wood)
      const tx = (x0 + x1) / 2, ty = yc - 0.2
      put(main, tx - 0.5, ty - 0.4, z0 + 0.72, tx + 0.5, ty + 0.4, z0 + 0.76, pal.wood)
      for (const [dx, dy] of [[-0.45, -0.35], [0.45, -0.35], [-0.45, 0.35], [0.45, 0.35]]) put(main, tx + dx - 0.03, ty + dy - 0.03, z0 + 0.02, tx + dx + 0.03, ty + dy + 0.03, z0 + 0.72, pal.wood)
    } else if (room.kind === 'bed') {
      const bw = Math.min(1.6, w - 0.5), bl = 2.0
      const bx = (x0 + x1) / 2 - bw / 2, by = Math.min(y0 + 0.2, y1 - bl - 0.1)
      put(main, bx, by, z0 + 0.02, bx + bw, by + bl, z0 + 0.35, pal.wood)
      put(main, bx + 0.05, by + 0.05, z0 + 0.35, bx + bw - 0.05, by + bl - 0.05, z0 + 0.55, couch)
      put(main, bx + 0.15, by + bl - 0.45, z0 + 0.55, bx + bw - 0.15, by + bl - 0.1, z0 + 0.65, [0.92, 0.92, 0.9])
      if (w > 3.2) put(main, x1 - 0.7, y1 - 0.5, z0 + 0.02, x1 - 0.15, y1 - 0.1, z0 + 0.85, pal.wood)
      if (style === 'cluttered') put(main, x0 + 0.15, y1 - 0.5, z0 + 0.02, x0 + 0.65, y1 - 0.1, z0 + 0.55, [0.4, 0.5, 0.6])
    } else {
      put(main, x0 + 0.1, y1 - 1.7, z0 + 0.02, x0 + 0.85, y1 - 0.1, z0 + 0.55, [0.92, 0.92, 0.9]) // tub
      put(main, x1 - 0.6, yc - 0.2, z0 + 0.02, x1 - 0.15, yc + 0.2, z0 + 0.42, [0.9, 0.9, 0.88]) // toilet
      put(main, x1 - 0.5, y0 + 0.2, z0 + 0.02, x1 - 0.15, y0 + 0.65, z0 + 0.85, [0.85, 0.85, 0.82]) // sink
    }
  }
}
