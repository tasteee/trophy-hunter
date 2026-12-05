// A half-metre map of where the ground is paved: parking lots, driveways, sidewalks, aprons, gravel, concrete pads.
// Everything that lays a gray surface on the ground marks it here; grass and trees ask `isPaved` before they grow.
// Roads are not marked (grass and trees already keep clear of the road centre lines with their widths).
import { Color, type BufferGeometry } from 'three'
import { terrainHeight } from './terrain'

const cell = 0.5
const tileCells = 64 // a tile is 32 m on a side
const tiles = new Map<string, Uint8Array>()
let version = 0

/** Bumps whenever something new is paved, so caches built from `isPaved` know to start over. */
export function pavedVersion() {
  return version
}

function tileFor(tx: number, tz: number, create: boolean) {
  const key = `${tx},${tz}`
  let tile = tiles.get(key)
  if (!tile && create) tiles.set(key, (tile = new Uint8Array(tileCells * tileCells)))
  return tile
}

function markCell(ix: number, iz: number) {
  const tx = Math.floor(ix / tileCells), tz = Math.floor(iz / tileCells)
  tileFor(tx, tz, true)![(iz - tz * tileCells) * tileCells + (ix - tx * tileCells)] = 1
}

export function isPaved(x: number, z: number) {
  const ix = Math.floor(x / cell), iz = Math.floor(z / cell)
  const tx = Math.floor(ix / tileCells), tz = Math.floor(iz / tileCells)
  const tile = tileFor(tx, tz, false)
  return !!tile && tile[(iz - tz * tileCells) * tileCells + (ix - tx * tileCells)] === 1
}

/** Paved anywhere within `radius` of the point (the point, and eight around it). */
export function pavedNear(x: number, z: number, radius: number) {
  if (isPaved(x, z)) return true
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2
    if (isPaved(x + Math.cos(angle) * radius, z + Math.sin(angle) * radius)) return true
  }
  return false
}

/** Marks every cell whose centre lies in the triangle, plus every cell a corner falls in (so slivers still count). */
function markTriangle(ax: number, az: number, bx: number, bz: number, cx: number, cz: number) {
  const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax)
  if (Math.abs(area) < 1e-9) return
  const minX = Math.floor(Math.min(ax, bx, cx) / cell), maxX = Math.floor(Math.max(ax, bx, cx) / cell)
  const minZ = Math.floor(Math.min(az, bz, cz) / cell), maxZ = Math.floor(Math.max(az, bz, cz) / cell)
  const sign = Math.sign(area)
  for (let iz = minZ; iz <= maxZ; iz++) {
    const pz = (iz + 0.5) * cell
    for (let ix = minX; ix <= maxX; ix++) {
      const px = (ix + 0.5) * cell
      const w0 = ((bx - ax) * (pz - az) - (bz - az) * (px - ax)) * sign
      const w1 = ((cx - bx) * (pz - bz) - (cz - bz) * (px - bx)) * sign
      const w2 = ((ax - cx) * (pz - cz) - (az - cz) * (px - cx)) * sign
      if (w0 >= 0 && w1 >= 0 && w2 >= 0) markCell(ix, iz)
    }
  }
  for (const [x, z] of [[ax, az], [bx, bz], [cx, cz]]) markCell(Math.floor(x / cell), Math.floor(z / cell))
}

/** Gray, beige-gray, white or black: asphalt, concrete, gravel, paint. Lawns, dirt reds and roof colours are not. */
export function isPavementColor(color: string) {
  // Placeholder names such as 'glass' are not colours.
  if (!color.startsWith('#')) return false
  const hsl = { h: 0, s: 0, l: 0 }
  new Color(color).getHSL(hsl)
  return hsl.s < 0.2
}

/**
 * Marks the upward-facing triangles of a ground surface that lie near the ground (a roof or a raised deck does not
 * pave the ground under it).
 */
export function markPavedGeometry(geometry: BufferGeometry, nearGround = 0.6) {
  const position = geometry.getAttribute('position')
  if (!position) return
  const index = geometry.index
  const count = index ? index.count : position.count
  let marked = false
  for (let i = 0; i + 2 < count; i += 3) {
    const a = index ? index.getX(i) : i, b = index ? index.getX(i + 1) : i + 1, c = index ? index.getX(i + 2) : i + 2
    const ax = position.getX(a), ay = position.getY(a), az = position.getZ(a)
    const bx = position.getX(b), by = position.getY(b), bz = position.getZ(b)
    const cx = position.getX(c), cy = position.getY(c), cz = position.getZ(c)
    // Upward facing: the triangle's normal points mostly up, whichever way it was wound.
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    if (Math.abs(ny) < 0.7 * Math.hypot(nx, ny, nz)) continue
    const mx = (ax + bx + cx) / 3, mz = (az + bz + cz) / 3
    if ((ay + by + cy) / 3 - terrainHeight(mx, mz) > nearGround) continue
    markTriangle(ax, az, bx, bz, cx, cz)
    marked = true
  }
  if (marked) version++
}

/** Marks a rotated rectangle on the ground: centre, size along x and z before turning by `yaw`. */
export function markPavedBox(x: number, z: number, sizeX: number, sizeZ: number, yaw: number) {
  const cos = Math.cos(yaw), sin = Math.sin(yaw)
  const corner = (u: number, v: number): [number, number] => [x + u * cos + v * sin, z - u * sin + v * cos]
  const [a, b, c, d] = [corner(-sizeX / 2, -sizeZ / 2), corner(sizeX / 2, -sizeZ / 2), corner(sizeX / 2, sizeZ / 2), corner(-sizeX / 2, sizeZ / 2)]
  markTriangle(a[0], a[1], b[0], b[1], c[0], c[1])
  markTriangle(a[0], a[1], c[0], c[1], d[0], d[1])
  version++
}

/** Marks a convex outline on the ground, corners in order. */
export function markPavedOutline(corners: readonly (readonly [number, number])[]) {
  for (let i = 1; i + 1 < corners.length; i++) {
    markTriangle(corners[0][0], corners[0][1], corners[i][0], corners[i][1], corners[i + 1][0], corners[i + 1][1])
  }
  version++
}
