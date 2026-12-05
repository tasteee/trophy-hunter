// GENERATED COPY of christmas-0/src/house-fit.ts. Edit the original and run tools/sync-kit.ts.
// Fits a house to a map footprint: finds the front edge, the rotated rectangle, and the placement that maps the
// building kit's building-local frame (front wall = south, x along the front, y inward) into the world.
import type { HouseParams } from './procedural-house.ts'

const T = 0.00635

export type Ring = [number, number][]
export type Placement = {
  /** World (x, z) of the building-local origin (the interior floor corner nearest the front-left). */
  origin: [number, number]
  /** World (x, z) unit direction of building-local +X (along the front wall). */
  ax: [number, number]
  /** World (x, z) unit direction of building-local +Y (into the building). */
  ay: [number, number]
}
export type RoadSegment = { a: number[]; b: number[]; width: number }
export type Side = 'v0' | 'v1' | 'u0' | 'u1'
export type Box = { area: number; ang: number; u0: number; u1: number; v0: number; v1: number }

export function cleanRing(ring: Ring) {
  const pts = ring.length > 1 && ring[0][0] === ring.at(-1)![0] && ring[0][1] === ring.at(-1)![1] ? ring.slice(0, -1) : [...ring]
  const out: Ring = []
  for (const p of pts) {
    const last = out.at(-1)
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= 0.45) out.push(p)
  }
  while (out.length > 3 && Math.hypot(out[0][0] - out.at(-1)![0], out[0][1] - out.at(-1)![1]) < 0.45) out.pop()
  return out
}

export function signedArea(ring: Ring) {
  let a = 0
  for (let i = 0; i < ring.length; i++) { const [x1, z1] = ring[i], [x2, z2] = ring[(i + 1) % ring.length]; a += x1 * z2 - x2 * z1 }
  return a / 2
}

export function distToSegment(px: number, pz: number, a: number[], b: number[]) {
  const dx = b[0] - a[0], dz = b[1] - a[1]
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz || 1)))
  return Math.hypot(px - (a[0] + t * dx), pz - (a[1] + t * dz))
}

export // Smallest-area rectangle around the ring: returns its angle, centre, and size along (u, v).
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


export function sideFacing(box: Box, mid: { u: number; v: number }): Side {
  const d: [Side, number][] = [['v0', Math.abs(mid.v - box.v0)], ['v1', Math.abs(mid.v - box.v1)],
    ['u0', Math.abs(mid.u - box.u0)], ['u1', Math.abs(mid.u - box.u1)]]
  return d.sort((a, b) => a[1] - b[1])[0][0]
}

export interface FitInput {
  ring: Ring
  roads: RoadSegment[]
  /** Height from the ground to the eave, metres. */
  heightM: number
  seed: number
  spec?: { shape?: string; frontWindows?: number; frontDoors?: number; floors?: number }
}

export interface Fit {
  params: HouseParams
  placement: Placement
  /** Footprint area in square metres. */
  area: number
}

function inside(ring: Ring, x: number, z: number) {
  let hit = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j]
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) hit = !hit
  }
  return hit
}

/**
 * Splits an odd-shaped footprint into a few non-overlapping rectangles (largest first), each of which the kit can
 * build as an ordinary editor house. Works on a half-metre grid in the footprint's own rotated frame.
 */
export function splitFootprint(raw: Ring, maxParts = 4): Ring[] {
  const ring = cleanRing(raw)
  if (ring.length < 3) return []
  const box = orientedBox(ring)
  const c = Math.cos(box.ang), s = Math.sin(box.ang)
  const CELL = 0.5
  const cols = Math.ceil((box.u1 - box.u0) / CELL), rows = Math.ceil((box.v1 - box.v0) / CELL)
  if (cols > 400 || rows > 400) return []
  const at = (u: number, v: number): [number, number] => [u * c - v * s, u * s + v * c]
  const free: boolean[][] = Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, k) =>
    inside(ring, ...at(box.u0 + (k + 0.5) * CELL, box.v0 + (r + 0.5) * CELL))))
  const total = free.flat().filter(Boolean).length
  const parts: Ring[] = []
  while (parts.length < maxParts) {
    // Largest all-free rectangle (histogram method).
    const h = new Array(cols).fill(0)
    let best = { area: 0, r0: 0, r1: 0, k0: 0, k1: 0 }
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < cols; k++) h[k] = free[r][k] ? h[k] + 1 : 0
      for (let k = 0; k < cols; k++) {
        let minH = Infinity
        for (let e = k; e < cols && h[e] > 0; e++) {
          minH = Math.min(minH, h[e])
          const area = minH * (e - k + 1)
          if (area > best.area) best = { area, r0: r - minH + 1, r1: r, k0: k, k1: e }
        }
      }
    }
    const w = (best.k1 - best.k0 + 1) * CELL, d = (best.r1 - best.r0 + 1) * CELL
    if (best.area * CELL * CELL < 12 || Math.min(w, d) < 2.4 || best.area < total * 0.08) break
    for (let r = best.r0; r <= best.r1; r++) for (let k = best.k0; k <= best.k1; k++) free[r][k] = false
    const u0 = box.u0 + best.k0 * CELL, u1 = box.u0 + (best.k1 + 1) * CELL
    const v0 = box.v0 + best.r0 * CELL, v1 = box.v0 + (best.r1 + 1) * CELL
    parts.push([at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)])
  }
  return parts
}

