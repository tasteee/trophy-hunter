import { BoxGeometry, IcosahedronGeometry } from 'three'
import map from './downtown.json'
import { bridgeProfile } from './bridges'
import { mapTree } from './map-tree'
import { frontage } from './east-central-kit'
import type { Frontage } from './east-central-kit'
import { terrainHeight } from './terrain'
import { createVoxelAssemblies, textSign } from './voxel-storefront'
import type { VoxelAssembly } from './voxel-storefront'

const steel = '#615c4b'
const slab = '#b2a99a'
const masonry = '#a38a65'

function pavilion(scene: VoxelAssembly, x: number, z: number, yaw: number,
  width: number, depth: number, roof: string, tables: number) {
  const f = frontage(scene, x, z, yaw)
  const left = -width / 2
  const right = width / 2
  f.patch(left - 1.2, right + 1.2, -depth - 1.6, 1.6, '#a69a80')
  f.part(0, -0.27, -depth / 2, width + 0.72, 0.58, depth + 0.64, slab, true)
  f.frontGable(0, 0, width + 0.85, depth + 0.75, 2.72, 0.86, roof)
  for (const u of [left + 0.12, right - 0.12]) {
    for (const v of [-0.2, -depth / 2, -depth + 0.2]) {
      f.part(u, 1.37, v, 0.17, 2.74, 0.17, steel, true)
      f.part(u, 0.17, v, 0.34, 0.34, 0.34, '#a9a192')
    }
    f.part(u, 2.63, -depth / 2, 0.16, 0.25, depth + 0.1, steel)
  }
  for (const v of [-0.2, -depth / 2, -depth + 0.2]) {
    f.part(0, 2.66, v, width, 0.14, 0.1, steel)
    f.part(0, 3.05, v, 0.09, 0.76, 0.09, steel)
  }
  for (let v = 0.16; v > -depth - 0.28; v -= 0.52) {
    for (const side of [-1, 1]) {
      f.sideSlope(0, v, 0.025, 0, side * (width + 0.85) / 2, 3.63, 2.77, '#929184')
    }
  }
  for (let i = 0; i < tables; i++) {
    const v = -depth * (i + 0.5) / tables
    for (const u of width >= 12 ? [-width / 4, width / 4] : [0]) {
      f.part(u, 0.79, v, 2.12, 0.11, 0.78, '#827455', true)
      for (const offset of [-0.68, 0.68]) {
        f.part(u, 0.45, v + offset, 2.12, 0.09, 0.29, '#827455')
        f.part(u + offset, 0.36, v, 0.12, 0.72, 0.09, steel)
        f.part(u + offset, 0.36, v, 0.1, 0.1, 1.58, steel)
      }
    }
  }
}

function fieldBuilding(scene: VoxelAssembly) {
  const f = frontage(scene, -1345.7, 530.8, 1.32)
  f.patch(-12.5, 12.5, -7.5, 9, '#a69f90')
  f.wall(0, 0, 22.6, 6.25, 2.78, masonry)
  f.gable(0, 0, 23.2, 6.43, 2.77, 1.16, '#827260', masonry)
  f.wall(-7.3, 2.75, 7.8, 2.95, 2.52, masonry)
  f.slope(-7.3, 2.75, 8.1, -2.98, 0.18, 2.79, 2.53, '#827260')
  for (let y = 0.26; y < 2.76; y += 0.25) {
    f.part(3.8, y, 0.025, 14.9, 0.019, 0.025, '#978260')
    f.part(-7.3, y, 2.77, 7.78, 0.019, 0.025, '#978260')
  }
  for (const [u, v] of [[-7.8, 2.75], [-2.6, 0], [7.05, 0]]) {
    f.part(u, 1.04, v + 0.049, 0.95, 2.08, 0.1, '#5d5345')
  }
  f.part(2.45, 1.58, 0.096, 2.85, 1.09, 0.18, '#605d50')
  f.part(2.45, 1.01, 0.23, 3.12, 0.13, 0.64, slab)
  f.cylinder(5.75, 0.48, 0.95, 0.34, 0.3, 0.91, '#38596a', true, 8)
  f.part(5.75, 0.94, 0.95, 0.72, 0.08, 0.72, '#59605c')
}

