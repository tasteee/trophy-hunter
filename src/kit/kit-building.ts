// Builds a town building out of the building kit: one 6-inch exterior wall per footprint edge with door and
// window openings cut through it (kit wallSolids / insertSolids), a floor slab and a ceiling slab (12 in), and a
// roof. Dimensions are integer quarter-inch ticks inside a wall; the mesh is emitted in game metres.
import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2 } from 'three'
import { Mesh3, type P3 } from './mesh3'
import { buildInterior, sideFacing } from './interior'
import { generateHouse, type HouseBundle } from './procedural-house.ts'
import { renderHouse, type BoxMesh, type HouseDoor, type HouseModel } from './house-render'
import { fitHouses, type Placement } from './house-fit.ts'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { markPavedOutline } from '../paved-ground'
import {
  fixtureProfiles, insertSolids, validateWall, wallSolids,
  type Finish, type Opening, type OpeningProfiles, type Solid, type Wall,
} from './fixture-room'

const T = 0.00635 // metres per tick (a quarter inch)
const THICK = 24 // exterior wall thickness in ticks
const SLAB = 48 // 12 in slab
const MARGIN = 16

const doorKey = 'door.38x84.exterior6.v1'
const windowKey = 'window.36x48.exterior6.v1'
const wideKey = 'window.96x72.exterior6.v1'
const profiles: OpeningProfiles = {
  ...fixtureProfiles,
  [wideKey]: { width: 384, height: 288, wall: 'wall.exterior.6in.v1', kind: 'window' },
}

export type KitLook = { wall: string; roof: string }

const lighten = (hex: string, k: number) => {
  const n = parseInt(hex.slice(1), 16)
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v * k))))
  return c
}
const rgb = (hex: string) => lighten(hex, 1).map((v) => v / 255)

function finishColor(f: Finish, look: KitLook): number[] {
  switch (f) {
    case 'siding': case 'sage': case 'gray-siding': return rgb(look.wall)
    case 'edge': return lighten(look.wall, 0.82).map((v) => v / 255)
    case 'plaster': case 'cream': case 'ceiling': return [0.86, 0.83, 0.76]
    case 'boards': return [0.55, 0.42, 0.3]
    case 'concrete': case 'ground': return [0.62, 0.6, 0.57]
    case 'door': return [0.36, 0.22, 0.14]
    case 'frame': return [0.93, 0.92, 0.88]
    case 'dark-frame': return [0.15, 0.15, 0.16]
    case 'glass': return [0.28, 0.4, 0.5]
    case 'roof': return rgb(look.roof)
    default: return rgb(look.wall)
  }
}

type Ring = [number, number][]

export type KitSpec = { shape?: string; frontWindows?: number; frontDoors?: number; floors?: number }
// Hand-edited houses saved from the editor: src/building-overrides/<osmId>.house.json
const overrides = import.meta.glob('../building-overrides/*.house.json', { eager: true, import: 'default' }) as Record<string, { bundle?: HouseBundle; placement?: Placement; parts?: { bundle: HouseBundle; placement: Placement }[] }>
const overrideFor = (id?: string) => (id ? Object.entries(overrides).find(([path]) => path.endsWith(`/${id}.house.json`))?.[1] : undefined)

export type KitInput = {
  id?: string
  spec?: KitSpec
  ring: Ring // closed or open outline in game metres (x, z)
  baseY: number // floor level of the house
  /** Lowest ground under the footprint; a concrete foundation fills the gap down to it. */
  groundY?: number
  /** Ground height at a point; the floor is set from the ground in front of the door so the door can be walked through. */
  groundAt?: (x: number, z: number) => number
  topY: number // top of the walls
  look: KitLook
  /** Midpoints of nearby road centrelines are used to choose the front edge. */
  roads: { a: number[]; b: number[]; width: number }[]
  seed: number
}