/**
 * Fits a footprint as one or more kit houses: one for a rectangle, several wings for an L, T or U shape.
 * The largest wing carries the front door and the photo-measured window counts; the others are plain wings.
 * Returns an empty list when nothing in the footprint is big enough.
 */
export function fitHouses(input: FitInput): Fit[] {
  const single = fitHouse(input)
  if (single) return [single]
  const ring = cleanRing(input.ring)
  if (ring.length < 3 || Math.abs(signedArea(ring)) < 12) return []
  const out: Fit[] = []
  splitFootprint(ring).forEach((part, i) => {
    const spec = i === 0 ? input.spec : { shape: input.spec?.shape, floors: input.spec?.floors }
    const fit = fitHouse({ ...input, ring: part, seed: input.seed + i * 7919, spec })
    if (fit) { if (i > 0) fit.params.noDoor = true; out.push(fit) }
  })
  return out
}

/** Returns undefined when the footprint is not close to a rectangle or is too small for a kit house. */
export function fitHouse({ ring: raw, roads, heightM, seed, spec }: FitInput): Fit | undefined {
  const ring = cleanRing(raw)
  if (ring.length < 3) return undefined
  const area = Math.abs(signedArea(ring))
  const box = orientedBox(ring)
  const rectangular = area / box.area > 0.88
  if (!rectangular || area < 12) return undefined

  // Front edge: the edge nearest a road (longer edges win ties).
  let front = -1, best = Infinity
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]
    const len = Math.hypot(q[0] - p[0], q[1] - p[1])
    if (len < 2.4) return
    const mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
    let road = Infinity
    for (const r of roads) road = Math.min(road, distToSegment(mid[0], mid[1], r.a, r.b) - r.width / 2)
    const score = road - len * 0.15
    if (score < best) { best = score; front = i }
  })
  const c = Math.cos(box.ang), s = Math.sin(box.ang)
  let side: Side = 'v0'
  if (front >= 0) {
    const p = ring[front], q = ring[(front + 1) % ring.length]
    const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2
    side = sideFacing(box, { u: mx * c + mz * s, v: -mx * s + mz * c })
  }
  const alongU = side === 'v0' || side === 'v1'
  const widthTicks = Math.floor(((alongU ? box.u1 - box.u0 : box.v1 - box.v0) / T - 48) / 4) * 4
  const depthTicks = Math.floor(((alongU ? box.v1 - box.v0 : box.u1 - box.u0) / T - 48) / 4) * 4
  if (widthTicks < 240 || depthTicks < 240) return undefined

  const inset = 24 * T
  const uDir: [number, number] = [c, s], vDir: [number, number] = [-s, c]
  const at = (u: number, v: number): [number, number] => [u * c - v * s, u * s + v * c]
  const neg = (p: [number, number]): [number, number] => [-p[0], -p[1]]
  const placement: Placement = side === 'v0' ? { origin: at(box.u0 + inset, box.v0 + inset), ax: uDir, ay: vDir }
    : side === 'v1' ? { origin: at(box.u0 + inset, box.v1 - inset), ax: uDir, ay: neg(vDir) }
      : side === 'u0' ? { origin: at(box.u0 + inset, box.v0 + inset), ax: vDir, ay: uDir }
        : { origin: at(box.u1 - inset, box.v0 + inset), ax: vDir, ay: neg(uDir) }
  const short = Math.min(box.u1 - box.u0, box.v1 - box.v0)
  const flat = ['flat', 'parapet'].includes(spec?.shape ?? '')
  // Anything house-sized gets a pitched roof; only big footprints (schools, stores, barns) keep a flat deck.
  const gable = !flat && (area < 450 || !!spec?.shape)
  return {
    area, placement,
    params: {
      widthTicks, depthTicks, totalHeightTicks: heightM / T, floors: spec?.floors, frontWindows: spec?.frontWindows,
      frontDoors: spec?.frontDoors, roofShape: spec?.shape, seed, interior: gable && area >= 40, gable,
    },
  }
}
