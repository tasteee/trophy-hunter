// Turns a HouseBundle (walls and slabs from the building kit, a roof, decorations) into game meshes.
// Walls, openings and slabs come from the kit's own solid generators (wallSolids, insertSolids, slabSolid), the same
// ones the editor previews, so what you see here is what the editor validated.
import { BufferGeometry } from 'three'
import { openingProfiles } from './building-authoring.ts'
import { slabSolid } from './blockout-model.ts'
import { insertSolids, wallSolids, type Finish, type Solid } from './fixture-room.ts'
import type { HouseBundle, HouseStyle, RoofMaterial, WallMaterial } from './procedural-house.ts'
import type { RoomFinish } from './house-decor.ts'
import { Mesh3, type FaceTex, type P3 } from './mesh3'
import { Cell, tileSize, type CellId } from './materials'

const T = 0.00635

import type { Placement } from './house-fit.ts'
export type { Placement }

export type HouseLook = { wall: string; roof: string }
/** Triangles of solid boxes in game metres, for a physics trimesh. */
export type BoxMesh = { vertices: number[]; indices: number[] }
/** A front or back door: its leaf as a mesh in world coordinates, the hinge, and how far it swings open (radians about Y). */
export type HouseDoor = { geometry: BufferGeometry; pivot: P3; angle: number; collision: BoxMesh; leaf: DoorLeaf }
/** What a library door leaf needs to stand in a door's place: the leaf's direction from the hinge and the wall's outward
 *  direction (both unit vectors in world x/z), and the leaf envelope's width and height in metres. */
export type DoorLeaf = { dir: [number, number]; normal: [number, number]; width: number; height: number; double: boolean }
/** A library model standing in the house: path of its GLB, where its base-centre origin goes (game metres) and its turn about Y (radians). */
export type HouseModel = { model: string; position: P3; yaw: number }
export type HouseGeometry = { main: BufferGeometry; glow?: BufferGeometry; collision: BoxMesh; doors: HouseDoor[]; lights: P3[]; models: HouseModel[] }

const rgb = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255) }
const shade = (c: number[], k: number) => c.map((v) => Math.max(0, Math.min(1, v * k)))

/** A surface: colour, and optionally a repeating pattern (see materials.ts). */
type Surface = { color: number[]; cell?: CellId; scale?: number }

const wallSurface = (m: WallMaterial, style: HouseStyle | undefined, look: HouseLook): Surface => {
  const own = style?.wallColor ? rgb(style.wallColor) : rgb(look.wall)
  switch (m) {
    case 'brick': return { color: own, cell: Cell.brick }
    case 'stone': return { color: own, cell: Cell.stone }
    case 'adobe': return { color: own, cell: Cell.stucco, scale: 1.4 }
    case 'wood-plank': return { color: own, cell: Cell.lap, scale: 1.25 }
    case 'board-batten': return { color: rgb(look.wall), cell: Cell.batten }
    case 'stucco': return { color: rgb(look.wall), cell: Cell.stucco }
    default: return { color: rgb(look.wall), cell: Cell.lap }
  }
}
const roofSurface = (m: RoofMaterial, style: HouseStyle | undefined, look: HouseLook): Surface => {
  const own = style?.roofColor ? rgb(style.roofColor) : rgb(look.roof)
  switch (m) {
    case 'metal': return { color: own, cell: Cell.metal }
    case 'clay-tile': return { color: own, cell: Cell.clay }
    case 'shake': return { color: own, cell: Cell.shingle, scale: 1.6 }
    default: return { color: own, cell: Cell.shingle }
  }
}
const wallpaperCell: Record<RoomFinish['wall'], { cell: CellId; scale: number }> = {
  paint: { cell: Cell.plaster, scale: 1 }, stripe: { cell: Cell.stripe, scale: 1 }, floral: { cell: Cell.floral, scale: 1 }, tile: { cell: Cell.tile, scale: 0.5 },
}
const floorCell: Record<RoomFinish['floor'], { cell: CellId; scale: number }> = {
  wood: { cell: Cell.wood, scale: 1 }, carpet: { cell: Cell.carpet, scale: 1 }, tile: { cell: Cell.tile, scale: 2 },
}

