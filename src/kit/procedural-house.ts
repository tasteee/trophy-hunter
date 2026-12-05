// GENERATED COPY of christmas-0/src/procedural-house.ts. Edit the original and run tools/sync-kit.ts.
// Procedural houses built from the building kit's own pieces. A house is a `BuildingDraft` (walls and rectangular
// slabs in building-local quarter-inch ticks) that passes the same `validateBuilding` the editor uses, plus a roof
// and a decoration list kept beside it. The generated draft can be opened, edited and saved in the editor.
//
// Building-local frame: the interior floor is x 0..W, y 0..D. The front wall is the south wall (y = 0, facing -y).
// Exterior walls sit outside that rectangle (24 ticks thick), the floor slab reaches their outer faces.
import type { BuildingDraft } from './building-authoring.ts'
import { openingProfiles, validateBuilding } from './building-authoring.ts'
import type { BlockoutSlab } from './blockout-model.ts'
import type { Opening, Wall } from './fixture-room.ts'
import { decorate, finishRooms, styles, type DecorItem, type Gap, type HouseProp, type Room, type RoomFinish, type RoomKind } from './house-decor.ts'

export type { DecorItem, HouseProp, RoomFinish } from './house-decor.ts'

const T = 0.00635
const doorKey = 'door.38x84.exterior6.v1'
const windowKey = 'window.36x48.exterior6.v1'
const passageKey = 'house-interior-door.v1'
const wideKey = 'house-dining-passage.v1'
const MARGIN = 16

export interface HouseRoof {
  kind: 'gable-x' | 'gable-y' | 'flat'
  min: [number, number]
  max: [number, number]
  eave: number
  rise: number
  /** Slopes on all four sides instead of gable ends; the ridge still runs along `kind`. */
  hip?: boolean
}