function cleanRing(ring: Ring) {
  const pts = ring.length > 1 && ring[0][0] === ring.at(-1)![0] && ring[0][1] === ring.at(-1)![1] ? ring.slice(0, -1) : [...ring]
  const out: Ring = []
  for (const p of pts) {
    const last = out.at(-1)
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= 0.45) out.push(p)
  }
  while (out.length > 3 && Math.hypot(out[0][0] - out.at(-1)![0], out[0][1] - out.at(-1)![1]) < 0.45) out.pop()
  return out
}

function signedArea(ring: Ring) {
  let a = 0
  for (let i = 0; i < ring.length; i++) { const [x1, z1] = ring[i], [x2, z2] = ring[(i + 1) % ring.length]; a += x1 * z2 - x2 * z1 }
  return a / 2
}

function distToSegment(px: number, pz: number, a: number[], b: number[]) {
  const dx = b[0] - a[0], dz = b[1] - a[1]
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz || 1)))
  return Math.hypot(px - (a[0] + t * dx), pz - (a[1] + t * dz))
}

// Smallest-area rectangle around the ring: returns its angle, centre, and size along (u, v).
function orientedBox(ring: Ring) {
  let best = { area: Infinity, ang: 0, u0: 0, u1: 0, v0: 0, v1: 0 }
  for (let i = 0; i < ring.length; i++) {
    const [x1, z1] = ring[i], [x2, z2] = ring[(i + 1) % ring.length]
    const ang = Math.atan2(z2 - z1, x2 - x1)
    const c = Math.cos(ang), s = Math.sin(ang)
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity
    for (const [x, z] of ring) {
      const u = x * c + z * s, v = -x * s + z * c
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v)
    }
    const area = (u1 - u0) * (v1 - v0)
    if (area < best.area) best = { area, ang, u0, u1, v0, v1 }
  }
  return best
}

function rand(seed: number) {
  let s = seed >>> 0 || 1
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 }
}

export type KitResult = { main: BufferGeometry; glow?: BufferGeometry; collision?: BoxMesh; doors?: HouseDoor[]; lights?: [number, number, number][]; models?: HouseModel[] }