function floodlights(f: Frontage, u: number, v: number) {
  const ground = f.grade(u, v)
  f.cylinder(u, ground + 5.45, v, 0.069, 0.14, 10.9, '#a6a7a0', true, 8)
  f.part(u, ground + 10.83, v, 2.05, 0.1, 0.12, '#919691')
  for (const dx of [-0.74, 0, 0.74]) {
    f.part(u + dx, ground + 10.77, v + 0.08, 0.45, 0.38, 0.24, '#6e7673')
    f.part(u + dx, ground + 10.75, v + 0.22, 0.36, 0.29, 0.07, '#e2e1d5')
  }
}

function ballfieldEdges(scene: VoxelAssembly) {
  const f = frontage(scene, -1431, 494, 0)
  f.fence(-40, -40, 20, -69, 1.55)
  f.fence(44, 20, -12, 50, 1.55)
  f.fence(51, -3, 35, -37, 1.55)
  for (const [u, v] of [[-46, -38], [14, -67], [49, -15], [51, 37], [-25, 53], [75, 27], [-81, 42]]) {
    floodlights(f, u, v)
  }
}

function crossingDetails(scene: VoxelAssembly) {
  const f = frontage(scene, -1577.1, 368.7, 0.79)
  f.part(0, 0.89, 0, 0.065, 1.78, 0.065, '#847966', true)
  const at = f.at(0, 1.62, 0)
  const board = new BoxGeometry(0.65, 0.65, 0.065).rotateZ(Math.PI / 4).rotateY(f.yaw).translate(...at)
  scene.surface(board, '#b6a063')
  textSign(scene, [at[0] + Math.sin(f.yaw) * 0.04, at[1], at[2] + Math.cos(f.yaw) * 0.04],
    [0.55, 0.26], f.yaw, 'DIP', '#403b2d')

  const rail = frontage(scene, -1646.88, 474.17, 2.193)
  const deck = bridgeProfile('20800385') ?? terrainHeight
  const concrete = '#afa899'
  for (const v of [-3.14, 3.14]) {
    for (let u = -5.4; u <= 5.4; u += 2.7) {
      const [x, z] = rail.point(u, v)
      scene.box([x, deck(x, z) + 0.34, z], [0.43, 0.59, 0.3], concrete, true, rail.yaw)
      if (u === 5.4) continue
      const [ex, ez] = rail.point(u + 2.7, v)
      const start = deck(x, z) + 0.59
      const end = deck(ex, ez) + 0.59
      const beam = new BoxGeometry(Math.hypot(2.7, end - start), 0.23, 0.29)
        .rotateZ(Math.atan2(end - start, 2.7)).rotateY(rail.yaw)
        .translate((x + ex) / 2, (start + end) / 2, (z + ez) / 2)
      scene.surface(beam, concrete, true)
    }
  }

  // Exposed limestone and gravel break up the bank around the two crossings.
  const banks = [[-1661, 481.5, 0.29], [-1642, 477.7, 0.53], [-1600.5, 378.4, 0.92], [-1579, 349.5, -0.44]]
  for (const [x, z, angle] of banks) {
    for (let i = 0; i < 15; i++) {
      const run = i * 0.64 - 4.5
      const side = Math.sin(i * 8.76) * 1.4
      const px = x + Math.cos(angle) * run - Math.sin(angle) * side
      const pz = z + Math.sin(angle) * run + Math.cos(angle) * side
      if (localRoads.some(({ a, b, width }) => bankClearance(px, pz, a, b) < width / 2 + 0.62)) continue
      const size = 0.12 + (i % 5) * 0.062
      const stone = new IcosahedronGeometry(size, 0)
        .scale(1.7, 0.65, 1.0).rotateY(i).translate(px, terrainHeight(px, pz) + size * 0.15, pz)
      scene.surface(stone, i % 2 ? '#bcb19a' : '#afa38b')
    }
  }
}

