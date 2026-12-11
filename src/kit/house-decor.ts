// GENERATED COPY of christmas-0/src/house-decor.ts. Edit the original and run tools/sync-kit.ts.
// Procedural decoration for generated houses: Christmas tree and presents, fireplace and chimney, furniture, lamps.
// Output is a list of coloured boxes in building-local ticks. Decorations live in their own file, never in the
// structural building draft (the editor only validates walls and slabs).
//
// Furniture is placed by a small layout engine, not at fixed spots: every room knows where its doors, passages and
// windows are, keeps a clear zone in front of each door, and each piece is fitted against a wall (or into free floor)
// where it does not overlap anything already placed. Tall pieces stay out of windows. Different seeds therefore give
// different kitchens (single run, L, galley), beds against different walls, and trees in whichever corner is free.
import type { BuildingTicks } from './building-coordinates.ts'
import decorLibrary from './decor-library.json' with { type: 'json' }

/** A model from the library, as indexed by tools/build-decor-library.ts. Bounds are metres in the model's own frame (+Y up, +Z front). */
export interface LibModel {
  kind: string
  name: string
  model: string
  min: number[]
  max: number[]
  /** Beds only: the mattress the frame is made for. */
  mattress?: { w: number; l: number; y: number }
}

/** A library model standing in a house: the same shape as an editor prop, in interior building ticks. */
export interface HouseProp {
  id: string
  name: string
  /** Path of a GLB in the model library. */
  model: string
  pivot: [number, number, number]
  /** Degrees counter-clockwise seen from above. At 0 the model faces building -y. */
  yaw: number
}

export interface DecorItem {
  id: string
  min: BuildingTicks
  max: BuildingTicks
  /** Hex colour. */
  color: string
  /** Drawn unlit (lamps, tree lights, fire). */
  glow?: boolean
  /** The game puts a real point light here (lit rooms' ceiling fixtures). */
  light?: boolean
}

export type RoomKind = 'living' | 'kitchen' | 'bed' | 'bath'
export type Room = { kind: RoomKind; x0: number; y0: number; x1: number; y1: number; lit: boolean }
export type Style = 'plain' | 'cluttered' | 'minimal' | 'fancy'
export const styles: Style[] = ['plain', 'cluttered', 'minimal', 'fancy']

/** A door, passage or window cut into a wall, in interior metres. The wall runs along `axis` at `pos`; the cut spans a..b. */
export interface Gap { axis: 'x' | 'y'; pos: number; a: number; b: number; kind: 'door' | 'window'; level: number }

export type WallFinish = 'paint' | 'stripe' | 'floral' | 'tile'
export type FloorFinish = 'wood' | 'carpet' | 'tile'
/** How one room looks inside: wall covering, floor, colours. Rectangle in interior ticks. */
export interface RoomFinish {
  level: number
  kind: RoomKind
  x0: number; y0: number; x1: number; y1: number
  wall: WallFinish
  wallColor: string
  floor: FloorFinish
  floorColor: string
}

const T = 0.00635
const INSET = 24 * T // outside face of the exterior wall, measured from the interior corner

const palettes = {
  plain: { couch: [[0.42, 0.34, 0.28], [0.35, 0.4, 0.45], [0.5, 0.32, 0.3]], rug: [0.55, 0.45, 0.35], wood: [0.45, 0.32, 0.22], cab: [0.78, 0.74, 0.66] },
  cluttered: { couch: [[0.6, 0.35, 0.25], [0.3, 0.45, 0.4], [0.65, 0.5, 0.2]], rug: [0.6, 0.3, 0.35], wood: [0.4, 0.28, 0.2], cab: [0.55, 0.42, 0.3] },
  minimal: { couch: [[0.8, 0.8, 0.78], [0.25, 0.25, 0.27]], rug: [0.85, 0.84, 0.8], wood: [0.7, 0.6, 0.45], cab: [0.88, 0.87, 0.84] },
  fancy: { couch: [[0.2, 0.3, 0.45], [0.45, 0.15, 0.2], [0.2, 0.38, 0.3]], rug: [0.5, 0.12, 0.15], wood: [0.25, 0.15, 0.1], cab: [0.3, 0.22, 0.17] },
}

const paints = ['#efe6d2', '#f3e3a8', '#c9d6bd', '#bfd3df', '#e7c4c0', '#d9d2c3', '#cfe3d6', '#f0cfb0']
const papers = ['#d8c8a0', '#b9cbb5', '#c7b3c9', '#d6a9a0', '#a9bfd0', '#e0d3b4']
const carpets = ['#8a7a68', '#6f7f86', '#7d5e5a', '#9a9275']
const woods = ['#b98a5a', '#9c6c40', '#c9a06c', '#7d5532']
const tileFloors = ['#d7d0c0', '#c5cbd0', '#cfc3a8']
const bathTiles = ['#cfe0e4', '#e9e3d3', '#cfdcc6', '#e3cfd2']

/** Wall covering and floor for every room. Colours are per house so rooms feel related but not identical. */
export function finishRooms(roomsByFloor: Room[][], rnd: () => number, style: Style): RoomFinish[] {
  const pick = <V>(list: V[]) => list[Math.floor(rnd() * list.length)]
  const out: RoomFinish[] = []
  const houseCarpet = pick(carpets), houseWood = pick(woods), housePaper = pick(papers)
  const paperChance = style === 'fancy' ? 0.55 : style === 'cluttered' ? 0.4 : style === 'minimal' ? 0.05 : 0.25
  roomsByFloor.forEach((rooms, level) => {
    for (const r of rooms) {
      let wall: WallFinish = 'paint', wallColor = pick(paints)
      if (r.kind === 'bath') { wall = 'tile'; wallColor = pick(bathTiles) }
      else if (r.kind !== 'kitchen' && rnd() < paperChance) { wall = rnd() < 0.5 ? 'stripe' : 'floral'; wallColor = rnd() < 0.6 ? housePaper : pick(papers) }
      let floor: FloorFinish = 'wood', floorColor = houseWood
      if (r.kind === 'bath' || r.kind === 'kitchen') { floor = 'tile'; floorColor = pick(tileFloors) }
      else if (r.kind === 'bed' && rnd() < 0.5) { floor = 'carpet'; floorColor = houseCarpet }
      else if (r.kind === 'living' && rnd() < 0.2) { floor = 'carpet'; floorColor = houseCarpet }
      out.push({ level, kind: r.kind, x0: Math.round(r.x0 / T), y0: Math.round(r.y0 / T), x1: Math.round(r.x1 / T), y1: Math.round(r.y1 / T), wall, wallColor, floor, floorColor })
    }
  })
  return out
}

// ---------------------------------------------------------------------------------------------------------------
// Layout engine. Everything below is in metres inside the interior frame (X across the front wall, Y inward).

type Rect = { x0: number; y0: number; x1: number; y1: number }
type Side = 'S' | 'N' | 'W' | 'E'
const SIDES: Side[] = ['S', 'N', 'W', 'E']
const opposite: Record<Side, Side> = { S: 'N', N: 'S', W: 'E', E: 'W' }
const hit = (a: Rect, b: Rect) => a.x0 < b.x1 - 1e-6 && a.x1 > b.x0 + 1e-6 && a.y0 < b.y1 - 1e-6 && a.y1 > b.y0 + 1e-6
const inside = (a: Rect, b: Rect) => a.x0 >= b.x0 - 1e-6 && a.x1 <= b.x1 + 1e-6 && a.y0 >= b.y0 - 1e-6 && a.y1 <= b.y1 + 1e-6