export function buildKitBuilding(input: KitInput): KitResult | undefined {
  const ring = cleanRing(input.ring)
  if (ring.length < 3) return undefined
  const area = Math.abs(signedArea(ring))
  if (area < 4) return undefined
  const sign = signedArea(ring) >= 0 ? 1 : -1
  const out = new Mesh3()
  const glow = new Mesh3()
  const rnd = rand(input.seed)

  const heightTicks = Math.max(360, Math.round((input.topY - input.baseY) / T))
  const floors = Math.max(1, input.spec?.floors ?? Math.round(heightTicks * T / 3.3))
  const floorTicks = Math.floor(heightTicks / floors)
  const box = orientedBox(ring)
  const boxArea = box.area
  const rectangular = area / boxArea > 0.88
  const short = Math.min(box.u1 - box.u0, box.v1 - box.v0)
  const commercial = area > 140 && floors === 1

  // Front edge: the long edge whose midpoint is nearest a road and whose outward side faces it.
  const edges = ring.map((p, i) => {
    const q = ring[(i + 1) % ring.length]
    const dx = q[0] - p[0], dz = q[1] - p[1], len = Math.hypot(dx, dz)
    const d: [number, number] = [dx / len, dz / len]
    const n: [number, number] = sign > 0 ? [d[1], -d[0]] : [-d[1], d[0]]
    const mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
    let road = Infinity
    for (const r of input.roads) {
      const dist = distToSegment(mid[0], mid[1], r.a, r.b) - r.width / 2
      if (dist < road) road = dist
    }
    return { p, q, len, d, n, mid, road }
  })
  let front = -1
  let bestScore = Infinity
  edges.forEach((e, i) => {
    if (e.len < 2.4) return
    const score = e.road - e.len * 0.15
    if (score < bestScore) { bestScore = score; front = i }
  })


  // Rectangular footprints are built from the kit's own validated draft (the same data the editor opens).
  // Odd shapes (L, T, U) become several rectangular wings, each its own editor house.
  const fits = fitHouses({ ring: input.ring, roads: input.roads, heightM: input.topY - input.baseY, seed: input.seed, spec: input.spec })
  if (fits.length) {
    const saved = overrideFor(input.id)
    const places = fits.map((fit, i) => saved?.parts?.[i]?.placement ?? fit.placement)
    const at = (pl: Placement, x: number, y: number): [number, number] =>
      [pl.origin[0] + pl.ax[0] * x * T + pl.ay[0] * y * T, pl.origin[1] + pl.ax[1] * x * T + pl.ay[1] * y * T]
    // Floor level: above the highest ground anywhere under (or just beside) the house, so the ground never pokes through the floor.
    // The low side is filled by a platform, and every exterior door gets steps down to the ground (below).
    const height = input.topY - input.baseY
    let lowest = input.groundY ?? input.baseY
    if (input.groundAt) {
      let top = -Infinity, bottom = Infinity
      fits.forEach((fit, i) => {
        const m = 40 // a little beyond the walls, in ticks
        const x0 = -THICK - m, x1 = fit.params.widthTicks + THICK + m, y0 = -THICK - m, y1 = fit.params.depthTicks + THICK + m
        const nx = Math.max(2, Math.ceil((x1 - x0) * T / 0.6)), ny = Math.max(2, Math.ceil((y1 - y0) * T / 0.6))
        for (let a = 0; a <= nx; a++) for (let b = 0; b <= ny; b++) {
          const [px, pz] = at(places[i], x0 + (x1 - x0) * a / nx, y0 + (y1 - y0) * b / ny)
          const g = input.groundAt!(px, pz)
          top = Math.max(top, g); bottom = Math.min(bottom, g)
        }
      })
      input = { ...input, baseY: top + 0.12, topY: top + 0.12 + height }
      lowest = bottom
    }
    const parts = fits.map((fit, i) => {
      const part = saved?.parts?.[i] ?? (i === 0 && saved?.bundle ? { bundle: saved.bundle, placement: saved.placement } : undefined)
      return renderHouse(part?.bundle ?? generateHouse(fit.params), places[i], input.baseY, input.look)
    })
    const glows = parts.flatMap((p) => (p.glow ? [p.glow] : []))

    // Foundation platform and entry steps: concrete, drawn and solid.
    const baseY = input.baseY
    const foundation = new Mesh3()
    const foundationBoxes: BoxMesh = { vertices: [], indices: [] }
    const concrete = [0.62, 0.6, 0.57]
    /** A concrete box in a frame at `o` whose axes are U (a) and L (b), in metres; drawn and added to the physics boxes. */
    const concreteBox = (o: [number, number], U: [number, number], L: [number, number], a0: number, a1: number, b0: number, b1: number, lo: number, hi: number) => {
      const w = (a: number, b: number, h: number): P3 => [o[0] + U[0] * a + L[0] * b, h, o[1] + U[1] * a + L[1] * b]
      const U3: P3 = [U[0], 0, U[1]], L3: P3 = [L[0], 0, L[1]]
      const faces: [P3[], P3][] = [
        [[w(a0, b0, lo), w(a0, b1, lo), w(a0, b1, hi), w(a0, b0, hi)], [-U3[0], 0, -U3[2]]],
        [[w(a1, b0, lo), w(a1, b1, lo), w(a1, b1, hi), w(a1, b0, hi)], U3],
        [[w(a0, b0, lo), w(a1, b0, lo), w(a1, b0, hi), w(a0, b0, hi)], [-L3[0], 0, -L3[2]]],
        [[w(a0, b1, lo), w(a1, b1, lo), w(a1, b1, hi), w(a0, b1, hi)], L3],
        [[w(a0, b0, hi), w(a1, b0, hi), w(a1, b1, hi), w(a0, b1, hi)], [0, 1, 0]],
      ]
      for (const [c, n] of faces) foundation.quad(c[0], c[1], c[2], c[3], n, concrete)
      // Concrete on the ground: keep grass from growing up through the stoop.
      markPavedOutline([w(a0, b0, 0), w(a1, b0, 0), w(a1, b1, 0), w(a0, b1, 0)].map(([x, , z]) => [x, z] as const))
      const base = foundationBoxes.vertices.length / 3
      for (let i = 0; i < 8; i++) foundationBoxes.vertices.push(...w(i & 1 ? a1 : a0, i & 2 ? b1 : b0, i & 4 ? hi : lo))
      for (const [a, b, c, d] of [[0, 1, 3, 2], [4, 6, 7, 5], [0, 2, 6, 4], [1, 5, 7, 3], [0, 4, 5, 1], [2, 3, 7, 6]]) {
        foundationBoxes.indices.push(base + a, base + b, base + c, base + a, base + c, base + d)
      }
    }
    let hasFoundation = false
    if (input.groundAt && baseY - lowest > 0.02) {
      hasFoundation = true
      fits.forEach((fit, i) => {
        const pl = places[i]
        // The top face is the floor slab's job, so stop just under it.
        const o = THICK * T + 0.06 // a ledge past the wall faces, so the two never share a surface
        concreteBox(pl.origin, pl.ax, pl.ay, -o, fit.params.widthTicks * T + o, -o, fit.params.depthTicks * T + o, lowest - 0.3, baseY - 0.02)
      })
    }
    if (input.groundAt) {
      const STEP = 0.17, TREAD = 0.3, LANDING = 0.95, HALF = 0.8
      const ground = input.groundAt
      parts.forEach((part, i) => {
        const pl = places[i], W = fits[i].params.widthTicks * T, D = fits[i].params.depthTicks * T
        const [cx, cz] = at(pl, fits[i].params.widthTicks / 2, fits[i].params.depthTicks / 2)
        for (const door of part.doors) {
          door.geometry.computeBoundingBox()
          const bb = door.geometry.boundingBox!
          const c: [number, number] = [(bb.min.x + bb.max.x) / 2, (bb.min.z + bb.max.z) / 2]
          const px = (c[0] - cx) * pl.ax[0] + (c[1] - cz) * pl.ax[1], py = (c[0] - cx) * pl.ay[0] + (c[1] - cz) * pl.ay[1]
          const gx = W / 2 - Math.abs(px), gy = D / 2 - Math.abs(py)
          if (Math.min(gx, gy) > 0.04) continue // an inside door, not in an exterior wall
          const alongX = gx < gy
          const s = alongX ? Math.sign(px) || 1 : Math.sign(py) || 1
          const U: [number, number] = alongX ? [pl.ax[0] * s, pl.ax[1] * s] : [pl.ay[0] * s, pl.ay[1] * s]
          const L: [number, number] = alongX ? [pl.ay[0] * s, pl.ay[1] * s] : [-pl.ax[0] * s, -pl.ax[1] * s]
          const start = (alongX ? W / 2 : D / 2) + THICK * T - Math.abs(alongX ? px : py) - 0.02 // the outer face of the wall
          // Ground across the door's width between two distances out; `pick` takes the highest or lowest.
          const sample = (a0: number, a1: number, pick: (x: number, y: number) => number, init: number) => {
            let v = init
            for (let ia = 0; ia <= 2; ia++) for (let ib = -1; ib <= 1; ib++) {
              const a = a0 + (a1 - a0) * ia / 2, b = HALF * ib
              v = pick(v, ground(c[0] + U[0] * a + L[0] * b, c[1] + U[1] * a + L[1] * b))
            }
            return v
          }
          const hi = (a0: number, a1: number) => sample(a0, a1, Math.max, -Infinity)
          const lo = (a0: number, a1: number) => sample(a0, a1, Math.min, Infinity)
          // Does the stair land inside another wing? Then there is nothing to climb down to.
          const probe = (a: number): [number, number] => [c[0] + U[0] * a, c[1] + U[1] * a]
          const blocked = fits.some((fit, j) => {
            if (j === i) return false
            const [qx, qz] = probe(start + 0.6)
            const o = places[j].origin, ax = places[j].ax, ay = places[j].ay
            const u = ((qx - o[0]) * ax[0] + (qz - o[1]) * ax[1]) / T, v = ((qx - o[0]) * ay[0] + (qz - o[1]) * ay[1]) / T
            return u > -THICK && u < fit.params.widthTicks + THICK && v > -THICK && v < fit.params.depthTicks + THICK
          })
          if (blocked) continue
          // Treads needed: the landing is one drop from the floor, each tread another, ending on the ground beyond.
          const beyond = (n: number) => hi(start + LANDING + n * TREAD, start + LANDING + (n + 1) * TREAD)
          let n = 0
          for (let it = 0; it < 6; it++) {
            const next = Math.min(40, Math.max(0, Math.ceil((baseY - beyond(n)) / STEP) - 1))
            if (next === n) break
            n = next
          }
          const g = beyond(n)
          if (baseY - g < 0.12) continue // the door already meets the ground
          hasFoundation = true
          const riser = (baseY - g) / (n + 1)
          concreteBox(c, U, L, start, start + LANDING, -HALF, HALF, lo(start, start + LANDING) - 0.3, baseY)
          for (let k = 1; k <= n; k++) {
            const a0 = start + LANDING + (k - 1) * TREAD, a1 = a0 + TREAD
            concreteBox(c, U, L, a0, a1, -HALF, HALF, lo(a0, a1) - 0.3, baseY - k * riser)
          }
        }
      })
    }
    const skirtGeometry: BufferGeometry | undefined = hasFoundation ? foundation.geometry() : undefined
    // Physics: every wall, frame and slab as boxes (door gaps and open windows stay open), plus the platform and steps.
    const collision: BoxMesh = { vertices: [], indices: [] }
    for (const part of [...parts, { collision: foundationBoxes }]) {
      const base = collision.vertices.length / 3
      collision.vertices.push(...part.collision.vertices)
      for (const i of part.collision.indices) collision.indices.push(base + i)
    }
    return {
      main: mergeGeometries([...parts.map((p) => p.main), ...(skirtGeometry ? [skirtGeometry] : [])], false) ?? parts[0].main,
      glow: glows.length ? (mergeGeometries(glows, false) ?? glows[0]) : undefined,
      collision, doors: parts.flatMap((p) => p.doors), lights: parts.flatMap((p) => p.lights), models: parts.flatMap((p) => p.models),
    }
  }

  const world = (e: (typeof edges)[number], lx: number, ly: number, lz: number): P3 => {
    const along = (lx - 12) * T
    const across = (ly - 12) * T // wall centreline sits 12 ticks inside the footprint line
    return [e.p[0] + e.d[0] * along + e.n[0] * across, input.baseY + lz * T, e.p[1] + e.d[1] * along + e.n[1] * across]
  }
  const dirOut = (e: (typeof edges)[number], face: number): P3 => {
    switch (face) {
      case 0: return [-e.d[0], 0, -e.d[1]]
      case 1: return [e.d[0], 0, e.d[1]]
      case 2: return [-e.n[0], 0, -e.n[1]]
      case 3: return [e.n[0], 0, e.n[1]]
      case 4: return [0, -1, 0]
      default: return [0, 1, 0]
    }
  }
  // Emit the listed faces of a local box.
  const emit = (e: (typeof edges)[number], min: P3, max: P3, finishes: Solid['finishes'], skip: boolean[] = []) => {
    const [x0, y0, z0] = min, [x1, y1, z1] = max
    const w = (x: number, y: number, z: number) => world(e, x, y, z)
    const faces: P3[][] = [
      [w(x0, y0, z0), w(x0, y0, z1), w(x0, y1, z1), w(x0, y1, z0)],
      [w(x1, y0, z0), w(x1, y1, z0), w(x1, y1, z1), w(x1, y0, z1)],
      [w(x0, y0, z0), w(x1, y0, z0), w(x1, y0, z1), w(x0, y0, z1)],
      [w(x0, y1, z0), w(x0, y1, z1), w(x1, y1, z1), w(x1, y1, z0)],
      [w(x0, y0, z0), w(x0, y1, z0), w(x1, y1, z0), w(x1, y0, z0)],
      [w(x0, y0, z1), w(x1, y0, z1), w(x1, y1, z1), w(x0, y1, z1)],
    ]
    faces.forEach((f, i) => { if (!skip[i]) out.quad(f[0], f[1], f[2], f[3], dirOut(e, i), finishColor(finishes[i], input.look)) })
  }

  edges.forEach((e, index) => {
    const L = Math.round(e.len / T) + 24
    const wallH = heightTicks
    const isFront = index === front
    const wall: Wall = {
      id: `e${index}`, profile: 'wall.exterior.6in.v1', pivot: [0, 0, 0], quarterTurn: 0, length: L, height: wallH,
      finish: { inside: 'plaster', outside: 'siding' }, openings: [],
    }
    const addOpening = (key: string, x: number, z: number) => {
      const p = profiles[key]
      const op: Opening = { id: `${wall.id}:o${wall.openings.length}`, key, x, z, width: p.width, height: p.height }
      wall.openings.push(op)
      return op
    }
    // Openings only where the wall is long enough to hold them with the kit's 4 inch margins.
    const spec = input.spec
    if (L >= 232 && wallH >= 360 && isFront && spec?.frontWindows != null) {
      // Real counts read from photos: doors and windows share the front wall in evenly spaced bays.
      const doors = Math.max(spec.frontDoors ?? 1, 0)
      const wanted = doors + Math.ceil(spec.frontWindows / floors)
      const n = Math.max(1, Math.min(wanted, Math.floor(L / 200)))
      const doorSlots = new Set(Array.from({ length: Math.min(doors, n) }, (_, j) => Math.round(((j + 0.5) * n) / Math.min(doors, n) - 0.5)))
      for (let k = 0; k < n; k++) {
        const isDoor = doorSlots.has(k)
        for (let f = 0; f < floors; f++) {
          if (isDoor && f === 0) {
            const dw = profiles[doorKey].width
            addOpening(doorKey, Math.max(MARGIN, Math.min(L - MARGIN - dw, Math.round(((k + 0.5) * L) / n - dw / 2))), 0)
            continue
          }
          const p = profiles[windowKey]
          const z = f * floorTicks + Math.max(MARGIN, Math.round(floorTicks * 0.3))
          const x = Math.round(((k + 0.5) * L) / n - p.width / 2)
          if (x < MARGIN || x + p.width > L - MARGIN || z + p.height > Math.min((f + 1) * floorTicks, wallH) - MARGIN) continue
          addOpening(windowKey, x, z)
        }
      }
    } else if (L >= 232 && wallH >= 360) {
      const wideGround = isFront && commercial && L >= 700
      const winKey = wideGround ? wideKey : windowKey
      const wp = profiles[winKey]
      let doorX = -1
      if (isFront) {
        const dp = profiles[doorKey]
        const centre = Math.round(L / 2 + (rnd() - 0.5) * Math.max(0, L / 3 - dp.width))
        doorX = Math.max(MARGIN, Math.min(L - MARGIN - dp.width, centre - dp.width / 2))
        addOpening(doorKey, doorX, 0)
      }
      const pitch = wideGround ? 700 : 520
      const count = Math.max(0, Math.floor((L - 96) / pitch))
      for (let f = 0; f < floors; f++) {
        for (let k = 0; k < count; k++) {
          const x = Math.round(((k + 0.5) * L) / count - wp.width / 2)
          const key = wideGround && f === 0 ? wideKey : windowKey
          const p = profiles[key]
          const xx = key === wideKey ? x : Math.round(((k + 0.5) * L) / count - p.width / 2)
          const z = f * floorTicks + (key === wideKey ? 64 : Math.max(MARGIN, Math.round(floorTicks * 0.3)))
          if (xx < MARGIN || xx + p.width > L - MARGIN) continue
          if (z + p.height > (f + 1) * floorTicks - MARGIN || z + p.height > wallH - MARGIN) continue
          if (doorX >= 0 && f === 0 && xx < doorX + profiles[doorKey].width + MARGIN * 2 && xx + p.width + MARGIN * 2 > doorX) continue
          addOpening(key, xx, z)
        }
      }
    }
    for (let guard = 0; guard < 64; guard++) {
      try { validateWall(wall, profiles); break } catch (error) {
        const bad = wall.openings.find((o) => String((error as Error).message).includes(o.id))
        wall.openings = bad ? wall.openings.filter((o) => o !== bad) : []
      }
    }

    // Wall cells with hidden faces dropped: the kit grid shares inner faces between neighbouring cells.
    const xs = [...new Set([0, wall.length, ...wall.openings.flatMap((o) => [o.x, o.x + o.width])])].sort((a, b) => a - b)
    const zs = [...new Set([0, wall.height, ...wall.openings.flatMap((o) => [o.z, o.z + o.height])])].sort((a, b) => a - b)
    const hole = (i: number, j: number) => wall.openings.some((o) => xs[i] >= o.x && xs[i + 1] <= o.x + o.width && zs[j] >= o.z && zs[j + 1] <= o.z + o.height)
    const solid = (i: number, j: number) => i >= 0 && j >= 0 && i < xs.length - 1 && j < zs.length - 1 && !hole(i, j)
    const half = THICK / 2
    const wallFinish: Solid['finishes'] = ['edge', 'edge', 'plaster', 'siding', 'edge', 'edge']
    for (let i = 0; i < xs.length - 1; i++) {
      for (let j = 0; j < zs.length - 1; j++) {
        if (hole(i, j)) continue
        const skip = [solid(i - 1, j), solid(i + 1, j), false, false, solid(i, j - 1), solid(i, j + 1)]
        emit(e, [xs[i], -half, zs[j]], [xs[i + 1], half, zs[j + 1]], wallFinish, skip)
      }
    }
    for (const s of insertSolids(wall, false, profiles)) if (!s.id.endsWith(':glass') && !s.id.includes(':glass-')) emit(e, s.min, s.max, s.finishes)
  })

  // Slabs: the footprint polygon at floor level and at the top of the walls.
  const contour = ring.map(([x, z]) => new Vector2(x, z))
  const tris = ShapeUtils.triangulateShape(contour, [])
  const slabAt = (y: number, thick: number, topFinish: Finish, underFinish: Finish) => {
    for (const [a, b, c] of tris) {
      const pa = ring[a], pb = ring[b], pc = ring[c]
      out.quad([pa[0], y, pa[1]], [pb[0], y, pb[1]], [pc[0], y, pc[1]], [pc[0], y, pc[1]], [0, 1, 0], finishColor(topFinish, input.look))
      const yb = y - thick * T
      out.quad([pa[0], yb, pa[1]], [pb[0], yb, pb[1]], [pc[0], yb, pc[1]], [pc[0], yb, pc[1]], [0, -1, 0], finishColor(underFinish, input.look))
    }
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length]
      const dx = q[0] - p[0], dz = q[1] - p[1], len = Math.hypot(dx, dz) || 1
      const n: P3 = sign > 0 ? [dz / len, 0, -dx / len] : [-dz / len, 0, dx / len]
      out.quad([p[0], y - thick * T, p[1]], [q[0], y - thick * T, q[1]], [q[0], y, q[1]], [p[0], y, p[1]], n, finishColor('edge', input.look))
    }
  }
  slabAt(input.baseY + 0.02, SLAB, 'boards', 'concrete')
  const models: HouseModel[] = []
  const wallTop = input.baseY + heightTicks * T
  const flatShape = ['flat', 'parapet'].includes(input.spec?.shape ?? '')
  const gable = !flatShape && rectangular && (area < 450 || !!input.spec?.shape)
  for (let f = 1; f < floors; f++) slabAt(input.baseY + f * floorTicks * T, SLAB, 'boards', 'ceiling')
  if (gable && rectangular && area >= 40) {
    const fe = front >= 0 ? edges[front] : undefined
    const cb = Math.cos(box.ang), sb = Math.sin(box.ang)
    const mid = fe ? { u: fe.mid[0] * cb + fe.mid[1] * sb, v: -fe.mid[0] * sb + fe.mid[1] * cb } : { u: 0, v: -1e9 }
    buildInterior({
      main: out, glow, box, front: fe ? sideFacing(box, mid) : 'v0', baseY: input.baseY, floorTicks, floors,
      wallTopM: heightTicks * T, chimneyTopM: heightTicks * T + short / 2 * 0.42 + 0.7, rnd, wallColor: rgb(input.look.wall),
      models,
    })
  }
  if (gable) {
    slabAt(wallTop, SLAB * 0.5, 'plaster', 'ceiling') // attic floor beneath the gable
    gableRoof(out, box, input.baseY + heightTicks * T, input.look, rnd)
  } else {
    slabAt(wallTop + SLAB * T, SLAB, 'roof', 'ceiling')
  }
  return { main: out.geometry(), glow: glow.pos.length ? glow.geometry() : undefined, models }
}

