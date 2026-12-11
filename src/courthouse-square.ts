import { BoxGeometry, CylinderGeometry } from 'three'
import type { Vector3Tuple } from 'three'
import { roadRibbon, terrainPatch } from './road-ribbon'
import { raisedWalk } from './raised-walk'
import { buildSquareFrontages, frontageFootprint } from './square-frontages'
import { addDoublePair } from './shop-doors'
import { buildSquareLandmarks } from './square-landmarks'
import { forEachTerrainTriangle, terrainHeight } from './terrain'
import { createVoxelAssemblies, pavement, storefrontKit as kit, textSign } from './voxel-storefront'
import type { VoxelAssembly } from './voxel-storefront'

const limestone = '#a79d85'
const trim = '#c0b59b'
const baseStone = '#756b5a'
const glassDark = '#38424a'
const iron = '#363832'
const cream = '#ded2b7'
const terraCotta = '#884d3e'
const burgundy = '#823337'
const concrete = '#a9a18e'
const westFrontCenter = [-76.82, -29.41]
const storefrontX = -53.64
const storefrontBack = -66

type Point = [x: number, z: number]

// The road-facing edge follows the inside curb of Grand, Austin, Central and Houston.
const streetEdge: Point[] = [[-40.05, -74.05], [65, -75.15], [65.5, 24.4], [-40.8, 24.75]]
const lotEdge: Point[] = [[-38.25, -72.25], [63.2, -73.35], [63.7, 22.6], [-39, 22.95]]
const island: Point[] = [
  [-2.6, -64.2], [27.7, -64.1], [49.8, -42.0], [49.7, -9.6],
  [29, 11.2], [-3.9, 11.1], [-23.4, -8.4], [-23.3, -43.4],
]

const mix = ([x, z]: Point, [endX, endZ]: Point, t: number): Point => [x + (endX - x) * t, z + (endZ - z) * t]
function squareBoundary([nw, ne, se, sw]: Point[]) {
  return [nw, ne, mix(ne, se, 0.33), mix(ne, se, 0.66), se, sw, mix(sw, nw, 0.33), mix(sw, nw, 0.69)]
}

const outer = squareBoundary(streetEdge)
export const courthouseParkingSections = island.map((point, index) => {
  const next = (index + 1) % island.length
  return [outer[index], outer[next], island[next], point]
})

const squareServiceWays = new Set(['1182672674', '1228342503', '1228342504', '1228342505'])
export const isCourthouseServiceRoad = (roadId: string) => squareServiceWays.has(roadId)

export function courthouseParking() {
  return courthouseParkingSections.flatMap((section) => {
    const mesh = terrainPatch(section, 0.06)
    return mesh ? [mesh] : []
  })
}

function squareSidewalk(scene: VoxelAssembly) {
  const driveways: (Point | undefined)[] = [[12.93, -77.37], [68.63, -23.07], undefined, [-43.13, -22.66]]
  for (const [i, start] of streetEdge.entries()) {
    const next = (i + 1) % streetEdge.length
    const end = streetEdge[next]
    const [dx, dz] = [end[0] - start[0], end[1] - start[1]]
    const length = Math.hypot(dx, dz)
    const driveway = driveways[i]
    const center = driveway && ((driveway[0] - start[0]) * dx + (driveway[1] - start[1]) * dz) / length ** 2
    const halfWidth = 3.25 / length
    const spans = center === undefined ? [[0, 1]] : [[0, center - halfWidth], [center + halfWidth, 1]]
    for (const [from, to] of spans) {
      raisedWalk(scene,
        mix(start, end, from), mix(start, end, to),
        mix(lotEdge[i], lotEdge[next], from), mix(lotEdge[i], lotEdge[next], to), concrete)
    }
  }
}

// Keep the mapped rear walls of the North Houston block behind the modeled frontage.
export function squareFootprint(rings: number[][][], center: number[], landmark: string) {
  if (landmark === 'County Courthouse' || landmark === 'Old Cora Courthouse') return []
  if (center.some((value, index) => Math.abs(value - westFrontCenter[index]) > 0.1)) return frontageFootprint(rings, center)

  return rings.map((ring) => {
    const rear: number[][] = []
    for (let i = 1; i < ring.length; i++) {
      const [x, z] = ring[i - 1]
      const [nextX, nextZ] = ring[i]
      if (x <= storefrontBack) rear.push([x, z])
      if ((x <= storefrontBack) !== (nextX <= storefrontBack)) {
        rear.push([storefrontBack, z + (nextZ - z) * (storefrontBack - x) / (nextX - x)])
      }
    }
    return [...rear, rear[0]]
  })
}