interface Ctx {
  room: Room
  level: number
  /** The room shrunk a little so furniture never touches the wall solids. */
  inner: Rect
  doors: Rect[]
  windows: Rect[]
  busy: Rect[]
  /** Floor kept free for walking (in front of cabinets, wardrobes). */
  reserve: Rect[]
  /** Kitchen walkways by the side their counter is on. */
  walks: { side: Side; rect: Rect }[]
  /** Footprints of tall pieces (bookcases, wardrobes, the fireplace): nothing hangs on the wall behind them. */
  tall: Rect[]
}

interface FitOpts {
  w: number
  d: number
  back?: Side[]
  insets?: number[]
  /** Taller than a window sill: keep out of windows. */
  tall?: boolean
  /** Depth of floor that must stay free in front of the piece, reserved once placed. */
  front?: number
  score?: (r: Rect, back: Side) => number
  step?: number
  jitter?: number
}

const frontRect = (r: Rect, back: Side, depth: number): Rect => {
  switch (back) {
    case 'S': return { x0: r.x0, y0: r.y1, x1: r.x1, y1: r.y1 + depth }
    case 'N': return { x0: r.x0, y0: r.y0 - depth, x1: r.x1, y1: r.y0 }
    case 'W': return { x0: r.x1, y0: r.y0, x1: r.x1 + depth, y1: r.y1 }
    default: return { x0: r.x0 - depth, y0: r.y0, x1: r.x0, y1: r.y1 }
  }
}
const clip = (r: Rect, to: Rect): Rect => ({ x0: Math.max(r.x0, to.x0), y0: Math.max(r.y0, to.y0), x1: Math.min(r.x1, to.x1), y1: Math.min(r.y1, to.y1) })
const dims = (back: Side, w: number, d: number) => (back === 'S' || back === 'N' ? { dx: w, dy: d } : { dx: d, dy: w })

function buildCtx(room: Room, level: number, gaps: Gap[]): Ctx {
  const doors: Rect[] = [], windows: Rect[] = []
  for (const g of gaps) {
    if (g.level !== level) continue
    const door = g.kind === 'door'
    const depth = door ? 1.05 : 0.45, m = door ? 0.25 : 0.1
    const target = door ? doors : windows
    if (g.axis === 'x') {
      if (g.b <= room.x0 + 0.05 || g.a >= room.x1 - 0.05) continue
      if (Math.abs(g.pos - room.y0) < 0.2) target.push({ x0: g.a - m, x1: g.b + m, y0: room.y0, y1: room.y0 + depth })
      else if (Math.abs(g.pos - room.y1) < 0.2) target.push({ x0: g.a - m, x1: g.b + m, y0: room.y1 - depth, y1: room.y1 })
    } else {
      if (g.b <= room.y0 + 0.05 || g.a >= room.y1 - 0.05) continue
      if (Math.abs(g.pos - room.x0) < 0.2) target.push({ y0: g.a - m, y1: g.b + m, x0: room.x0, x1: room.x0 + depth })
      else if (Math.abs(g.pos - room.x1) < 0.2) target.push({ y0: g.a - m, y1: g.b + m, x0: room.x1 - depth, x1: room.x1 })
    }
  }
  const e = 0.07
  return { room, level, inner: { x0: room.x0 + e, y0: room.y0 + e, x1: room.x1 - e, y1: room.y1 - e }, doors, windows, busy: [], reserve: [], walks: [], tall: [] }
}

const free = (c: Ctx, r: Rect, tall = false) =>
  inside(r, c.inner) && !c.busy.some((b) => hit(r, b)) && !c.reserve.some((b) => hit(r, b)) && !c.doors.some((b) => hit(r, b)) && !(tall && c.windows.some((b) => hit(r, b)))

/** The best free spot for a w x d piece with its back to a wall (or `inset` away from it), or null. */
function fit(c: Ctx, rnd: () => number, o: FitOpts): { rect: Rect; back: Side } | null {
  let best: { rect: Rect; back: Side; score: number } | null = null
  for (const back of o.back ?? SIDES) {
    const { dx, dy } = dims(back, o.w, o.d)
    const along = back === 'S' || back === 'N'
    const lo = along ? c.inner.x0 : c.inner.y0
    const hi = along ? c.inner.x1 - dx : c.inner.y1 - dy
    if (hi < lo - 1e-6) continue
    const n = Math.max(1, Math.round((hi - lo) / (o.step ?? 0.15)))
    for (const inset of o.insets ?? [0]) {
      for (let i = 0; i <= n; i++) {
        const s = lo + ((hi - lo) * i) / n
        let rect: Rect
        if (back === 'S') rect = { x0: s, y0: c.inner.y0 + inset, x1: s + dx, y1: c.inner.y0 + inset + dy }
        else if (back === 'N') rect = { x0: s, y0: c.inner.y1 - inset - dy, x1: s + dx, y1: c.inner.y1 - inset }
        else if (back === 'W') rect = { x0: c.inner.x0 + inset, y0: s, x1: c.inner.x0 + inset + dx, y1: s + dy }
        else rect = { x0: c.inner.x1 - inset - dx, y0: s, x1: c.inner.x1 - inset, y1: s + dy }
        if (!free(c, rect, o.tall)) continue
        if (o.front) {
          const f = clip(frontRect(rect, back, o.front), c.inner)
          if (c.busy.some((b) => hit(f, b))) continue
        }
        const score = (o.score ? o.score(rect, back) : 0) + rnd() * (o.jitter ?? 0.4) + inset * 0.3
        if (!best || score < best.score) best = { rect, back, score }
      }
    }
  }
  return best
}