// Gable roof over the oriented box: ridge along the long axis, with eaves that overhang and drop below the wall
// line. The roof plane passes exactly through the top of each long wall, so roof and walls meet.
function gableRoof(out: Mesh3, box: ReturnType<typeof orientedBox>, wallTop: number, look: KitLook, rnd: () => number) {
  const c = Math.cos(box.ang), s = Math.sin(box.ang)
  const lu = box.u1 - box.u0, lv = box.v1 - box.v0
  const alongU = lu >= lv
  const cu = (box.u0 + box.u1) / 2, cv = (box.v0 + box.v1) / 2
  const halfA = (alongU ? lu : lv) / 2, halfB = (alongU ? lv : lu) / 2
  const pitch = 0.3 + rnd() * 0.1
  const over = 0.3, rake = 0.15
  const roofCol = finishColor('roof', look)
  const under = roofCol.map((v) => v * 0.6)
  const wallCol = finishColor('siding', look)
  // a: along the ridge, b: across it, y: height.
  const pt = (a: number, b: number, y: number): P3 => {
    const u = cu + (alongU ? a : b), v = cv + (alongU ? b : a)
    return [u * c - v * s, y, u * s + v * c]
  }
  const rise = halfB * pitch
  const ridge = wallTop + rise
  const eaveY = wallTop - over * pitch
  const dir = (b: number): P3 => { const h = pt(0, b, 0); const l = Math.hypot(h[0], h[2]) || 1; const n = Math.hypot(pitch * l, 1); return [h[0] / l * pitch / n, 1 / n, h[2] / l * pitch / n] }
  for (const sgn of [-1, 1]) {
    const a0 = -halfA - rake, a1 = halfA + rake, bOut = sgn * (halfB + over)
    const top = dir(sgn)
    out.quad(pt(a0, bOut, eaveY), pt(a1, bOut, eaveY), pt(a1, 0, ridge), pt(a0, 0, ridge), top, roofCol)
    out.quad(pt(a0, bOut, eaveY), pt(a1, bOut, eaveY), pt(a1, 0, ridge), pt(a0, 0, ridge), [-top[0], -top[1], -top[2]], under)
  }
  for (const sgn of [-1, 1]) {
    const a = sgn * halfA
    const n = pt(sgn, 0, 0)
    out.quad(pt(a, -halfB, wallTop), pt(a, halfB, wallTop), pt(a, 0, ridge), pt(a, 0, ridge), [n[0], 0, n[2]], wallCol)
  }
}