const parkModels: Array<{ center: [number, number]; name: string; model: (scene: VoxelAssembly) => void }> = [
  { center: [-985.1, 620.89], name: 'Far picnic pavilion',
    model: (scene) => pavilion(scene, -989.6, 622.9, 1.03, 12.3, 10.3, '#b2b0a1', 3) },
  { center: [-1164.6, 643.04], name: 'South loop picnic pavilion',
    model: (scene) => pavilion(scene, -1167.0, 647.5, -0.48, 18.9, 10.05, '#827b67', 4) },
  { center: [-1098.81, 655.42], name: 'South loop masonry shelter',
    model: (scene) => pavilion(scene, -1098.1, 661.2, 0.17, 9.3, 11.9, '#898475', 2) },
  { center: [-1067.8, 548.1], name: 'Loop picnic shelter',
    model: (scene) => pavilion(scene, -1071.3, 552.6, 0.855, 11.1, 5.1, '#a9a492', 2) },
  { center: [-1103.81, 586.14], name: 'Loop trail shelter',
    model: (scene) => pavilion(scene, -1107.0, 592.2, 1.09, 13.65, 3.4, '#a9a492', 2) },
  { center: [-1342.41, 521.85], name: 'Ballfield masonry restrooms and concessions', model: fieldBuilding },
  { center: [-1369.46, 493.82], name: 'East dugout',
    model: (scene) => pavilion(scene, -1367.6, 493.0, 1.07, 7.85, 3.3, '#a6a391', 2) },
  { center: [-1380.55, 529.85], name: 'West dugout',
    model: (scene) => pavilion(scene, -1379.6, 531.7, -0.49, 6.65, 3.25, '#a6a391', 2) },
  { center: [-1431, 494], name: 'Ballfield lights and fences', model: ballfieldEdges },
  { center: [-1620, 420], name: 'Indian Creek crossings', model: crossingDetails },
]

export const modeledParkBuildings = new Set([
  '763030022', '763030023', '763030024', '1386000624', '1386000625', '763030026', '763030027', '763030028',
])

function bankClearance(x: number, z: number, a: number[], b: number[]) {
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)))
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz)
}

const localRoads = map.roads.filter(({ a, b }) => {
  return Math.min(a[0], b[0]) < -950 && Math.max(a[0], b[0]) > -1700 &&
    Math.min(a[1], b[1]) < 735 && Math.max(a[1], b[1]) > 340
})

function plantGrove(scene: VoxelAssembly, x: number, z: number, count: number, spread: number) {
  for (let i = 0; i < count; i++) {
    const angle = i * 2.39996
    const radius = spread * Math.sqrt((i + 0.6) / count)
    const px = x + Math.cos(angle) * radius
    const pz = z + Math.sin(angle) * radius * 0.65
    if (localRoads.some(({ a, b, width }) => bankClearance(px, pz, a, b) < width / 2 + 3)) continue
    if (map.creeks.some(({ a, b }) => bankClearance(px, pz, a, b) < 5.1)) continue
    if (parkModels.some(({ center }) => Math.hypot(px - center[0], pz - center[1]) < 14)) continue
    mapTree(scene, px, pz, 0.95 + (i % 5) * 0.16, i % 4 !== 0, angle)
  }
}

export function isParkCreek(x: number, z: number) {
  return x > -1740 && x < -1000 && z > 335 && z < 520
}

export function buildParkDetails() {
  const groves = [
    [-1646, 486, 16, 42], [-1603, 411, 20, 38], [-1553, 371, 19, 39],
    [-1494, 385, 18, 46], [-1409, 394, 22, 49], [-1320, 420, 24, 46],
    [-1234, 438, 20, 43], [-1175, 474, 19, 38], [-1111, 453, 21, 37],
    [-1160, 670, 21, 49], [-1064, 638, 21, 45], [-1020, 584, 22, 42],
    [-1052, 493, 21, 34], [-1097, 543, 20, 38], [-1004, 640, 16, 31],
    [-1137, 614, 16, 38], [-1026, 681, 19, 36], [-1648, 450, 20, 37],
  ]
  return [
    ...parkModels,
    ...groves.map(([x, z, count, spread]) => ({
      center: [x, z] as [number, number], name: 'City Park trees',
      model: (scene: VoxelAssembly) => plantGrove(scene, x, z, count, spread),
    })),
  ].map(({ center, name, model }) => {
    const scene = createVoxelAssemblies()
    model(scene)
    const assembly = scene.finish()
    assembly.root.name = name
    return { center, ...assembly }
  })
}