const centre = (r: Rect): [number, number] => [(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2]
const dist = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** All lengths in metres inside the interior frame (X across the front wall, Y inward, Z up from the finished floor). */
export function decorate(ctx: {
  roomsByFloor: Room[][]; gaps: Gap[]; floorH: number; style: Style; dark: boolean; chimneyTopM: number; rnd: () => number
  /** When given, furniture comes from the model library and lands here. Pieces with no model that fits are still drawn as boxes. */
  props?: HouseProp[]
}): DecorItem[] {
  const { roomsByFloor, gaps, floorH, style, dark, rnd } = ctx
  const pal = palettes[style]
  const items: DecorItem[] = []
  const ceilingZ = (floorH - 48) * T
  const hex = (c: number[]) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, '0')).join('')
  const q = (v: number) => Math.round(v / T)
  const put = (glowing: boolean, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col: number[]) => {
    items.push({
      id: `d${items.length}`, min: [q(Math.min(x0, x1)), q(Math.min(y0, y1)), q(Math.min(z0, z1))],
      max: [q(Math.max(x0, x1)), q(Math.max(y0, y1)), q(Math.max(z0, z1))], color: hex(col), ...(glowing ? { glow: true } : {}),
    })
  }
  const pick = <V>(list: V[]) => list[Math.floor(rnd() * list.length)]
  const library = ctx.props ? (decorLibrary.models as LibModel[]) : []
  const shuffled = <V>(list: V[]) => list.map((v) => [rnd(), v] as const).sort((a, b) => a[0] - b[0]).map((v) => v[1])
  /** Yaw of a model standing with its back to this wall: its front faces into the room. */
  const backYaw: Record<Side, number> = { N: 0, S: 180, W: 90, E: 270 }
  const turned = (x: number, y: number, deg: number): [number, number] => {
    const a = (deg * Math.PI) / 180
    return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]
  }
  const modelW = (e: LibModel) => e.max[0] - e.min[0]
  const modelD = (e: LibModel) => e.max[2] - e.min[2]
  const modelH = (e: LibModel) => e.max[1] - e.min[1]
  /** Stand a model with the middle of its footprint at (cx, cy), base on `baseZ`, or hanging from it for ceiling pieces. */
  function emit(e: LibModel, cx: number, cy: number, yaw: number, baseZ: number, hang = false) {
    const [rx, ry] = turned((e.min[0] + e.max[0]) / 2, -(e.min[2] + e.max[2]) / 2, yaw)
    ctx.props!.push({
      id: `p${ctx.props!.length}`, name: e.name, model: e.model,
      pivot: [q(cx - rx), q(cy - ry), q(baseZ - (hang ? e.max[1] : e.min[1]))], yaw,
    })
  }
  /** Fit a library model of this kind against a wall like any other piece. Null when none of a few tries fits. */
  function placeModel(c: Ctx, kind: string, o: Omit<FitOpts, 'w' | 'd'>, zb: number, accept: (e: LibModel) => boolean = () => true) {
    for (const e of shuffled(library.filter((m) => m.kind === kind && accept(m))).slice(0, 8)) {
      const w = modelW(e), d = modelD(e)
      const spot = place(c, { ...o, w: w + 0.02, d: d + 0.02 })
      if (!spot) continue
      const [cx, cy] = centre(spot.rect)
      emit(e, cx, cy, backYaw[spot.back], zb)
      if (modelH(e) > 1.2) c.tall.push(spot.rect)
      return { spot, e, w, d }
    }
    return null
  }

  /** The plan point u across and v out from the back of a piece fitted against `back`. */
  const onPiece = (r: Rect, back: Side, u: number, v: number): [number, number] => {
    switch (back) {
      case 'S': return [r.x0 + u, r.y0 + v]
      case 'N': return [r.x0 + u, r.y1 - v]
      case 'W': return [r.x0 + v, r.y0 + u]
      default: return [r.x1 - v, r.y0 + u]
    }
  }
  /** Set a small library piece (books, a tray, a cushion) of one of these kinds on a surface. Returns whether one fit. */
  function setOn(kinds: string[], cx: number, cy: number, baseZ: number, yaw: number, maxW: number, maxD = maxW) {
    const e = shuffled(library.filter((m) => kinds.includes(m.kind) && modelW(m) <= maxW && modelD(m) <= maxD))[0]
    if (e) emit(e, cx, cy, yaw, baseZ)
    return !!e
  }

  /** A frame for drawing one piece: u across its width, v from its back (0) to its front, z up. */
  function frame(r: Rect, back: Side, zb: number) {
    const map = (u: number, v: number): [number, number] => {
      switch (back) {
        case 'S': return [r.x0 + u, r.y0 + v]
        case 'N': return [r.x0 + u, r.y1 - v]
        case 'W': return [r.x0 + v, r.y0 + u]
        default: return [r.x1 - v, r.y0 + u]
      }
    }
    return (u0: number, v0: number, z0: number, u1: number, v1: number, z1: number, col: number[], glowing = false) => {
      const [xa, ya] = map(u0, v0), [xb, yb] = map(u1, v1)
      put(glowing, xa, ya, zb + z0, xb, yb, zb + z1, col)
    }
  }
  const place = (c: Ctx, o: FitOpts) => {
    const hitSpot = fit(c, rnd, o)
    if (!hitSpot) return null
    c.busy.push(hitSpot.rect)
    if (o.front) c.reserve.push(clip(frontRect(hitSpot.rect, hitSpot.back, o.front), c.inner))
    return hitSpot
  }
  const corners = (c: Ctx): [number, number][] => [[c.inner.x0, c.inner.y0], [c.inner.x1, c.inner.y0], [c.inner.x0, c.inner.y1], [c.inner.x1, c.inner.y1]]
  const cornerScore = (c: Ctx) => (r: Rect) => Math.min(...corners(c).map((k) => dist(k, centre(r)))) * 0.6
  const awayFromDoors = (c: Ctx, weight = 0.12) => (r: Rect) => c.doors.length ? -weight * Math.min(...c.doors.map((d) => dist(centre(d), centre(r)))) : 0
  const inFront = (r: Rect, back: Side, gap: number, w: number, d: number): Rect => {
    const [cx, cy] = centre(r)
    switch (back) {
      case 'S': return { x0: cx - w / 2, x1: cx + w / 2, y0: r.y1 + gap, y1: r.y1 + gap + d }
      case 'N': return { x0: cx - w / 2, x1: cx + w / 2, y0: r.y0 - gap - d, y1: r.y0 - gap }
      case 'W': return { y0: cy - w / 2, y1: cy + w / 2, x0: r.x1 + gap, x1: r.x1 + gap + d }
      default: return { y0: cy - w / 2, y1: cy + w / 2, x0: r.x0 - gap - d, x1: r.x0 - gap }
    }
  }

  // --- pieces -----------------------------------------------------------------------------------------------
  function couch(r: Rect, back: Side, zb: number, w: number, col: number[]) {
    const p = frame(r, back, zb)
    p(0, 0, 0.02, w, 0.9, 0.42, col)
    p(0, 0, 0.42, w, 0.22, 0.9, col)
    p(0, 0.22, 0.42, 0.18, 0.9, 0.62, col)
    p(w - 0.18, 0.22, 0.42, w, 0.9, 0.62, col)
    const k = col.map((v) => Math.min(1, v * 1.12))
    p(0.2, 0.3, 0.42, w / 2 - 0.02, 0.88, 0.5, k)
    p(w / 2 + 0.02, 0.3, 0.42, w - 0.2, 0.88, 0.5, k)
  }
  function bookshelf(r: Rect, back: Side, zb: number) {
    const p = frame(r, back, zb)
    p(0, 0, 0.02, 0.9, 0.3, 1.9, pal.wood)
    for (let shelf = 0; shelf < 4; shelf++) {
      const z = 0.25 + shelf * 0.42
      for (let i = 0; i < 6; i++) {
        const h = 0.22 + rnd() * 0.12
        p(0.06 + i * 0.13, 0.22, z, 0.06 + i * 0.13 + 0.1, 0.3, z + h, [0.25 + rnd() * 0.5, 0.2 + rnd() * 0.35, 0.2 + rnd() * 0.35])
      }
    }
  }
  function bed(c: Ctx, zb: number, forceTwin = false) {
    const small = forceTwin || Math.min(c.inner.x1 - c.inner.x0, c.inner.y1 - c.inner.y0) < 2.7
    const bw0 = small ? 0.98 : style === 'fancy' ? 1.65 : 1.5, bl = 2.0
    const centreOf = centre({ x0: c.inner.x0, y0: c.inner.y0, x1: c.inner.x1, y1: c.inner.y1 })
    const bedScore = (r: Rect) => awayFromDoors(c, 0.15)(r) + dist(centre(r), centreOf) * 0.05 + (c.windows.some((wd) => hit(r, wd)) ? 0.4 : 0)
    const sized = placeModel(c, 'bed', { front: 0.7, score: bedScore }, zb, (e) => !!e.mattress && (!small || e.mattress.w <= 1.1))
    const spot = sized?.spot ?? place(c, { w: bw0, d: bl, front: 0.7, score: bedScore })
    if (!spot) return
    const bw = sized ? sized.w : bw0
    const p = frame(spot.rect, spot.back, zb)
    const blanket = pick(pal.couch)
    if (sized?.e.mattress) {
      // The library frame has no mattress, so one sits on its deck, with the pillows at the headboard (the back).
      const { w: mw, l: ml, y } = sized.e.mattress
      const u0 = (bw - mw) / 2 + 0.01, u1 = u0 + mw - 0.02, v0 = (sized.d - ml) / 2 + 0.03, v1 = v0 + ml - 0.06
      p(u0, v0, y, u1, v1, y + 0.22, [0.9, 0.88, 0.84])
      p(u0 + 0.01, v0 + 0.65, y + 0.22, u1 - 0.01, v1, y + 0.28, blanket)
      const pillow = [0.95, 0.95, 0.92]
      if (mw > 1.2) {
        p(u0 + 0.1, v0 + 0.1, y + 0.22, (u0 + u1) / 2 - 0.03, v0 + 0.48, y + 0.33, pillow)
        p((u0 + u1) / 2 + 0.03, v0 + 0.1, y + 0.22, u1 - 0.1, v0 + 0.48, y + 0.33, pillow)
      } else p(u0 + 0.12, v0 + 0.1, y + 0.22, u1 - 0.12, v0 + 0.48, y + 0.33, pillow)
      // A folded throw across the foot of the bed.
      if (rnd() < 0.6) {
        const [tx, ty] = onPiece(spot.rect, spot.back, bw / 2, sized.d - 0.45)
        setOn(['throw'], tx, ty, zb + y + 0.28, backYaw[spot.back], mw * 0.9, 0.6)
      }
    } else {
      p(0, 0, 0.02, bw, 0.08, 1.0, pal.wood)
      p(0, 0, 0.02, bw, bl, 0.35, pal.wood)
      p(0.04, 0.08, 0.35, bw - 0.04, bl - 0.04, 0.55, [0.9, 0.88, 0.84])
      p(0.04, 0.62, 0.55, bw - 0.04, bl - 0.04, 0.62, blanket)
      if (bw > 1.2) {
        p(0.12, 0.12, 0.55, bw / 2 - 0.03, 0.5, 0.66, [0.95, 0.95, 0.92])
        p(bw / 2 + 0.03, 0.12, 0.55, bw - 0.12, 0.5, 0.66, [0.95, 0.95, 0.92])
      } else p(0.15, 0.12, 0.55, bw - 0.15, 0.5, 0.66, [0.95, 0.95, 0.92])
    }
    // Nightstands beside the head, when there is room.
    const sides: ('left' | 'right')[] = rnd() < 0.5 ? ['left', 'right'] : ['right', 'left']
    let placed = 0
    for (const side of sides) {
      if (placed >= (bw > 1.2 ? 2 : 1) || (placed === 1 && rnd() < 0.4)) break
      const mapRect = (u0: number, u1: number): Rect => {
        const r = spot.rect
        switch (spot.back) {
          case 'S': return { x0: u0 + r.x0, x1: u1 + r.x0, y0: r.y0, y1: r.y0 + 0.4 }
          case 'N': return { x0: u0 + r.x0, x1: u1 + r.x0, y0: r.y1 - 0.4, y1: r.y1 }
          case 'W': return { y0: u0 + r.y0, y1: u1 + r.y0, x0: r.x0, x1: r.x0 + 0.4 }
          default: return { y0: u0 + r.y0, y1: u1 + r.y0, x0: r.x1 - 0.4, x1: r.x1 }
        }
      }
      const u0 = side === 'left' ? -0.48 : bw + 0.03
      const ns = mapRect(u0, u0 + 0.45)
      if (!free(c, ns, true)) continue
      c.busy.push(ns)
      placed++
      const [nx, ny] = centre(ns)
      const stand = shuffled(library.filter((m) => m.kind === 'nightstand' && modelW(m) <= 0.46 && modelD(m) <= 0.42))[0]
      if (stand) {
        emit(stand, nx, ny, backYaw[spot.back], zb)
        const lamp = shuffled(library.filter((m) => m.kind === 'table-lamp' && modelW(m) <= 0.4))[0]
        if (lamp) emit(lamp, nx, ny, backYaw[spot.back], zb + modelH(stand))
        continue
      }
      put(false, ns.x0, ns.y0, zb + 0.02, ns.x1, ns.y1, zb + 0.55, pal.wood)
      const on = !dark && c.room.lit && rnd() < 0.6
      put(on, nx - 0.07, ny - 0.07, zb + 0.55, nx + 0.07, ny + 0.07, zb + 0.78, on ? [1, 0.85, 0.55] : [0.75, 0.7, 0.6])
    }
  }
  function dresser(c: Ctx, zb: number) {
    const dm = placeModel(c, 'dresser', { front: 0.75, tall: false, score: (r) => cornerScore(c)(r) * 0.2 }, zb, (e) => modelH(e) < 1.3)
    if (dm) {
      // Things on top: a lamp at one end, a tray or books near the middle.
      const top = zb + modelH(dm.e), yaw = backYaw[dm.spot.back]
      const [lx, ly] = onPiece(dm.spot.rect, dm.spot.back, dm.w * 0.22, dm.d / 2 + 0.01)
      if (rnd() < 0.4) setOn(['table-lamp'], lx, ly, top, yaw, 0.4)
      else setOn(['books', 'tray'], lx, ly, top, yaw, Math.min(0.4, dm.w * 0.4), Math.min(0.35, dm.d))
      if (rnd() < 0.7) {
        const [mx, my] = onPiece(dm.spot.rect, dm.spot.back, dm.w * 0.68, dm.d / 2 + 0.01)
        setOn(['tray', 'books'], mx, my, top, yaw, Math.min(0.4, dm.w * 0.4), Math.min(0.35, dm.d))
      }
      return
    }
    const spot = place(c, { w: 1.1, d: 0.5, front: 0.75, tall: false, score: (r) => cornerScore(c)(r) * 0.2 })
    if (!spot) return
    const p = frame(spot.rect, spot.back, zb)
    p(0, 0, 0.02, 1.1, 0.5, 0.85, pal.wood)
    for (let i = 0; i < 3; i++) p(0.1, 0.5, 0.1 + i * 0.25, 1.0, 0.52, 0.28 + i * 0.25, pal.wood.map((v) => v * 0.8))
  }
  function wardrobe(c: Ctx, zb: number) {
    const spot = place(c, { w: 0.95, d: 0.58, front: 0.8, tall: true, score: cornerScore(c) })
    if (!spot) return
    const p = frame(spot.rect, spot.back, zb)
    c.tall.push(spot.rect)
    p(0, 0, 0.02, 0.95, 0.58, 1.95, pal.wood)
    p(0.47, 0.58, 0.15, 0.48, 0.6, 1.8, [0.1, 0.08, 0.06])
  }
  function desk(c: Ctx, zb: number) {
    const spot = place(c, { w: 1.2, d: 1.15, front: 0.3, tall: true })
    if (!spot) return
    const p = frame(spot.rect, spot.back, zb)
    p(0, 0, 0.7, 1.2, 0.6, 0.75, pal.wood)
    p(0, 0, 0.02, 0.06, 0.6, 0.7, pal.wood)
    p(1.14, 0, 0.02, 1.2, 0.6, 0.7, pal.wood)
    p(0.4, 0.75, 0.02, 0.8, 1.15, 0.45, pal.wood.map((v) => v * 0.8))
    p(0.4, 0.75, 0.45, 0.8, 0.8, 0.9, pal.wood.map((v) => v * 0.8))
  }
  function tree(c: Ctx, zb: number) {
    // The library's decorated fir when the library is in use; the box tree with bulbs otherwise.
    const fir = placeModel(c, 'christmas-tree', { back: SIDES, tall: false, score: cornerScore(c), jitter: 0.3 }, zb)
      // Library houses never get the box tree: try again standing a little off the wall before giving up.
      ?? (library.length ? placeModel(c, 'christmas-tree', { back: SIDES, insets: [0.15, 0.3, 0.5], tall: false, jitter: 0.3 }, zb) : null)
    if (fir) {
      const [tx, ty] = centre(fir.spot.rect)
      presents(c, zb, tx, ty, Math.max(fir.w, fir.d) / 2 + 0.05)
      return
    }
    if (library.length) return
    const spot = place(c, { w: 1.1, d: 1.1, back: SIDES, tall: false, score: cornerScore(c), jitter: 0.3 })
    if (!spot) return
    const [tx, ty] = centre(spot.rect)
    const green = [0.1, 0.33, 0.14]
    put(false, tx - 0.07, ty - 0.07, zb + 0.02, tx + 0.07, ty + 0.07, zb + 0.35, [0.3, 0.2, 0.12])
    put(false, tx - 0.5, ty - 0.5, zb + 0.3, tx + 0.5, ty + 0.5, zb + 0.8, green)
    put(false, tx - 0.36, ty - 0.36, zb + 0.8, tx + 0.36, ty + 0.36, zb + 1.2, green)
    put(false, tx - 0.22, ty - 0.22, zb + 1.2, tx + 0.22, ty + 0.22, zb + 1.55, green)
    put(false, tx - 0.07, ty - 0.07, zb + 1.55, tx + 0.07, ty + 0.07, zb + 1.68, [0.95, 0.8, 0.2])
    const bulb = [[1, 0.2, 0.2], [0.3, 0.5, 1], [1, 0.85, 0.3], [0.3, 1, 0.4]]
    for (let i = 0; i < 12; i++) {
      const t = rnd() * Math.PI * 2, tier = Math.floor(rnd() * 3)
      const r = [0.5, 0.36, 0.22][tier] + 0.01, zz = [0.55, 1.0, 1.35][tier]
      const col = bulb[i % bulb.length]
      put(!dark, tx + Math.cos(t) * r - 0.035, ty + Math.sin(t) * r - 0.035, zb + zz, tx + Math.cos(t) * r + 0.035, ty + Math.sin(t) * r + 0.035, zb + zz + 0.07, dark ? col.map((v) => v * 0.45) : col)
    }
    presents(c, zb, tx, ty, 0.55)
  }
  /** Wrapped presents scattered on the floor around a tree, at least `clear` from its trunk. */
  function presents(c: Ctx, zb: number, tx: number, ty: number, clear: number) {
    const count = style === 'minimal' ? 1 : 2 + Math.floor(rnd() * (style === 'cluttered' ? 6 : 4))
    for (let i = 0; i < count; i++) {
      const a = rnd() * Math.PI * 2, rad = clear + 0.05 + rnd() * 0.5
      const sz = 0.18 + rnd() * 0.2
      const px = tx + Math.cos(a) * rad, py = ty + Math.sin(a) * rad
      const r: Rect = { x0: px, y0: py, x1: px + sz, y1: py + sz }
      if (Math.hypot(px - tx, py - ty) < clear || !free(c, r)) continue
      c.busy.push(r)
      const col = [[0.75, 0.1, 0.12], [0.15, 0.45, 0.2], [0.85, 0.75, 0.3], [0.2, 0.3, 0.7]][i % 4]
      put(false, px, py, zb + 0.02, px + sz, py + sz, zb + 0.02 + sz * 0.8, col)
      put(false, px + sz * 0.42, py, zb + 0.02, px + sz * 0.58, py + sz, zb + 0.02 + sz * 0.8 + 0.005, [0.95, 0.9, 0.7])
    }
  }
  function floorLamp(c: Ctx, zb: number) {
    if (placeModel(c, 'floor-lamp', { tall: false, score: cornerScore(c), jitter: 0.2 }, zb)) return
    const spot = place(c, { w: 0.36, d: 0.36, tall: false, score: cornerScore(c), jitter: 0.2 })
    if (!spot) return
    const [lx, ly] = centre(spot.rect)
    put(false, lx - 0.02, ly - 0.02, zb + 0.02, lx + 0.02, ly + 0.02, zb + 1.5, [0.15, 0.15, 0.15])
    put(c.room.lit, lx - 0.17, ly - 0.17, zb + 1.5, lx + 0.17, ly + 0.17, zb + 1.8, c.room.lit ? [1, 0.85, 0.55] : [0.6, 0.55, 0.45])
  }

  /** Counter runs along walls (single, L, or galley), with fridge, stove and sink, plus a table if floor is left. */
  function kitchenRuns(c: Ctx, zb: number, maxRuns: number) {
    const depth = 0.65
    const intervals = (side: Side) => {
      const along = side === 'S' || side === 'N'
      const lo = along ? c.inner.x0 : c.inner.y0, hi = along ? c.inner.x1 : c.inner.y1
      const out: [number, number][] = []
      let start: number | null = null
      for (let s = lo; s <= hi - 0.05 + 1e-6; s += 0.05) {
        const strip: Rect = side === 'S' ? { x0: s, x1: s + 0.05, y0: c.inner.y0, y1: c.inner.y0 + depth }
          : side === 'N' ? { x0: s, x1: s + 0.05, y0: c.inner.y1 - depth, y1: c.inner.y1 }
          : side === 'W' ? { y0: s, y1: s + 0.05, x0: c.inner.x0, x1: c.inner.x0 + depth }
          : { y0: s, y1: s + 0.05, x0: c.inner.x1 - depth, x1: c.inner.x1 }
        const ok = !c.busy.some((b) => hit(strip, b)) && !c.doors.some((b) => hit(strip, b))
          && !c.walks.some((w) => w.side === opposite[side] && hit(strip, w.rect))
        if (ok && start === null) start = s
        if (!ok && start !== null) { out.push([start, s]); start = null }
      }
      if (start !== null) out.push([start, hi])
      return out.filter(([a, b]) => b - a >= 0.85)
    }
    const used = new Set<Side>()
    for (let run = 0; run < maxRuns; run++) {
      let best: { side: Side; a: number; b: number; score: number } | null = null
      for (const side of SIDES) {
        if (used.has(side)) continue
        for (const [a, b] of intervals(side)) {
          const score = -(b - a) + rnd() * 1.0 - (run === 0 && (side === 'N') ? 0.4 : 0)
          if (!best || score < best.score) best = { side, a, b, score }
        }
      }
      if (!best) break
      const L = Math.min(best.b - best.a, 4.4)
      // Sequence of units along the run, trimmed to fit.
      const seq: { k: 'fridge' | 'cab' | 'stove' | 'sink'; w: number }[] = [
        { k: 'fridge', w: 0.85 }, { k: 'cab', w: 0.6 }, { k: 'stove', w: 0.62 }, { k: 'cab', w: 0.6 }, { k: 'sink', w: 0.9 }, { k: 'cab', w: 0.6 }, { k: 'cab', w: 0.6 }, { k: 'cab', w: 0.6 },
      ]
      if (run > 0) seq.shift()
      if (rnd() < 0.5) seq.reverse()
      const placed: typeof seq = []
      let total = 0
      for (const u of seq) { if (total + u.w > L + 1e-6) continue; placed.push(u); total += u.w }
      if (!placed.length || total < 0.8) break
      const fromStart = rnd() < 0.5
      const a0 = fromStart ? best.a : best.b - total
      const along = best.side === 'S' || best.side === 'N'
      const rect: Rect = best.side === 'S' ? { x0: a0, x1: a0 + total, y0: c.inner.y0, y1: c.inner.y0 + depth }
        : best.side === 'N' ? { x0: a0, x1: a0 + total, y0: c.inner.y1 - depth, y1: c.inner.y1 }
        : best.side === 'W' ? { y0: a0, y1: a0 + total, x0: c.inner.x0, x1: c.inner.x0 + depth }
        : { y0: a0, y1: a0 + total, x0: c.inner.x1 - depth, x1: c.inner.x1 }
      void along
      c.busy.push(rect)
      c.walks.push({ side: best.side, rect: clip(frontRect(rect, best.side, 0.95), c.inner) })
      used.add(best.side)
      const p = frame(rect, best.side, zb)
      let u = 0
      for (const unit of placed) {
        const u1 = u + unit.w
        const upperBlocked = c.windows.some((wd) => hit(wd, {
          ...(along ? { x0: rect.x0 + u, x1: rect.x0 + u1, y0: rect.y0, y1: rect.y1 } : { y0: rect.y0 + u, y1: rect.y0 + u1, x0: rect.x0, x1: rect.x1 }),
        }))
        if (unit.k === 'fridge') {
          p(u + 0.02, 0, 0.02, u1 - 0.02, 0.7, 1.75, [0.88, 0.89, 0.9])
          p(u + 0.02, 0.7, 1.0, u1 - 0.02, 0.72, 1.7, [0.7, 0.72, 0.74])
        } else {
          p(u, 0, 0.02, u1, depth, 0.9, pal.cab)
          p(u, 0, 0.9, u1, depth + 0.02, 0.94, [0.25, 0.25, 0.27])
          if (unit.k === 'stove') {
            p(u + 0.04, 0.08, 0.94, u1 - 0.04, depth - 0.08, 0.96, [0.1, 0.1, 0.11])
            p(u + 0.04, depth, 0.15, u1 - 0.04, depth + 0.02, 0.8, [0.18, 0.18, 0.2])
          } else if (unit.k === 'sink') {
            p(u + 0.1, 0.1, 0.935, u1 - 0.1, depth - 0.1, 0.95, [0.72, 0.74, 0.76])
            p(u + unit.w / 2 - 0.02, 0.05, 0.95, u + unit.w / 2 + 0.02, 0.1, 1.15, [0.7, 0.7, 0.72])
          } else {
            p(u + 0.03, depth, 0.1, u1 - 0.03, depth + 0.02, 0.85, pal.cab.map((v) => v * 0.85))
          }
          if (!upperBlocked && unit.k !== 'stove' && style !== 'minimal') p(u, 0, 1.5, u1, 0.35, 2.1, pal.cab)
        }
        u = u1
      }
    }
    // Table, if there is floor left over.
    const free2 = (r: Rect) => inside(r, c.inner) && !c.busy.some((b) => hit(r, b)) && !c.walks.some((w) => hit(r, w.rect)) && !c.doors.some((b) => hit(r, b))
    const wide = c.inner.x1 - c.inner.x0, deep = c.inner.y1 - c.inner.y0
    if (wide >= 2.4 && deep >= 2.4) {
      let bestT: { rect: Rect; table: Rect; score: number } | null = null
      const [rcx, rcy] = centre(c.inner)
      for (let x = c.inner.x0; x <= c.inner.x1; x += 0.2) {
        for (let y = c.inner.y0; y <= c.inner.y1; y += 0.2) {
          const tall = wide < deep
          const tw = tall ? 0.8 : 1.1, td = tall ? 1.1 : 0.8
          const table: Rect = { x0: x - tw / 2, x1: x + tw / 2, y0: y - td / 2, y1: y + td / 2 }
          const chairs: Rect = { x0: table.x0 - 0.45, x1: table.x1 + 0.45, y0: table.y0 - 0.45, y1: table.y1 + 0.45 }
          if (!free2(chairs)) continue
          const score = dist([x, y], [rcx, rcy]) + rnd() * 0.3
          if (!bestT || score < bestT.score) bestT = { rect: chairs, table, score }
        }
      }
      if (bestT) {
        const { table } = bestT
        c.busy.push(bestT.rect)
        const [tx, ty] = centre(table)
        put(false, table.x0, table.y0, zb + 0.72, table.x1, table.y1, zb + 0.76, pal.wood)
        for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          const lx = tx + (dx * (table.x1 - table.x0)) / 2 - dx * 0.05, ly = ty + (dy * (table.y1 - table.y0)) / 2 - dy * 0.05
          put(false, lx - 0.03, ly - 0.03, zb + 0.02, lx + 0.03, ly + 0.03, zb + 0.72, pal.wood)
        }
        const chair = pal.wood.map((v) => v * 1.1)
        for (const [cx, cy] of [[tx, table.y0 - 0.22], [tx, table.y1 + 0.22], [table.x0 - 0.22, ty], [table.x1 + 0.22, ty]]) {
          put(false, cx - 0.18, cy - 0.18, zb + 0.02, cx + 0.18, cy + 0.18, zb + 0.45, chair)
        }
      }
    }
    for (const w of c.walks) c.reserve.push(w.rect)
  }

  function livingRoom(c: Ctx, zb: number, studio: boolean) {
    const { room } = c
    const w = room.x1 - room.x0, d = room.y1 - room.y0
    const yc = (room.y0 + room.y1) / 2
    const side = room.x0 < 0.01 ? 0 : 1
    let focal: Side | null = null
    let focalY = yc
    // Fireplace and chimney share an outside wall so they line up inside and out. Only where no door or window is.
    if (d >= 2.4 && c.level === 0 && (room.x0 < 0.01 || room.x1 > 0) && w >= 3.2) {
      const wallX = side === 0 ? room.x0 : room.x1
      for (const off of [0, 0.6, -0.6, 1.1, -1.1, 1.6, -1.6]) {
        const cy = yc + off
        if (cy - 0.95 < c.inner.y0 || cy + 0.95 > c.inner.y1) continue
        const span = { x0: side === 0 ? c.inner.x0 : c.inner.x1 - 0.7, x1: side === 0 ? c.inner.x0 + 0.7 : c.inner.x1, y0: cy - 0.85, y1: cy + 0.85 }
        const wallBlocked = gaps.some((g) => g.level === c.level && g.axis === 'y' && Math.abs(g.pos - wallX) < 0.2 && g.a < cy + 1.0 && g.b > cy - 1.0)
        const hearth = { ...span, x0: side === 0 ? span.x0 : span.x0 - 0.5, x1: side === 0 ? span.x1 + 0.5 : span.x1 }
        if (wallBlocked || !free(c, span) || c.doors.some((dr) => hit(dr, hearth))) continue
        c.busy.push(span)
        c.tall.push(span)
        const sx = (a: number, b: number): [number, number] => (side === 0 ? [room.x0 + a, room.x0 + b] : [room.x1 - b, room.x1 - a])
        const [fa, fb] = sx(0, 0.55)
        put(false, fa, cy - 0.75, 0.02, fb, cy + 0.75, 1.15, [0.55, 0.52, 0.48])
        const [ma, mb] = sx(0, 0.7)
        put(false, ma, cy - 0.85, 1.15, mb, cy + 0.85, 1.23, pal.wood)
        const [ba, bb] = sx(0.55, 0.57)
        put(false, ba, cy - 0.35, 0.1, bb, cy + 0.35, 0.7, [0.05, 0.04, 0.04])
        const [ga, gb] = sx(0.5, 0.54)
        put(room.lit, ga, cy - 0.2, 0.12, gb, cy + 0.2, 0.32, room.lit ? [1, 0.55, 0.15] : [0.1, 0.07, 0.06])
        // Buried 3 cm into the wall so its faces never share a plane with the wall's inner face.
        const [ca, cb] = side === 0 ? [-INSET - 0.55, -INSET + 0.03] : [room.x1 + INSET - 0.03, room.x1 + INSET + 0.55]
        put(false, ca, cy - 0.5, 0, cb, cy + 0.5, ctx.chimneyTopM, [0.52, 0.28, 0.23])
        put(false, ca - 0.05, cy - 0.55, ctx.chimneyTopM, cb + 0.05, cy + 0.55, ctx.chimneyTopM + 0.15, [0.35, 0.33, 0.32])
        focal = side === 0 ? 'W' : 'E'
        focalY = cy
        break
      }
    }
    // TV on a low stand when there is no fireplace.
    if (!focal && w >= 2.6 && d >= 2.2) {
      const tvScore = (r: Rect) => awayFromDoors(c, 0.2)(r) + Math.abs(centre(r)[0] - (c.inner.x0 + c.inner.x1) / 2) * 0.1
      const console_ = placeModel(c, 'media', { tall: true, score: tvScore }, zb, (e) => modelW(e) <= 1.7 && modelH(e) < 1.1)
      if (console_) {
        // The console is a model; the screen is still a box standing on it.
        focal = console_.spot.back
        const p = frame(console_.spot.rect, console_.spot.back, zb)
        const top = modelH(console_.e), sw = Math.min(1.0, console_.w - 0.1), u0 = (console_.w - sw) / 2
        if (console_.w > 1.3) {
          const [kx, ky] = onPiece(console_.spot.rect, console_.spot.back, (console_.w + 0.02) / 2 + sw / 2 + 0.12, console_.d / 2 + 0.01)
          setOn(['books', 'tray'], kx, ky, zb + top, backYaw[console_.spot.back], 0.3, 0.3)
        }
        p(u0, console_.d * 0.35, top + 0.02, u0 + sw, console_.d * 0.35 + 0.06, top + 0.62, [0.05, 0.05, 0.06])
        if (room.lit && !dark && rnd() < 0.5) p(u0 + 0.03, console_.d * 0.35 + 0.06, top + 0.05, u0 + sw - 0.03, console_.d * 0.35 + 0.07, top + 0.59, [0.35, 0.5, 0.8], true)
      }
      const tv = console_ ? null : place(c, { w: 1.3, d: 0.42, tall: true, score: tvScore })
      if (tv) {
        focal = tv.back
        const p = frame(tv.rect, tv.back, zb)
        p(0, 0, 0.02, 1.3, 0.42, 0.5, pal.wood)
        p(0.15, 0.1, 0.55, 1.15, 0.16, 1.1, [0.05, 0.05, 0.06])
        if (room.lit && !dark && rnd() < 0.5) p(0.18, 0.16, 0.58, 1.12, 0.17, 1.07, [0.35, 0.5, 0.8], true)
      }
    }
    // Sofa facing the focal wall, coffee table and rug in front of it.
    const sofaW = Math.min(2.0, Math.max(1.4, (focal === 'N' || focal === 'S' ? w : d) - 1.4))
    const faceBack: Side[] = focal ? [opposite[focal]] : SIDES
    const floating = (focal === 'W' || focal === 'E' ? w : d) > 5.2
    const sofaScore = (r: Rect) => (focal ? Math.abs((focal === 'W' || focal === 'E' ? centre(r)[1] : centre(r)[0]) - (focal === 'W' || focal === 'E' ? focalY : (c.inner.x0 + c.inner.x1) / 2)) * 0.8 : 0)
    const sofaOpts = { front: 0.7, back: faceBack, insets: floating ? [0, 1.2] : [0], tall: false, score: sofaScore }
    const sofaRoom = (focal === 'N' || focal === 'S' ? w : d) - 1.0
    const sofaModel = placeModel(c, 'sofa', sofaOpts, zb, (e) => modelW(e) <= Math.min(2.6, sofaRoom) && modelD(e) <= 1.1)
    const spot = sofaModel?.spot ?? place(c, { w: sofaW, d: 0.9, ...sofaOpts }) ?? (focal ? place(c, { w: sofaW, d: 0.9, front: 0.7, tall: false }) : null)
    if (spot) {
      const col = pick(pal.couch)
      if (!sofaModel) couch(spot.rect, spot.back, zb, sofaW, col)
      else if (style !== 'minimal' || rnd() < 0.4) {
        // Cushions at the ends of the seat, sometimes a folded throw beside one.
        const yaw = backYaw[spot.back]
        for (const u of [0.38, sofaModel.w - 0.38]) {
          if (sofaModel.w < 1.5 || rnd() < 0.2) continue
          const [kx, ky] = onPiece(spot.rect, spot.back, u, 0.3)
          setOn([rnd() < 0.25 ? 'throw' : 'cushion'], kx, ky, zb + 0.42, yaw, 0.5, 0.5)
        }
      }
      const coffee = shuffled(library.filter((m) => m.kind === 'coffee-table' && modelW(m) <= 1.3 && modelD(m) <= 0.8))[0]
      const table = inFront(spot.rect, spot.back, 0.45, coffee ? coffee.max[0] - coffee.min[0] : 1.0, coffee ? modelD(coffee) : 0.55)
      if (inside(table, c.inner) && !c.busy.some((b) => hit(table, b)) && !c.doors.some((b) => hit(table, b))) {
        const rugRect = clip({ x0: table.x0 - 0.5, x1: table.x1 + 0.5, y0: table.y0 - 0.5, y1: table.y1 + 0.5 }, c.inner)
        if (style !== 'minimal') {
          // The biggest library rug that fits under the table, long side along the long side of the space.
          const rw = rugRect.x1 - rugRect.x0, rd = rugRect.y1 - rugRect.y0
          const rugs = library.filter((m) => m.kind === 'rug' && ((modelW(m) <= rw && modelD(m) <= rd) || (modelD(m) <= rw && modelW(m) <= rd)))
          const rug = rugs.length ? shuffled(rugs.sort((a, b) => modelW(b) * modelD(b) - modelW(a) * modelD(a)).slice(0, 3))[0] : undefined
          if (rug) emit(rug, (rugRect.x0 + rugRect.x1) / 2, (rugRect.y0 + rugRect.y1) / 2, modelW(rug) <= rw && modelD(rug) <= rd ? 0 : 90, zb)
          else put(false, rugRect.x0, rugRect.y0, zb + 0.02, rugRect.x1, rugRect.y1, zb + 0.035, pal.rug)
        }
        if (coffee) {
          emit(coffee, (table.x0 + table.x1) / 2, (table.y0 + table.y1) / 2, backYaw[spot.back], zb)
          if (rnd() < 0.8) setOn(['books', 'tray'], (table.x0 + table.x1) / 2, (table.y0 + table.y1) / 2, zb + modelH(coffee), backYaw[spot.back], 0.4, 0.3)
        }
        else put(false, table.x0, table.y0, zb + 0.02, table.x1, table.y1, zb + 0.42, pal.wood)
        c.busy.push(table)
      }
      if (style === 'fancy' || style === 'cluttered' || rnd() < 0.4) {
        const chairOpts = { back: SIDES, tall: false, score: (r: Rect) => cornerScore(c)(r) * 0.5, front: 0.5 }
        const armchair = placeModel(c, 'armchair', chairOpts, zb, (e) => modelW(e) <= 1.1 && modelD(e) <= 1.1)
        if (armchair && rnd() < 0.5) {
          const [kx, ky] = onPiece(armchair.spot.rect, armchair.spot.back, (armchair.w + 0.02) / 2, 0.3)
          setOn(['cushion'], kx, ky, zb + 0.4, backYaw[armchair.spot.back], 0.5, 0.5)
        }
        if (!armchair) {
          const chair = place(c, { w: 0.85, d: 0.85, ...chairOpts })
          if (chair) couch(chair.rect, chair.back, zb, 0.85, pick(pal.couch))
        }
      }
    }
    if (style === 'cluttered' || rnd() < 0.35) {
      const bookcase = placeModel(c, 'bookcase', { tall: true, front: 0.5, score: cornerScore(c) }, zb, (e) => modelW(e) <= 1.3)
      if (bookcase && rnd() < 0.6) {
        const [bx, by] = centre(bookcase.spot.rect)
        setOn(['books'], bx, by, zb + modelH(bookcase.e), backYaw[bookcase.spot.back], Math.min(0.4, bookcase.w * 0.6), Math.min(0.3, bookcase.d))
      }
      if (!bookcase) {
        const shelf = place(c, { w: 0.9, d: 0.3, tall: true, front: 0.5, score: cornerScore(c) })
        if (shelf) { c.tall.push(shelf.rect); bookshelf(shelf.rect, shelf.back, zb) }
      }
    }
    const treeChance = style === 'fancy' ? 0.8 : style === 'minimal' ? 0.45 : 0.65
    if (rnd() < treeChance) tree(c, zb)
    floorLamp(c, zb)
    if (studio) {
      kitchenRuns(c, zb, 1)
      bed(c, zb)
    }
  }

  /** Framed pieces on bare stretches of wall: clear of doors, windows and the backs of tall furniture. */
  function hangArt(c: Ctx, zb: number, count: number) {
    const { room } = c
    const arts = library.filter((m) => m.kind === 'art')
    const hung: Rect[] = []
    for (let n = 0; n < count && arts.length; n++) {
      for (let attempt = 0; attempt < 14; attempt++) {
        const e = pick(arts), side = pick(SIDES), w = modelW(e), d = modelD(e)
        const along = side === 'S' || side === 'N'
        const lo = (along ? room.x0 : room.y0) + 0.3, hi = (along ? room.x1 : room.y1) - 0.3 - w
        if (hi < lo) continue
        const a = lo + rnd() * (hi - lo)
        const strip: Rect = side === 'S' ? { x0: a - 0.1, x1: a + w + 0.1, y0: room.y0, y1: room.y0 + 0.3 }
          : side === 'N' ? { x0: a - 0.1, x1: a + w + 0.1, y0: room.y1 - 0.3, y1: room.y1 }
          : side === 'W' ? { y0: a - 0.1, y1: a + w + 0.1, x0: room.x0, x1: room.x0 + 0.3 }
          : { y0: a - 0.1, y1: a + w + 0.1, x0: room.x1 - 0.3, x1: room.x1 }
        if ([...c.doors, ...c.windows, ...c.tall, ...hung].some((b) => hit(strip, b))) continue
        hung.push(strip)
        // The piece's back is its mount plane: its footprint centre sits half its depth out from the wall.
        const cx = along ? a + w / 2 : side === 'W' ? room.x0 + d / 2 : room.x1 - d / 2
        const cy = !along ? a + w / 2 : side === 'S' ? room.y0 + d / 2 : room.y1 - d / 2
        emit(e, cx, cy, backYaw[side], zb + 1.45 + (rnd() - 0.5) * 0.12 + e.min[1])
        break
      }
    }
  }

  function furnish(room: Room, f: number, studio: boolean) {
    const zb = f * floorH * T
    const c = buildCtx(room, f, gaps)
    // Ceiling fixture.
    {
      const on = room.lit
      const cx = (room.x0 + room.x1) / 2, cy = (room.y0 + room.y1) / 2
      const fixture = shuffled(library.filter((m) => m.kind === 'ceiling-light' && modelW(m) <= 0.9))[0]
      if (fixture) {
        emit(fixture, cx, cy, 0, zb + ceilingZ, true)
        // The game puts its point light on this small box, tucked up inside the fixture.
        put(on, cx - 0.03, cy - 0.03, zb + ceilingZ - 0.1, cx + 0.03, cy + 0.03, zb + ceilingZ - 0.06, on ? [1, 0.9, 0.6] : [0.35, 0.34, 0.3])
      } else put(on, cx - 0.15, cy - 0.15, zb + ceilingZ - 0.04, cx + 0.15, cy + 0.15, zb + ceilingZ, on ? [1, 0.9, 0.6] : [0.35, 0.34, 0.3])
      if (on) items[items.length - 1].light = true
    }
    if (room.kind === 'living') { livingRoom(c, zb, studio); hangArt(c, zb, style === 'minimal' ? 1 : style === 'plain' ? 2 : 3) }
    else if (room.kind === 'kitchen') kitchenRuns(c, zb, 1 + (rnd() < 0.7 ? 1 : 0) + (rnd() < 0.25 ? 1 : 0))
    else if (room.kind === 'bed') {
      bed(c, zb)
      wardrobe(c, zb)
      dresser(c, zb)
      if (style === 'cluttered' || rnd() < 0.3) desk(c, zb)
      if (style === 'fancy' || rnd() < 0.2) floorLamp(c, zb)
      hangArt(c, zb, 1 + (rnd() < 0.5 ? 1 : 0))
    } else {
      // Bathroom: tub along the far wall, toilet and vanity wherever they fit without blocking the door.
      const tub = place(c, { w: 1.55, d: 0.75, front: 0.5, score: (r) => awayFromDoors(c, 0.2)(r) + cornerScore(c)(r) * 0.3 })
      if (tub) {
        const p = frame(tub.rect, tub.back, zb)
        p(0, 0, 0.02, 1.55, 0.75, 0.55, [0.93, 0.93, 0.91])
        p(0.07, 0.07, 0.5, 1.48, 0.68, 0.56, [0.55, 0.7, 0.78])
        p(0.05, 0, 0.55, 0.12, 0.1, 0.7, [0.7, 0.7, 0.72])
      }
      const toilet = place(c, { w: 0.4, d: 0.68, front: 0.55, score: cornerScore(c) })
      if (toilet) {
        const p = frame(toilet.rect, toilet.back, zb)
        p(0.02, 0, 0.02, 0.38, 0.2, 0.75, [0.92, 0.92, 0.9])
        p(0.04, 0.2, 0.02, 0.36, 0.64, 0.42, [0.92, 0.92, 0.9])
      }
      const sink = place(c, { w: 0.65, d: 0.45, front: 0.5, tall: true, score: cornerScore(c) })
      if (sink) {
        const p = frame(sink.rect, sink.back, zb)
        p(0, 0, 0.02, 0.65, 0.45, 0.85, [0.85, 0.82, 0.76])
        p(0.05, 0.05, 0.85, 0.6, 0.4, 0.87, [0.95, 0.95, 0.95])
        p(0.07, 0, 1.1, 0.58, 0.03, 1.7, [0.7, 0.82, 0.88])
      }
    }
  }

  roomsByFloor.forEach((rooms, f) => {
    for (const room of rooms) furnish(room, f, rooms.length === 1 && f === 0)
  })
  return items
}