function courthouse(scene: VoxelAssembly, cx: number, cz: number) {
  const y = terrainHeight(cx, cz)
  const { box, surface } = scene
  function foundationBottom(x1: number, z1: number, x2: number, z2: number) {
    let lowest = Infinity
    forEachTerrainTriangle(x1, z1, x2, z2, (triangle) => {
      for (const [, height] of triangle) lowest = Math.min(lowest, height)
    })
    return lowest - 0.05
  }

  const foundationTop = y + 0.825
  const foundationBase = foundationBottom(cx - 17.9, cz - 12.15, cx + 17.9, cz + 12.15)
  box([cx, (foundationTop + foundationBase) / 2, cz], [35.8, foundationTop - foundationBase, 24.3], baseStone, true)
  box([cx, y + 3.65, cz], [35.2, 6.9, 24], limestone, true)
  box([cx, y + 8.75, cz], [23.2, 4.1, 23.95], limestone, true)
  box([cx, y + 3.8, cz], [35.55, 7.1, 16], limestone, true)
  box([cx, y + 8.75, cz], [26.8, 4.1, 15.8], limestone, true)
  box([cx, y + 10.83, cz], [26.85, 0.22, 15.85], trim)
  pavement(scene, cx - 1.72, cx + 1.72, cz + 16.5, 11.25, concrete)
  pavement(scene, cx - 1.72, cx + 1.72, -64.25, cz - 16.5, concrete)
  pavement(scene, cx + 22.1, 49.85, cz - 1.72, cz + 1.72, concrete)
  pavement(scene, -23.45, cx - 23.7, cz - 1.72, cz + 1.72, concrete)

  function facade(faceX: number, faceZ: number, yaw: number, half: number, highHalf: number, stairEnd = 4.55) {
    const sin = Math.sin(yaw)
    const cos = Math.cos(yaw)
    const point = (u: number, depth: number): Point => [faceX + u * cos + depth * sin, faceZ - u * sin + depth * cos]
    const place = (u: number, height: number, depth: number, width: number, tall: number, thickness: number, color: string, solid = false) => {
      const [x, z] = point(u, depth)
      box([x, y + height, z], [width, tall, thickness], color, solid, yaw)
    }

    // The Art Deco piers frame the centered entry and narrow vertical window banks.
    const pierHeight = highHalf ? 10.85 : 7.28
    const windowHeight = highHalf ? 4.2 : 2.7
    const windowCenter = highHalf ? 6.67 : 5.13
    place(0, (pierHeight + 0.25) / 2, 0.29, 4.25, pierHeight, 0.64, trim)
    place(0, windowCenter, 0.65, 2.15, windowHeight, 0.13, glassDark)
    place(0, windowCenter, 0.74, 0.075, windowHeight, 0.08, trim)
    place(0, 1.89, 0.66, 2.7, 2.3, 0.16, '#656c68')
    for (const side of [-1, 1]) {
      place(side * 0.65, 2.27, 0.76, 0.92, 1.18, 0.04, glassDark)
      place(side * 2.15, (pierHeight + 0.5) / 2, 0.42, 0.26, pierHeight - 0.5, 0.3, baseStone)
      for (const bay of [4.2, 7.7, 11.3, 14.4].filter((offset) => offset + 1 < half)) {
        const upper = bay + 0.85 < highHalf
        for (const height of upper ? [2.7, 7.35] : [2.7]) {
          place(side * bay, height, 0.16, 1.42, 2.55, 0.26, trim)
          place(side * bay, height, 0.3, 1.13, 2.31, 0.04, glassDark)
          place(side * bay, height, 0.33, 0.06, 2.31, 0.04, '#9c9b8c')
        }
        if (upper) place(side * bay, 4.9, 0.13, 1.42, 1.85, 0.24, trim)
      }
    }
    const stoneTones = [limestone, '#9e947e', '#b1a68d', '#a29881']
    for (let course = 0; course < 21; course++) {
      const height = 0.95 + course * 0.46
      const wallHalf = height < 6.9 ? half : highHalf
      for (let u = -wallHalf + 0.55 + (course % 2) * 0.7; u < wallHalf - 0.45; u += 1.58) {
        if (Math.abs(u) < 2.4 || [4.2, 7.7, 11.3, 14.4].some((bay) => Math.abs(Math.abs(u) - bay) < 0.84)) continue
        const stone = Math.round(u + half) + course
        place(u, height, 0.014, 0.83 + stone % 3 * 0.13, 0.16 + stone % 2 * 0.07, 0.055, stoneTones[stone % stoneTones.length])
      }
    }
    const halfWidth = 1.925
    const landingEnd = 1.05
    const landingHeight = 0.75
    const corners = [-halfWidth, halfWidth].flatMap((u) => [0.1, stairEnd].map((depth) => point(u, depth)))
    const xs = corners.map(([x]) => x)
    const zs = corners.map(([, z]) => z)
    const bottom = foundationBottom(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)) - y
    const approach = Math.min(...[-halfWidth, 0, halfWidth].map((u) => terrainHeight(...point(u, stairEnd)))) + 0.045 - y
    const rise = landingHeight - approach
    const risers = Math.ceil(rise / 0.18)
    const run = (stairEnd - landingEnd) / (risers - 1)
    const treadHeight = (index: number) => landingHeight - index * rise / risers
    const tread = (top: number, from: number, to: number, collides = false) =>
      place(0, (top + bottom) / 2, (from + to) / 2, halfWidth * 2, top - bottom, to - from, trim, collides)

    tread(landingHeight, 0.1, landingEnd, true)
    for (let i = 1; i < risers; i++) tread(treadHeight(i), landingEnd + (i - 1) * run, landingEnd + i * run)

    // Keep the visible treads and give the character controller a continuous slope to walk on.
    const rampEnd = approach - 0.065
    const rampLength = stairEnd - landingEnd
    const rampRise = landingHeight - rampEnd
    const pitch = Math.atan2(rampRise, rampLength)
    const thickness = (landingHeight - bottom) / Math.cos(pitch)
    const [rampX, rampZ] = point(0, (landingEnd + stairEnd) / 2 - Math.sin(pitch) * thickness / 2)
    scene.solid([rampX, y + (landingHeight + rampEnd) / 2 - Math.cos(pitch) * thickness / 2, rampZ],
      [halfWidth * 2, thickness, Math.hypot(rampLength, rampRise)], yaw, pitch)

    const railStart = landingEnd + run / 2
    const railEnd = stairEnd - run / 2
    const railDrop = treadHeight(1) - treadHeight(risers - 1)
    for (const side of [-1, 1]) {
      const u = side * 1.83
      for (const index of [1, Math.floor(risers / 2), risers - 1]) {
        place(u, treadHeight(index) + 0.44, landingEnd + (index - 0.5) * run, 0.08, 0.88, 0.08, iron)
      }
      const [x, z] = point(u, (railStart + railEnd) / 2)
      const rail = new BoxGeometry(0.08, 0.07, Math.hypot(railEnd - railStart, railDrop))
      rail.rotateX(Math.atan2(railDrop, railEnd - railStart)).rotateY(yaw)
      rail.translate(x, y + treadHeight(1) - railDrop / 2 + 0.88, z)
      surface(rail, iron)
    }
  }

  facade(cx, cz + 12, 0, 17.6, 11.6)
  facade(cx, cz - 12, Math.PI, 17.6, 11.6)
  facade(cx + 17.6, cz, Math.PI / 2, 11.9, 0)
  facade(cx - 17.6, cz, -Math.PI / 2, 11.9, 0, 6.15)
}