export function renderHouse(bundle: HouseBundle, placement: Placement, baseY: number, look: HouseLook, overhang = 0.3):
  HouseGeometry {
  const main = new Mesh3()
  const collision: BoxMesh = { vertices: [], indices: [] }
  const doors: HouseDoor[] = []
  const addBox = (target: BoxMesh, min: readonly number[], max: readonly number[]) => {
    const base = target.vertices.length / 3
    for (let i = 0; i < 8; i++) target.vertices.push(...world(i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]))
    for (const [a, b, c, d] of [[0, 1, 3, 2], [4, 6, 7, 5], [0, 2, 6, 4], [1, 5, 7, 3], [0, 4, 5, 1], [2, 3, 7, 6]]) {
      target.indices.push(base + a, base + b, base + c, base + a, base + c, base + d)
    }
  }
  const glow = new Mesh3()
  const { origin, ax, ay } = placement
  const world = (x: number, y: number, z: number): P3 => [
    origin[0] + ax[0] * x * T + ay[0] * y * T, baseY + z * T, origin[1] + ax[1] * x * T + ay[1] * y * T,
  ]
  const X: P3 = [ax[0], 0, ax[1]], Y: P3 = [ay[0], 0, ay[1]]
  const neg = (p: P3): P3 => [-p[0], -p[1], -p[2]]

  const origin3: P3 = [origin[0], baseY, origin[1]]
  const UP: P3 = [0, 1, 0]
  const texFor = (surface: Surface, u: P3, v: P3): FaceTex | undefined => {
    if (surface.cell === undefined) return undefined
    const [su, sv] = tileSize[surface.cell], k = surface.scale ?? 1
    return { cell: surface.cell, size: [su * k, sv * k], u, v, origin: origin3 }
  }
  const style = bundle.style
  const exterior = wallSurface(style?.wall ?? 'lap-siding', style, look)
  const roofLook = roofSurface(style?.roof ?? 'shingle', style, look)
  const floorH = bundle.size.floorHeight
  const roomAt = (x: number, y: number, z: number): RoomFinish | undefined => {
    const level = Math.floor(z / floorH)
    return bundle.rooms?.find((r) => r.level === level && x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1)
  }
  /** What one face of a kit solid looks like. `face` is 0..5 as -x, +x, -y, +y, -z, +z in the building frame. */
  const surfaceOf = (f: Finish, s: Solid, face: number): Surface => {
    switch (f) {
      case 'siding': case 'sage': case 'gray-siding': return exterior
      case 'edge': return { color: shade(exterior.color, 0.82) }
      case 'plaster': case 'cream': case 'ceiling': case 'boards': {
        const axis = face >> 1, sign = face & 1 ? 1 : -1
        const c = [(s.min[0] + s.max[0]) / 2, (s.min[1] + s.max[1]) / 2, (s.min[2] + s.max[2]) / 2]
        c[axis] = sign > 0 ? s.max[axis] : s.min[axis]
        c[axis] += sign * 3
        const room = roomAt(c[0], c[1], c[2])
        if (f === 'ceiling') return { color: [0.93, 0.92, 0.88], cell: Cell.plaster }
        if (!room) return f === 'boards' ? { color: [0.55, 0.42, 0.3] } : { color: [0.86, 0.83, 0.76] }
        if (f === 'boards') return { color: rgb(room.floorColor), cell: floorCell[room.floor].cell, scale: floorCell[room.floor].scale }
        return { color: rgb(room.wallColor), cell: wallpaperCell[room.wall].cell, scale: wallpaperCell[room.wall].scale }
      }
      case 'concrete': case 'ground': return { color: [0.62, 0.6, 0.57] }
      case 'door': return { color: rgb(style?.doorColor ?? '#5c3824') }
      case 'frame': return { color: [0.93, 0.92, 0.88] }
      case 'dark-frame': return { color: [0.15, 0.15, 0.16] }
      case 'glass': return { color: [0.28, 0.4, 0.5] }
      case 'roof': return { color: shade(roofLook.color, 0.9), cell: Cell.membrane }
      default: return { color: rgb(look.wall) }
    }
  }

  const box = (target: Mesh3, min: readonly number[], max: readonly number[], surfaces: Surface[]) => {
    const [x0, y0, z0] = min, [x1, y1, z1] = max
    const w = world
    const faces: [P3[], P3][] = [
      [[w(x0, y0, z0), w(x0, y1, z0), w(x0, y1, z1), w(x0, y0, z1)], neg(X)],
      [[w(x1, y0, z0), w(x1, y1, z0), w(x1, y1, z1), w(x1, y0, z1)], X],
      [[w(x0, y0, z0), w(x1, y0, z0), w(x1, y0, z1), w(x0, y0, z1)], neg(Y)],
      [[w(x0, y1, z0), w(x1, y1, z0), w(x1, y1, z1), w(x0, y1, z1)], Y],
      [[w(x0, y0, z0), w(x0, y1, z0), w(x1, y1, z0), w(x1, y0, z0)], [0, -1, 0]],
      [[w(x0, y0, z1), w(x1, y0, z1), w(x1, y1, z1), w(x0, y1, z1)], [0, 1, 0]],
    ]
    faces.forEach(([c, n], i) => {
      const sf = surfaces[i]
      // Walls run along X or Y of the building; floors and ceilings use both. Pattern origin is the house corner.
      const tex = texFor(sf, i < 2 ? Y : i < 4 ? X : X, i < 4 ? UP : Y)
      target.quad(c[0], c[1], c[2], c[3], n, sf.color, tex)
    })
  }
  const flat = (hexOrRgb: number[]): Surface[] => Array(6).fill({ color: hexOrRgb })
  const solid = (s: Solid) => { box(main, s.min, s.max, s.finishes.map((f, i) => surfaceOf(f, s, i))); addBox(collision, s.min, s.max) }
  const mid = (s: Solid) => [(s.min[0] + s.max[0]) / 2, (s.min[1] + s.max[1]) / 2]
  const dirAngle = (dx: number, dy: number) => Math.atan2(-(ax[1] * dx + ay[1] * dy), ax[0] * dx + ay[0] * dy)

  for (const wall of bundle.draft.walls) {
    for (const s of wallSolids(wall, openingProfiles)) solid(s)
    // Frames; the glass is left out so windows are open, except fixed storefront glass (`solidGlass`), which blocks
    // movement but is not drawn. Door leaves are separate, swinging meshes. A leaf is one envelope solid
    // (`<id>:leaf`, or `<id>:leaf-a` and `<id>:leaf-b` on a double door) plus optional drawn parts named
    // `<envelope>.<part>`; the envelope gives the hinge and the whole leaf, parts included, swings and collides together.
    const open = insertSolids(wall, true, openingProfiles)
    const closed = insertSolids(wall, false, openingProfiles)
    const blockingGlass = new Set(wall.openings.filter((o) => openingProfiles[o.key]?.solidGlass).map((o) => `${o.id}:glass`))
    const isLeafPart = (id: string) => /:leaf(?:-[ab])?\./.test(id)
    for (const s of closed) {
      if (isLeafPart(s.id)) continue
      if (blockingGlass.has(s.id)) {
        // The pane is only 2 ticks thick; give its collision the frame's 4 in depth so nothing slips through it.
        const axis = s.max[0] - s.min[0] < s.max[1] - s.min[1] ? 0 : 1
        const centre = (s.min[axis] + s.max[axis]) / 2
        const min = [...s.min], max = [...s.max]
        min[axis] = centre - 8
        max[axis] = centre + 8
        addBox(collision, min, max)
        continue
      }
      if (/:glass/.test(s.id)) continue
      if (!/:leaf(?:-[ab])?$/.test(s.id)) { solid(s); continue }
      const o = open.find((x) => x.id === s.id)
      if (!o) { solid(s); continue }
      // The hinge is where the closed and open leaves overlap; the leaf swings from its closed direction to its open one.
      const px = (Math.max(s.min[0], o.min[0]) + Math.min(s.max[0], o.max[0])) / 2
      const py = (Math.max(s.min[1], o.min[1]) + Math.min(s.max[1], o.max[1])) / 2
      const [sx, sy] = mid(s), [ox, oy] = mid(o)
      let angle = dirAngle(ox - px, oy - py) - dirAngle(sx - px, sy - py)
      while (angle > Math.PI) angle -= 2 * Math.PI
      while (angle < -Math.PI) angle += 2 * Math.PI
      const leaf = new Mesh3()
      const parts = closed.filter((p) => p.id.startsWith(`${s.id}.`))
      // A single door draws its envelope; a glass leaf draws only its frame bars, so the pane stays see-through.
      for (const p of parts.length ? parts : [s]) box(leaf, p.min, p.max, p.finishes.map((f, i) => surfaceOf(f, p, i)))
      const leafCollision: BoxMesh = { vertices: [], indices: [] }
      for (const p of [s, ...parts]) addBox(leafCollision, p.min, p.max)
      const unit = (x: number, z: number): [number, number] => { const l = Math.hypot(x, z) || 1; return [x / l, z / l] }
      const from = world(px, py, 0), toMid = world(sx, sy, 0)
      const turn = ((wall.quarterTurn % 4) + 4) % 4
      const [wx, wy] = [[0, 1], [-1, 0], [0, -1], [1, 0]][turn] // the wall's outside (+y in wall space), in building x/y
      const outside = world(wx, wy, 0), wall0 = world(0, 0, 0)
      doors.push({
        geometry: leaf.geometry(), pivot: world(px, py, s.min[2]), angle, collision: leafCollision,
        leaf: {
          dir: unit(toMid[0] - from[0], toMid[2] - from[2]), normal: unit(outside[0] - wall0[0], outside[2] - wall0[2]),
          width: Math.max(s.max[0] - s.min[0], s.max[1] - s.min[1]) * T, height: (s.max[2] - s.min[2]) * T,
          double: /:leaf-[ab]$/.test(s.id),
        },
      })
    }
  }
  for (const slab of bundle.draft.slabs) solid(slabSolid(slab))

  for (const item of bundle.decor) box(item.glow ? glow : main, item.min, item.max, flat(rgb(item.color)))

  const { roof } = bundle
  if (roof.kind !== 'flat' && roof.rise > 0) {
    const [x0, y0] = roof.min, [x1, y1] = roof.max
    const alongX = roof.kind === 'gable-x'
    const a0 = alongX ? x0 : y0, a1 = alongX ? x1 : y1 // along the ridge
    const b0 = alongX ? y0 : x0, b1 = alongX ? y1 : x1 // across the ridge
    const bm = (b0 + b1) / 2
    const under = shade(roofLook.color, 0.6)
    const pt = (a: number, b: number, z: number): P3 => (alongX ? world(a, b, z) : world(b, a, z))
    const drop = (overhang / T) * (roof.rise / ((b1 - b0) / 2)) // height lost over the eave overhang
    const over = overhang / T, rake = 0.15 / T
    const ridge = alongX ? X : Y, across = alongX ? Y : X
    const slopeNormal = (sgn: number): P3 => {
      const k = roof.rise / ((b1 - b0) / 2)
      const n = Math.hypot(k, 1)
      return [across[0] * sgn * k / n, 1 / n, across[2] * sgn * k / n]
    }
    if (roof.hip) {
      // Hip: the ridge stops short of each end by half the span, and the ends slope down at the same pitch.
      const k = roof.rise / ((b1 - b0) / 2)
      const inset = (b1 - b0) / 2
      const r0 = Math.min(a0 + inset, (a0 + a1) / 2), r1 = Math.max(a1 - inset, (a0 + a1) / 2)
      const top = roof.eave + roof.rise, low = roof.eave - drop
      const half = ((b1 - b0) / 2) * T, rise = roof.rise * T, len = Math.hypot(half, rise)
      for (const sgn of [-1, 1]) {
        const bOut = sgn < 0 ? b0 - over : b1 + over
        const n = slopeNormal(sgn)
        const upSlope: P3 = [(-sgn * across[0] * half) / len, rise / len, (-sgn * across[2] * half) / len]
        const q = [pt(a0 - over, bOut, low), pt(a1 + over, bOut, low), pt(r1, bm, top), pt(r0, bm, top)] as const
        main.quad(q[0], q[1], q[2], q[3], n, roofLook.color, texFor(roofLook, ridge, upSlope))
        main.quad(q[0], q[1], q[2], q[3], neg(n), under)
      }
      for (const [a, r, sgn] of [[a0, r0, -1], [a1, r1, 1]] as const) {
        const nn = Math.hypot(k, 1)
        const n: P3 = [ridge[0] * sgn * k / nn, 1 / nn, ridge[2] * sgn * k / nn]
        const upSlope: P3 = [(-sgn * ridge[0] * half) / len, rise / len, (-sgn * ridge[2] * half) / len]
        const aOut = a + sgn * over
        const apex = pt(r, bm, top)
        const q = [pt(aOut, b0 - over, low), pt(aOut, b1 + over, low), apex, apex] as const
        main.quad(q[0], q[1], q[2], q[3], n, roofLook.color, texFor(roofLook, across, upSlope))
        main.quad(q[0], q[1], q[2], q[3], neg(n), under)
      }
    } else {
    for (const sgn of [-1, 1]) {
      const bOut = sgn < 0 ? b0 - over : b1 + over
      const n = slopeNormal(sgn)
      // Pattern runs along the ridge and up the slope, so shingle courses and metal ribs lie correctly.
      const half = ((b1 - b0) / 2) * T, rise = roof.rise * T, len = Math.hypot(half, rise)
      const upSlope: P3 = [(-sgn * across[0] * half) / len, rise / len, (-sgn * across[2] * half) / len]
      const tex = texFor(roofLook, ridge, upSlope)
      const q = [pt(a0 - rake, bOut, roof.eave - drop), pt(a1 + rake, bOut, roof.eave - drop), pt(a1 + rake, bm, roof.eave + roof.rise), pt(a0 - rake, bm, roof.eave + roof.rise)] as const
      main.quad(q[0], q[1], q[2], q[3], n, roofLook.color, tex)
      main.quad(q[0], q[1], q[2], q[3], neg(n), under)
    }
    for (const [a, sgn] of [[a0, -1], [a1, 1]] as const) {
      const nrm: P3 = [ridge[0] * sgn, 0, ridge[2] * sgn]
      const apex = pt(a, bm, roof.eave + roof.rise)
      main.quad(pt(a, b0, roof.eave), pt(a, b1, roof.eave), apex, apex, nrm, exterior.color, texFor(exterior, across, UP))
    }
    }
  }
  // Lit rooms' ceiling fixtures: where the game places real point lights.
  const lights: P3[] = bundle.decor.filter((d) => d.light).map((d) => world((d.min[0] + d.max[0]) / 2, (d.min[1] + d.max[1]) / 2, d.min[2] - 8))
  // Library furniture. A model faces building -y at yaw 0, so its turn follows where that direction ends up in the world.
  // The house frame may be mirrored in the world; the model is not, so only its position and facing are mapped.
  const models: HouseModel[] = (bundle.props ?? []).map((prop) => {
    const a = (prop.yaw * Math.PI) / 180
    const fx = Math.sin(a), fy = -Math.cos(a) // (0, -1) turned by yaw, in building x/y
    const wx = X[0] * fx + Y[0] * fy, wz = X[2] * fx + Y[2] * fy
    return { model: prop.model, position: world(prop.pivot[0], prop.pivot[1], prop.pivot[2]), yaw: Math.atan2(wx, wz) }
  })
  return { main: main.geometry(), glow: glow.pos.length ? glow.geometry() : undefined, collision, doors, lights, models }
}