// Roof pitch and hip-or-gable come from the seed alone, so the distant stand-in boxes (downtown.ts) and the roof
// perches for Santa and the creatures can match the kit house's roof without building it.
const seedUnit = (seed: number, salt: number) => {
  let h = Math.imul((seed | 0) ^ Math.imul(salt, 0x9e3779b1), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
/** Rise over run of a pitched roof. */
export const roofPitchFor = (seed: number) => 0.3 + seedUnit(seed, 1) * 0.12
/** Hip roofs where the survey says so, and on about a third of the rest (common on Texas ranch houses). */
export const hipRoofFor = (seed: number, shape?: string) => shape === 'hip' || (shape !== 'gable' && seedUnit(seed, 2) < 0.35)

export type WallMaterial = 'brick' | 'lap-siding' | 'board-batten' | 'wood-plank' | 'stucco' | 'adobe' | 'stone'
export type RoofMaterial = 'shingle' | 'metal' | 'clay-tile' | 'shake'

/** How the outside of a house looks. Colours are hex; `wallColor` is left out for painted materials so the map's
 * per-building colour (from photos or neighbourhood palettes) is used instead. */
export interface HouseStyle {
  wall: WallMaterial
  wallColor?: string
  roof: RoofMaterial
  roofColor?: string
  doorColor: string
}

export interface HouseBundle {
  version: 1
  /** Structural walls and slabs. Valid editor data. */
  draft: BuildingDraft
  roof: HouseRoof
  decor: DecorItem[]
  /** Furniture and decoration from the model library, in interior building ticks. Older saved bundles lack it. */
  props?: HouseProp[]
  /** Exterior materials. Older saved bundles lack it. */
  style?: HouseStyle
  /** Wall covering and floor per room, interior ticks. Older saved bundles lack it. */
  rooms?: RoomFinish[]
  /** Interior size in ticks. */
  size: { width: number; depth: number; floorHeight: number; floors: number }
}

export interface HouseParams {
  /** Interior floor size in ticks (inside the exterior walls). */
  widthTicks: number
  depthTicks: number
  /** Overall height in ticks from the floor to the eave, used to choose floors and floor height. */
  totalHeightTicks: number
  floors?: number
  frontWindows?: number
  frontDoors?: number
  /** A wing of a larger building: no front door by default. */
  noDoor?: boolean
  roofShape?: string
  seed: number
  /** Furnish the rooms (houses). */
  interior: boolean
  /** Pitched roof (otherwise the roof deck is the top). */
  gable: boolean
  /** Known materials (from photos or the county roll); otherwise chosen from the seed. */
  wallMaterial?: WallMaterial
  roofMaterial?: RoofMaterial
}

function rand(seed: number) {
  // mulberry32: the old linear generator gave correlated first draws for nearby seeds.
  let s = seed >>> 0 || 1
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const snap4 = (v: number) => Math.round(v / 4) * 4

type Part = { vertical: boolean; pos: number; from: number; to: number; doors: number[]; wide?: boolean }

export function planRooms(W: number, D: number, rnd: () => number, upper: boolean, dark: boolean): { rooms: Room[]; parts: Part[] } {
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


type Span = [number, number]

/** Every door, passage and window of a draft in interior metres, so furniture can keep clear of them. */
export function openingGaps(draft: BuildingDraft, W: number, D: number, floorH: number): Gap[] {
  const out: Gap[] = []
  for (const wall of draft.walls) {
    const level = Math.round(wall.pivot[2] / floorH)
    const side = /^(south|north|east|west)-/.exec(wall.id)?.[1]
    for (const o of wall.openings) {
      const kind: Gap['kind'] = o.z === 0 ? 'door' : 'window'
      let g: Omit<Gap, 'kind' | 'level'>
      if (side === 'south') g = { axis: 'x', pos: 0, a: W + 24 - o.x - o.width, b: W + 24 - o.x }
      else if (side === 'north') g = { axis: 'x', pos: D, a: o.x - 24, b: o.x - 24 + o.width }
      else if (side === 'east') g = { axis: 'y', pos: W, a: D - o.x - o.width, b: D - o.x }
      else if (side === 'west') g = { axis: 'y', pos: 0, a: o.x, b: o.x + o.width }
      else if (wall.quarterTurn === 1) g = { axis: 'y', pos: wall.pivot[0], a: wall.pivot[1] + o.x, b: wall.pivot[1] + o.x + o.width }
      else g = { axis: 'x', pos: wall.pivot[1], a: wall.pivot[0] + o.x, b: wall.pivot[0] + o.x + o.width }
      out.push({ ...g, pos: g.pos * T, a: g.a * T, b: g.b * T, kind, level })
    }
  }
  return out
}

const wallMaterials: WallMaterial[] = ['lap-siding', 'lap-siding', 'lap-siding', 'lap-siding', 'brick', 'brick', 'brick', 'board-batten', 'wood-plank', 'stucco', 'stucco', 'adobe', 'stone']
const brickColors = ['#9a4a38', '#8a4132', '#7a5442', '#b98a62', '#c9b27c', '#d9d4c8']
const stoneColors = ['#9d978c', '#8b8479', '#a79c88']
const adobeColors = ['#c99f78', '#d0ab84', '#b98d66']
const woodColors = ['#8a6544', '#a98255', '#6f5238']
const metalColors = ['#8b2f2a', '#4d6a55', '#7c8286', '#3f4a59', '#a8a8a2']
const doorColors = ['#7a2a24', '#2d4a66', '#2f5a3a', '#4a3322', '#1c1c1e', '#c9b27c', '#8a3b22']
export function generateHouse(params: HouseParams): HouseBundle {
  const rnd = rand(params.seed)
  const W = snap4(params.widthTicks)
  const D = snap4(params.depthTicks)
  const floors = Math.max(1, Math.min(4, params.floors ?? Math.round(params.totalHeightTicks / 480)))
  const floorH = Math.max(400, Math.min(560, snap4(params.totalHeightTicks / floors)))
  const wallH = floorH - 48
  const flip = rnd() < 0.5
  const dark = rnd() < 0.3
  const style = styles[Math.floor(rnd() * styles.length)]
  const Wm = W * T, Dm = D * T
  const pickOf = <V,>(list: V[]) => list[Math.floor(rnd() * list.length)]
  const wallMaterial = params.wallMaterial ?? pickOf(wallMaterials)
  const roofMaterial: RoofMaterial = params.roofMaterial ?? (params.gable ? (() => { const r = rnd(); return r < 0.74 ? 'shingle' : r < 0.9 ? 'metal' : r < 0.95 ? 'clay-tile' : 'shake' })() : 'shingle')
  const houseStyle: HouseStyle = {
    wall: wallMaterial,
    ...(wallMaterial === 'brick' ? { wallColor: pickOf(brickColors) } : wallMaterial === 'stone' ? { wallColor: pickOf(stoneColors) }
      : wallMaterial === 'adobe' ? { wallColor: pickOf(adobeColors) } : wallMaterial === 'wood-plank' ? { wallColor: pickOf(woodColors) } : {}),
    roof: roofMaterial,
    ...(roofMaterial === 'metal' ? { roofColor: pickOf(metalColors) } : roofMaterial === 'clay-tile' ? { roofColor: '#b0583a' } : roofMaterial === 'shake' ? { roofColor: '#7a6045' } : {}),
    doorColor: pickOf(doorColors),
  }

  // Rooms in metres, mirrored left to right for variety, then snapped to whole inches.
  const planned = params.interior ? Array.from({ length: floors }, (_, f) => planRooms(Wm, Dm, rnd, f > 0, dark)) : []
  const mirror = (x: number) => (flip ? Wm - x : x)
  const roomsByFloor: Room[][] = planned.map(({ rooms }) => rooms.map((r) => {
    const a = mirror(r.x0), b = mirror(r.x1)
    return { ...r, x0: Math.min(a, b), x1: Math.max(a, b) }
  }))
  const walls: Wall[] = []
  const slabs: BlockoutSlab[] = []

  // Where partitions touch an exterior wall, openings keep clear (keep-outs by wall, in interior coordinates).
  const keepout: Record<'south' | 'north' | 'east' | 'west', Span[]> = { south: [], north: [], east: [], west: [] }
  type Cut = { vertical: boolean; pos: number; from: number; to: number; doors: number[]; wide: boolean }
  const cutsByFloor: Cut[][] = planned.map(({ parts }) => {
    const horizontal = parts.find((p) => !p.vertical)
    const py = horizontal ? snap4(horizontal.pos / T) : undefined
    return parts.map((p) => {
      const vertical = p.vertical
      const pos = vertical ? snap4(mirror(p.pos) / T) : snap4(p.pos / T)
      const doors = p.doors.map((d) => snap4((vertical ? d : mirror(d)) / T))
      let from: number, to: number
      if (vertical) {
        from = p.from <= 0.01 || py === undefined ? 0 : py + 8
        to = p.to >= Dm - 0.01 || py === undefined ? D : py - 8
      } else { from = 0; to = W }
      return { vertical, pos, from, to, doors, wide: !!p.wide }
    })
  })
  cutsByFloor.forEach((cuts) => {
    for (const cut of cuts) {
      if (cut.vertical) {
        if (cut.from === 0) keepout.south.push([cut.pos - 8 - MARGIN * 2, cut.pos + 8 + MARGIN * 2])
        if (cut.to === D) keepout.north.push([cut.pos - 8 - MARGIN * 2, cut.pos + 8 + MARGIN * 2])
      } else {
        keepout.west.push([cut.pos - 8 - MARGIN * 2, cut.pos + 8 + MARGIN * 2])
        keepout.east.push([cut.pos - 8 - MARGIN * 2, cut.pos + 8 + MARGIN * 2])
      }
    }
  })
  const clear = (side: keyof typeof keepout, a: number, w: number) =>
    keepout[side].every(([lo, hi]) => a + w <= lo || a >= hi)

  const sideOf = { south: { span: W }, north: { span: W }, east: { span: D }, west: { span: D } }
  const wallFor = (side: keyof typeof sideOf, f: number): Wall => {
    const z = f * floorH
    const base = { profile: 'wall.exterior.6in.v1' as const, height: wallH, finish: { inside: 'plaster' as const, outside: 'siding' as const }, openings: [] as Opening[] }
    switch (side) {
      case 'south': return { id: `south-${f}`, ...base, pivot: [W + 24, -12, z], quarterTurn: 2, length: W + 48 }
      case 'north': return { id: `north-${f}`, ...base, pivot: [-24, D + 12, z], quarterTurn: 0, length: W + 48 }
      case 'east': return { id: `east-${f}`, ...base, pivot: [W + 12, D, z], quarterTurn: 3, length: D }
      default: return { id: `west-${f}`, ...base, pivot: [-12, 0, z], quarterTurn: 1, length: D }
    }
  }
  // Interior coordinate a (left edge, looking at the wall from outside... see below) to the wall's local x.
  const localX = (side: keyof typeof sideOf, a: number, w: number) => {
    switch (side) {
      case 'south': return W + 24 - (a + w)
      case 'north': return a + 24
      case 'east': return D - (a + w)
      default: return a
    }
  }
  const addCut = (wall: Wall, side: keyof typeof sideOf, key: string, a: number, z: number) => {
    const p = openingProfiles[key]
    wall.openings.push({ id: `${wall.id}-o${wall.openings.length}`, key, x: localX(side, a, p.width), z, width: p.width, height: p.height })
  }

  const spec = { doors: params.frontDoors, windows: params.frontWindows }
  for (let f = 0; f < floors; f++) {
    for (const side of ['south', 'north', 'east', 'west'] as const) {
      const wall = wallFor(side, f)
      const span = sideOf[side].span
      const sill = 144
      if (side === 'south' && spec.windows != null) {
        const doors = params.noDoor ? 0 : Math.max(spec.doors ?? 1, 1) // a house always has a front door
        const wanted = doors + Math.ceil(spec.windows / floors)
        const n = Math.max(1, Math.min(wanted, Math.floor(span / 200)))
        const doorSlots = new Set(Array.from({ length: Math.min(doors, n) }, (_, j) => Math.round(((j + 0.5) * n) / Math.min(doors, n) - 0.5)))
        for (let k = 0; k < n; k++) {
          const isDoor = doorSlots.has(k) && f === 0
          const w = openingProfiles[isDoor ? doorKey : windowKey].width
          const a = snap4((((k + 0.5) * span) / n) - w / 2)
          if (a < MARGIN || a + w > span - MARGIN || !clear(side, a, w)) continue
          addCut(wall, side, isDoor ? doorKey : windowKey, a, isDoor ? 0 : sill)
        }
      } else {
        if (side === 'south' && f === 0 && !params.noDoor) {
          const w = openingProfiles[doorKey].width
          const centre = span / 2 + (rnd() - 0.5) * Math.max(0, span / 3 - w)
          for (const shift of [0, 40, -40, 80, -80, 120, -120, 200, -200]) {
            const a = snap4(centre - w / 2 + shift)
            if (a >= MARGIN && a + w <= span - MARGIN && clear(side, a, w)) { addCut(wall, side, doorKey, a, 0); break }
          }
        }
        const w = openingProfiles[windowKey].width
        const count = Math.max(0, Math.floor((span - 96) / 520))
        for (let k = 0; k < count; k++) {
          const a = snap4(((k + 0.5) * span) / count - w / 2)
          if (a < MARGIN || a + w > span - MARGIN || !clear(side, a, w)) continue
          if (wall.openings.some((o) => Math.abs(o.x - localX(side, a, w)) < o.width + w)) continue
          addCut(wall, side, windowKey, a, sill)
        }
      }
      wall.openings.sort((a, b) => a.x - b.x || a.z - b.z)
      walls.push(wall)
    }
    // Partitions for this floor.
    ;(cutsByFloor[f] ?? []).forEach((cut, i) => {
      const z = f * floorH
      const length = cut.to - cut.from
      if (length < 32) return
      const wall: Wall = {
        id: `part-${f}-${i}`, profile: 'wall.partition.4in.v1', height: wallH,
        finish: { inside: 'plaster', outside: 'plaster' }, openings: [],
        ...(cut.vertical
          ? { pivot: [cut.pos, cut.from, z] as const, quarterTurn: 1 as const, length }
          : { pivot: [cut.from, cut.pos, z] as const, quarterTurn: 0 as const, length }),
      }
      const key = cut.wide ? wideKey : passageKey
      const w = openingProfiles[key].width
      // A doorway in a cross wall must stay clear of where the walls that end on it meet it (the kit rejects that).
      const meets = cut.vertical ? [] : (cutsByFloor[f] ?? []).filter((c) => c.vertical).map((c) => c.pos)
      const clearOfJoints = (a: number) => meets.every((v) => v + 8 + 24 <= a || v - 8 - 24 >= a + w)
      for (const centre of cut.doors) {
        const base = snap4(centre - cut.from - w / 2)
        for (const shift of [0, 40, -40, 80, -80, 120, -120, 160, -160, 240, -240]) {
          const x = base + shift
          if (x >= MARGIN && x + w <= length - MARGIN && clearOfJoints(cut.from + x)) {
            wall.openings.push({ id: `${wall.id}-o${wall.openings.length}`, key, x, z: 0, width: w, height: openingProfiles[key].height })
            break
          }
        }
      }
      walls.push(wall)
    })
  }

  // Slabs: ground floor, one per upper level, and the roof deck. All reach the outer wall faces.
  const slab = (id: string, top: number, finish: BlockoutSlab['finish']): BlockoutSlab => ({
    id, profile: 'slab.rect.v1', pivot: [-24, -24, top], quarterTurn: 0, width: W + 48, depth: D + 48, thickness: 48, finish,
  })
  slabs.push(slab('floor', 0, { top: 'boards', underside: 'concrete', edge: 'edge' }))
  for (let f = 1; f < floors; f++) slabs.push(slab(`level-${f}`, f * floorH, { top: 'boards', underside: 'ceiling', edge: 'edge' }))
  const deckTop = floors * floorH
  slabs.push(slab('roof-deck', deckTop, { top: params.gable ? 'plaster' : 'roof', underside: 'ceiling', edge: 'edge' }))

  // Validate with the editor's own rules, dropping the least important content until the draft is valid.
  let draft: BuildingDraft = { version: 1, walls, slabs }
  // Least damaging first: keep every door, then drop only windows, then partitions, then all openings.
  const attempts: (() => BuildingDraft)[] = [
    () => draft,
    () => ({ ...draft, walls: draft.walls.map((w) => ({ ...w, openings: w.openings.filter((o) => w.id.startsWith('part-') || o.z === 0) })) }),
    () => ({ ...draft, walls: draft.walls.filter((w) => !w.id.startsWith('part-')) }),
    () => ({ ...draft, walls: draft.walls.filter((w) => !w.id.startsWith('part-')).map((w) => ({ ...w, openings: [] })) }),
  ]
  let valid: BuildingDraft | undefined
  for (const attempt of attempts) {
    try { valid = validateBuilding(attempt()); break } catch { /* try a simpler version */ }
  }
  if (!valid) throw new Error('Generated house failed validation even without openings.')
  draft = valid
  const hasPartitions = draft.walls.some((w) => w.id.startsWith('part-'))

  const long = W >= D
  const span = long ? D : W
  // Still draw from rnd so every later random choice for this seed stays the same as before.
  if (params.gable) rnd()
  const rise = params.gable ? Math.round((span / 2 + 24) * roofPitchFor(params.seed)) : 0
  const roof: HouseRoof = {
    kind: params.gable ? (long ? 'gable-x' : 'gable-y') : 'flat',
    min: [-24, -24], max: [W + 24, D + 24], eave: deckTop, rise,
    ...(params.gable && hipRoofFor(params.seed, params.roofShape) ? { hip: true } : {}),
  }

  const furnished = params.interior
    ? (hasPartitions ? roomsByFloor : roomsByFloor.map((rooms) => rooms.slice(0, 1).map((r) => ({ ...r, x0: 0, y0: 0, x1: Wm, y1: Dm }))))
    : []
  const props: HouseProp[] = []
  const decor = furnished.length
    ? decorate({
      props,
      roomsByFloor: furnished, gaps: openingGaps(draft, W, D, floorH),
      floorH, style, dark, rnd, chimneyTopM: deckTop * T + (params.gable ? (span / 2) * T * 0.42 + 0.7 : 1.1),
    })
    : []
  const rooms = furnished.length ? finishRooms(furnished, rnd, style) : undefined
  return { version: 1, draft, roof, decor, ...(props.length ? { props } : {}), style: houseStyle, ...(rooms ? { rooms } : {}), size: { width: W, depth: D, floorHeight: floorH, floors } }
}

export type { RoomKind }