function oldCora(scene: VoxelAssembly, cx: number, cz: number) {
  const y = terrainHeight(cx, cz) + 0.1
  const yaw = -0.275
  const { box, surface } = scene
  const wood = ['#71614f', '#86725a', '#796955']
  const chinking = '#cdc2a7'
  const shingle = ['#625b51', '#71685a']
  const point = (x: number, height: number, z: number): Vector3Tuple =>
    [cx + x * Math.cos(yaw) + z * Math.sin(yaw), y + height, cz - x * Math.sin(yaw) + z * Math.cos(yaw)]
  const part = (x: number, height: number, z: number, width: number, tall: number, depth: number, color: string, solid = false) =>
    box(point(x, height, z), [width, tall, depth], color, solid, yaw)

  part(0, -0.03, 0, 9.4, 0.38, 5.7, baseStone)
  part(0, 1.23, 0, 9.24, 2.55, 5.15, '#55483a', true)
  for (let row = 0; row < 9; row++) {
    const height = 0.19 + row * 0.26
    const timber = wood[row % wood.length]
    for (const side of [-1, 1]) {
      part(0, height, side * 2.6, 9.45, 0.15, 0.26, timber)
      part(0, height + 0.11, side * 2.59, 9.22, 0.09, 0.16, chinking)
      part(side * 4.62, height, 0, 0.22, 0.15, 5.45, timber)
      part(side * 4.59, height + 0.11, 0, 0.14, 0.09, 5.22, chinking)
    }
  }
  for (const side of [-1, 1]) {
    for (let plank = -5; plank <= 5; plank++) {
      const rise = 1.36 * (1 - Math.abs(plank) / 6)
      part(side * 4.62, 2.47 + rise / 2, plank * 0.46, 0.18, rise, 0.46, wood[(plank + 6) % wood.length])
    }
    for (let course = 0; course < 9; course++) {
      const across = (course + 0.5) * 0.36
      const panel = new BoxGeometry(9.95, 0.1, 0.44)
      panel.rotateX(side * Math.atan(0.49)).translate(0, 3.9 - across * 0.49, side * across)
      panel.rotateY(yaw).translate(cx, y, cz)
      surface(panel, shingle[course % shingle.length])
    }
  }
  for (let course = 0; course < 5; course++) {
    const across = 3.13 + course * 0.37
    const roof = new BoxGeometry(9.8, 0.11, 0.44)
    roof.rotateX(Math.atan(0.28)).translate(0, 2.4 - (across - 3.1) * 0.28, across)
    roof.rotateY(yaw).translate(cx, y, cz)
    surface(roof, shingle[course % shingle.length])
  }
  for (const x of [-4.4, -1.45, 1.45, 4.4]) part(x, 1.03, 4.65, 0.17, 2.13, 0.17, wood[0], true)
  part(0, -0.015, 3.76, 9.7, 0.22, 2.3, '#635844', true)
  for (let i = 0; i < 32; i++) {
    part(-4.69 + i * 0.302, 0.105, 3.76, 0.293, 0.024, 2.3, wood[i % wood.length])
  }
  for (const x of [-2.7, 1.82]) {
    part(x, 1.08, 2.77, 1.03, 1.97, 0.12, '#514636')
    for (let slat = -2; slat <= 2; slat++) {
      part(x + slat * 0.17, 1.08, 2.844, 0.158, 1.84, 0.05, wood[(slat + 3) % wood.length])
    }
    part(x + 0.33, 1.04, 2.885, 0.07, 0.12, 0.05, iron)
  }
  for (const [x, title] of [[-0.93, 'CORA'], [0.03, 'COUNTY COURTHOUSES']] as const) {
    part(x, 1.48, 2.77, 0.81, 0.96, 0.12, '#454139')
    part(x, 1.48, 2.84, 0.73, 0.88, 0.04, cream)
    textSign(scene, point(x, 1.64, 2.87), [0.67, 0.17], yaw, title, '#554b3d')
  }
  part(-4.95, 0.98, 0, 0.92, 2.3, 1.55, trim, true)
  part(-4.95, 3.0, 0, 0.9, 2.8, 1.07, chinking)
  part(-4.95, 4.44, 0, 1.02, 0.2, 1.21, trim)
  for (let row = 0; row < 13; row++) {
    const width = row < 6 ? 1.5 : 1.04
    part(-5.42, 0.3 + row * 0.3, row % 2 ? 0.18 : -0.16, 0.06, 0.13, width * 0.62, limestone)
  }
  for (const z of [-3.65, 5.1]) {
    // Use slender pickets for the visible fence and a separate collision hull.
    scene.solid(point(0, 0.72, z), [11.8, 1.35, 0.065], yaw)
    part(0, 0.56, z, 11.8, 0.06, 0.05, iron)
    for (let i = 0; i <= 44; i++) part(i * 0.266 - 5.85, 0.66, z, 0.033, 1.32, 0.033, iron)
  }
  for (const x of [-5.9, 5.9]) {
    part(x, 0.56, 0.72, 0.05, 0.06, 8.75, iron)
    scene.solid(point(x, 0.72, 0.72), [0.065, 1.35, 8.75], yaw)
    for (let i = 0; i <= 32; i++) part(x, 0.66, -3.59 + i * 0.27, 0.033, 1.32, 0.033, iron)
  }
  for (const x of [-5.5, -1.9, 1.9, 5.5]) {
    part(x, 0.16, 5.1, 0.38, 0.36, 0.4, trim)
    part(x, 0.86, 5.1, 0.29, 1.27, 0.29, limestone)
    part(x, 1.51, 5.1, 0.36, 0.13, 0.37, trim)
  }
  textSign(scene, point(1.95, 1.17, 5.15), [1.22, 0.36], yaw, 'OLD CORA', '#f2dfac', '#484032')
}

function sodaInterior(scene: VoxelAssembly, centerZ: number, y: number, width: number) {
  const { box, model } = scene
  const tile = 0.52
  for (let row = 0; row < 13; row++) {
    for (let col = 0; col < 13; col++) {
      box([storefrontX - 0.38 - row * tile, y + 0.035, centerZ + (col - 6) * tile],
        [tile, 0.07, tile], (row + col) % 2 ? '#e1d9c7' : '#4a4944')
    }
  }
  const barZ = centerZ - width / 2 + 1.52
  model(kit.counter, [storefrontX - 3.9, y, barZ], [5.6, 1.08, 0.83], Math.PI / 2)
  model(kit.sodaDispenser, [storefrontX - 4.85, y + 1.08, barZ], [0.87, 0.58, 0.47], 0)
  model(kit.register, [storefrontX - 2.15, y + 1.08, barZ], [0.32, 0.25, 0.22], 0)
  for (let i = 0; i < 5; i++) {
    const x = storefrontX - 1.65 - i * 1.08
    box([x, y + 0.39, barZ + 0.75], [0.11, 0.72, 0.11], '#a9abab')
    box([x, y + 0.78, barZ + 0.75], [0.38, 0.12, 0.38], burgundy)
  }
  const boothZ = centerZ + width / 2 - 1.27
  for (const x of [storefrontX - 2.1, storefrontX - 4.95]) {
    const first: Vector3Tuple = [x + 0.73, y, boothZ]
    const second: Vector3Tuple = [x - 0.73, y, boothZ]
    model(kit.booth, first, [1.34, 1.08, 0.56], Math.PI / 2)
    model(kit.booth, second, [1.34, 1.08, 0.56], -Math.PI / 2)
    model(kit.table, [x, y, boothZ], [0.75, 0.79, 0.94])
    model(kit.pendant, [x, y + 2.15, boothZ], [0.35, 0.92, 0.35])
  }
  box([storefrontX - 6.85, y + 1.53, centerZ], [0.16, 3.06, width - 0.35], '#cb9c81')
  for (const side of [-1, 1]) {
    box([storefrontX - 3.5, y + 1.53, centerZ + side * (width / 2 - 0.15)], [6.75, 3.06, 0.16], '#cb9c81')
  }
  box([storefrontX - 3.5, y + 3.1, centerZ], [6.75, 0.15, width - 0.26], cream)
  box([storefrontX - 5.5, y + 2.12, barZ - 0.97], [2.1, 0.51, 0.08], '#653336')
  textSign(scene, [storefrontX - 5.5, y + 2.12, barZ - 0.92], [1.9, 0.43], 0, 'SODAS   •   FLOATS', '#fbe4c2')
}

function northHouston(scene: VoxelAssembly) {
  const { box, model, solid, surface } = scene
  const yaw = Math.PI / 2
  const bays = [
    { from: 22.83, to: 15.05, height: 6.25, wall: '#a48878' },
    { from: 15.05, to: 7.25, height: 6.25, wall: '#a48878' },
    { from: 7.25, to: -0.08, height: 6.25, wall: '#a48878' },
    { from: -0.08, to: -7.83, height: 5.57, wall: '#c2af8d', sign: 'SODA SHOP', soda: true },
    { from: -7.83, to: -16.92, height: 5.95, wall: '#cdc7b8', sign: 'WOVEN ROOTS' },
    { from: -16.92, to: -26.3, height: 5.15, wall: '#b5a78b', sign: 'ANTIQUES AND CRAFTS' },
    { from: -26.3, to: -37.9, height: 5.75, wall: '#b9ac8e', sign: 'COURTHOUSE SQUARE MALL' },
    { from: -37.9, to: -47.7, height: 5.25, wall: '#7a6a54' },
    { from: -47.7, to: -57.8, height: 5.4, wall: '#b1aa99', sign: 'CITY CENTER CAFE' },
    { from: -57.8, to: -69.0, height: 6.65, wall: '#6d645a', sign: 'VIVIAN NAIL SALON' },
  ]
  raisedWalk(scene, [-50.35, -69], [-50.35, 22.86],
    [storefrontX - 0.06, -69], [storefrontX - 0.06, 22.86], concrete)
  pavement(scene, -50.35, -45.88, -68.8, 22.4, '#7d7970', 0.075)
  for (let z = -66.5; z < 20; z += 3.05) {
    const stripe = roadRibbon([-50.23, z], [-46.6, z + 1.58], 0.1, 0.098)
    if (stripe) surface(stripe.mesh, '#d2c8ae')
  }
  for (const [i, { from, to, height, wall, sign, soda }] of bays.entries()) {
    const z = (from + to) / 2
    const width = from - to
    const y = terrainHeight(storefrontX, z) + 0.09
    const depth = storefrontX - storefrontBack
    const facade = (along: number, up: number, tall: number, wide: number, color: string, out = 0, thickness = 0.18) =>
      box([storefrontX + out, y + up, z - along], [thickness, tall, wide], color)
    box([storefrontBack + depth / 2, y + height - 0.28, z], [depth, 0.55, width], '#665b51')
    box([storefrontBack + depth / 2, y - 0.16, z], [depth, 0.44, width], '#b5a58d')
    solid([storefrontBack + depth / 2, y + height / 2, z], [depth + 0.04, height + 0.35, width])
    facade(0, (3.26 + height) / 2, height - 3.26, width, wall)
    if (i === 7 || i === 9) {
      for (let slat = 0.15; slat < width; slat += 0.28) {
        facade(slat - width / 2, (3.33 + height) / 2, height - 3.55, 0.037, '#807565', 0.098, 0.032)
      }
    }
    facade(0, height - 0.08, 0.25, width, i < 5 ? terraCotta : trim, 0.13, 0.4)
    if (i < 5) {
      for (let tile = 0.18; tile < width; tile += 0.32) facade(tile - width / 2, height - 0.03, 0.18, 0.17, '#9a5949', 0.33, 0.16)
    }
    facade(0, 3.07, 0.21, width + 0.025, i < 4 ? '#665043' : '#44413d', 0.86, 1.93)
    facade(0, 3.18, 0.065, width, '#a59072', 1.84, 0.08)
    const doorWidth = soda ? 1.72 : 1.8
    const paneWidth = (width - doorWidth - 0.68) / 2
    const frame = soda ? burgundy : '#53443a'
    for (const side of [-1, 1]) {
      const u = side * (doorWidth + paneWidth) / 2
      if (soda) {
        model(kit.window, [storefrontX + 0.015, y, z - u], [paneWidth, 2.84, 0.13], yaw, { '#bcb7ad': '#463b34' })
        facade(u, 0.71, 0.055, paneWidth, frame, 0.092, 0.05)
      } else {
        facade(u, 1.55, 2.47, paneWidth, glassDark, 0.01, 0.12)
        facade(u, 0.24, 0.46, paneWidth, '#503b32', 0.09)
      }
      facade(u, 2.82, 0.1, paneWidth, frame, 0.08)
      facade(u, 1.61, 2.47, 0.065, frame, 0.12)
      facade(side * (width / 2 - 0.17), 1.54, 3.08, 0.34, wall)
    }
    // The door itself is a pair of library leaves (shop-doors.ts), not a voxel slab.
    addDoublePair([storefrontX - (soda ? 0.045 : 0.23), y, z], [0, -1], [1, 0], doorWidth, soda ? 2.08 : 2.2, true, i)
    facade(0, 2.59, 0.45, doorWidth, soda ? cream : glassDark, 0.04)
    if (sign) textSign(scene, [storefrontX + 0.13, y + 4.02, z], [width - 1.45, soda ? 0.49 : 0.72], yaw,
      sign, soda ? burgundy : '#ece1ca', soda ? cream : '#50423a')
    if (i < 3 || soda) {
      const frameWidth = width - 1.22
      facade(0, 3.63, 0.8, frameWidth, glassDark, 0.115, 0.07)
      for (let mullion = -3; mullion <= 3; mullion++) facade(mullion * frameWidth / 7, 3.63, 0.8, 0.06, frame, 0.158, 0.05)
      facade(0, 3.66, 0.055, frameWidth, frame, 0.16, 0.04)
      if (!soda) {
        facade(0, 4.18, 0.34, frameWidth + 0.14, cream, 0.14, 0.24)
        for (const side of [-1, 1]) {
          facade(side * frameWidth / 2, 4.32, 0.94, 0.18, cream, 0.15, 0.24)
          facade(side * (frameWidth / 2 - 0.15), 4.84, 0.25, 0.14, cream, 0.145)
          facade(side * (frameWidth / 2 + 0.15), 3.84, 0.23, 0.34, cream, 0.15)
        }
        facade(0, 4.5, 0.25, 0.74, cream, 0.15)
        facade(0, 4.68, 0.2, 0.36, cream, 0.15)
      }
      for (const side of [-1, 1]) {
        const rod = new CylinderGeometry(0.018, 0.018, 2.45, 5)
        rod.rotateZ(0.76).translate(storefrontX + 0.89, y + 4.03, z + side * (width / 2 - 0.3))
        surface(rod, '#51483e')
      }
    }
    if (soda) {
      for (const along of [-2.25, 0, 2.25]) {
        surface(new CylinderGeometry(0.36, 0.36, 0.1, 12).rotateZ(-Math.PI / 2)
          .translate(storefrontX + 0.14, y + 4.85, z - along), '#684837')
        surface(new CylinderGeometry(0.275, 0.275, 0.1, 12).rotateZ(-Math.PI / 2)
          .translate(storefrontX + 0.155, y + 4.85, z - along), '#9eafb1')
      }
      textSign(scene, [storefrontX + 0.15, y + 2.59, z], [1.59, 0.34], yaw, 'The Soda Shop', burgundy)
      sodaInterior(scene, z, y, width)
    }
  }
  const mercantileZ = (22.83 - 0.08) / 2
  const signY = terrainHeight(storefrontX, mercantileZ) + 5.44
  textSign(scene, [storefrontX + 0.14, signY, mercantileZ], [20, 1.2], yaw, 'COMANCHE MERCANTILE', '#59392f')
  box([(storefrontBack + storefrontX) / 2, terrainHeight(storefrontX, 22.83) + 2.99, 22.74],
    [storefrontX - storefrontBack, 6.18, 0.18], '#a48878')
  textSign(scene, [-59.25, terrainHeight(-59.25, 22.83) + 4.8, 22.85], [9.2, 0.75], 0,
    'HIGGINBOTHAM BROS. & CO.', '#59392f')
}

export function buildCourthouseSquare() {
  const county = createVoxelAssemblies()
  courthouse(county, 13.36, -25.29)
  squareSidewalk(county)
  const cora = createVoxelAssemblies()
  oldCora(cora, -26.15, 11.22)
  const houston = createVoxelAssemblies()
  northHouston(houston)
  return [
    { center: [13.36, -26.43], ...county.finish() },
    { center: [-26.15, 11.22], ...cora.finish() },
    { center: westFrontCenter, ...houston.finish() },
    ...buildSquareFrontages(),
    ...buildSquareLandmarks(),
  ]
}
