import { BoxGeometry, BufferGeometry, Float32BufferAttribute } from 'three'
import type { Vector3Tuple } from 'three'
import { terrainHeight } from './terrain'
import { createVoxelAssemblies, diningChairSize, pavement, storefrontKit as kit } from './voxel-storefront'
import { feetToMeters, inchesToMeters } from './world-units'

export const centralHouseName = '1205 E Central Ave'
// Keep the street-facing wall fixed while stretching the plan toward the back yard.
// The approach, porch, and steps keep their original dimensions.
const west = 1378.6
const front = -32.6
const bathroomTwoExtraWidth = feetToMeters(1)
const width = 28.8 + bathroomTwoExtraWidth
const depth = 15.6
const depthScale = 1.28
const north = front - depth * depthScale
const garageWidth = 4.6
const rearWingWidth = 13.1
const rearWingFront = 7.55
const livingWest = 6.5
const bedroomWingBack = 6
const bedroomTwoWest = 16.1
const bedroomThreeWest = 13.45
const bedroomThreeEast = 18.8
const bedroomThreeBack = 11.96
const closetDepth = 0.82
const closetBack = bedroomThreeBack - closetDepth
const bedroomOneWest = 23.75 + bathroomTwoExtraWidth
const bathroomTwoBack = 13.35
const bathroomTwoHallDoorX = 21.55 + feetToMeters(2)
const frontDoorX = 11.25
const rearDoorX = 8.45
const worldX = (x: number) => west + x
const worldZ = (z: number) => {
  const inside = Math.max(0, Math.min(z, depth))
  return north + inside * depthScale + (z - inside)
}
export const centralHouseCenter = [worldX(width / 2), worldZ(9.45)]
export const centralHouseApproach = [worldX(frontDoorX), worldZ(28.5)] as const
const footprint = [[0, 0], [rearWingWidth, 0], [rearWingWidth, bedroomWingBack], [width, bedroomWingBack],
  [width, depth], [livingWest, depth], [livingWest, rearWingFront], [0, rearWingFront], [0, 0]]
export const centralHouseRings = [footprint.map(([x, z]) => [worldX(x), worldZ(z)])]

export function isCentralHouse([x, z]: number[]) {
  // Match the original OSM footprint independently of the expanded house's center.
  return Math.hypot(x - 1379.51, z + 37.01) < 0.75
}

const sections = [
  [0, 0, rearWingWidth, rearWingFront, '#b6a490'],
  [livingWest, rearWingFront, rearWingWidth, depth, '#a17d58'],
  [rearWingWidth, bedroomWingBack, width, depth, '#a18a73'],
] as const

function houseFloor() {
  let highestGround = -Infinity
  for (const [left, back, right, front] of sections) {
    const columns = Math.ceil((right - left) / 0.5)
    const rows = Math.ceil((front - back) / 0.5)
    for (let column = 0; column <= columns; column++) {
      for (let row = 0; row <= rows; row++) {
        highestGround = Math.max(highestGround, terrainHeight(
          worldX(left + (right - left) * column / columns), worldZ(back + (front - back) * row / rows),
        ))
      }
    }
  }
  return highestGround + 0.12
}

const floor = houseFloor()
export const centralHousePoint = (x: number, y: number, z: number): Vector3Tuple => [worldX(x), floor + y, worldZ(z)]

export function buildCentralHouse() {
  const scene = createVoxelAssemblies()
  const siding = '#d7bd6e'
  const trim = '#ede1c0'
  const plaster = '#ded5c0'
  const roof = '#767673'
  const concrete = '#b4a89a'
  const ceiling = 2.78
  const outerWall = inchesToMeters(6)
  const innerWall = inchesToMeters(4.5)
  const at = centralHousePoint
  const spanZ = (back: number, front: number) => worldZ(front) - worldZ(back)

  function rect(left: number, back: number, right: number, front: number,
    bottom: number, top: number, color: string, collides = true) {
    scene.box([worldX((left + right) / 2), floor + (bottom + top) / 2, (worldZ(back) + worldZ(front)) / 2],
      [right - left, top - bottom, spanZ(back, front)], color, collides)
  }

  for (const [left, back, right, front, color] of sections) {
    rect(left, back, right, front, -1.45, -0.045, '#8b8377')
    rect(left, back, right, front, -0.045, 0, color)
    rect(left, back, right, front, ceiling, ceiling + 0.095, plaster)
  }

  type Opening = { start: number; end: number; sill: number; head: number }
  const door = (center: number, span = 1.36): Opening =>
    ({ start: center - span / 2, end: center + span / 2, sill: 0, head: 2.17 })
  const sideDoor = (center: number, width = 1.36) => door(center, width / depthScale)
  const window = (start: number, end: number, sill = 0.87): Opening =>
    ({ start, end, sill, head: 2.02 })

  function wall(start: number, end: number, fixed: number, alongZ: boolean,
    color: string, openings: Opening[] = [], exterior = false, height = ceiling) {
    const point = (a: number, b: number, y: number, offset = 0): Vector3Tuple => alongZ ?
      [worldX(fixed) + offset, floor + y, (worldZ(a) + worldZ(b)) / 2] :
      [worldX((a + b) / 2), floor + y, worldZ(fixed) + offset]
    const wallWidth = exterior ? outerWall : innerWall
    const panel = (a: number, b: number, bottom: number, top: number, finish = color,
      thickness = wallWidth, collides = true, offset = 0) => {
      if (b <= a || top <= bottom) return
      const span = alongZ ? spanZ(a, b) : b - a
      scene.box(point(a, b, (bottom + top) / 2, offset),
        alongZ ? [thickness, top - bottom, span] : [span, top - bottom, thickness], finish, collides)
      if (!exterior || finish !== siding) return
      const interiorDirection = alongZ ? (fixed === 0 || fixed === livingWest ? 1 : -1) :
        (fixed === 0 || fixed === bedroomWingBack ? 1 : -1)
      scene.box(point(a, b, (bottom + top) / 2, interiorDirection * (outerWall / 2 + 0.009)),
        alongZ ? [0.016, top - bottom, span] : [span, top - bottom, 0.016], plaster)
      for (let seam = 0.16; seam < top; seam += 0.16) {
        if (seam > bottom + 0.015) {
          const sidingWidth = outerWall + 0.012
          scene.box(point(a, b, seam), alongZ ? [sidingWidth, 0.012, span] : [span, 0.012, sidingWidth], '#c7ac62')
        }
      }
    }
    let cursor = start
    for (const { start: left, end: right, sill, head } of openings) {
      panel(cursor, left, 0, height)
      panel(left, right, head, height)
      if (sill > 0) {
        panel(left, right, 0, sill)
        panel(left, right, sill, head, 'glass', 0.07)
        panel(left - 0.055, right + 0.055, sill - 0.045, sill + 0.045, trim, 0.19, false)
        panel(left - 0.055, right + 0.055, head - 0.04, head + 0.04, trim, 0.19, false)
        panel(left, right, (sill + head) / 2 - 0.025, (sill + head) / 2 + 0.025, trim, 0.18, false)
        const center = (left + right) / 2
        panel(center - 0.032, center + 0.032, sill, head, trim, 0.18, false)
        if (!alongZ && fixed === depth) {
          panel(left - 0.28, left - 0.055, sill, head, '#a17769', 0.035, false, 0.09)
          panel(right + 0.055, right + 0.28, sill, head, '#a17769', 0.035, false, 0.09)
        }
      }
      panel(left - 0.055, left, sill, head, trim, 0.19, false)
      panel(right, right + 0.055, sill, head, trim, 0.19, false)
      if (!sill) panel(left - 0.055, right + 0.055, head - 0.045, head + 0.035, trim, 0.19, false)
      cursor = right
    }
    panel(cursor, end, 0, height)
  }
  const across = (left: number, right: number, z: number, openings: Opening[] = []) =>
    wall(left, right, z, false, plaster, openings)
  const along = (back: number, front: number, x: number, openings: Opening[] = []) =>
    wall(back, front, x, true, plaster, openings)

  wall(0, rearWingWidth, 0, false, siding, [door(rearDoorX, 2.45)], true)
  wall(0, rearWingFront, 0, true, siding, [], true)
  wall(0, livingWest, rearWingFront, false, siding, [window(5.1, 5.95)], true)
  wall(rearWingFront, depth, livingWest, true, siding, [window(11, 13.5)], true)
  wall(0, bedroomWingBack, rearWingWidth, true, siding, [window(1.45, 2.8)], true)
  wall(rearWingWidth, width, bedroomWingBack, false, siding, [
    window(20.55, 23.04), window(25.65 + bathroomTwoExtraWidth, 27.8 + bathroomTwoExtraWidth),
  ], true)
  wall(bedroomWingBack, depth, width, true, siding, [window(9.1, 10.9), window(12.77, 14.57)], true)
  wall(livingWest, width, depth, false, siding, [
    window(7.35, 9.55), door(frontDoorX, 1.48), window(14.6, 17.6),
    window(20.75, 21.85, 1.36), window(25.3 + bathroomTwoExtraWidth, 27.95 + bathroomTwoExtraWidth),
  ], true)

  along(0, rearWingFront, garageWidth, [sideDoor(4.65)])
  along(3.2, 9.55, livingWest)
  wall(livingWest, 10.85, 3.2, false, plaster, [], false, 1.0)
  across(livingWest, 10.88, 9.55)
  along(4.35, 9.7, rearWingWidth)
  along(bedroomWingBack, bedroomThreeBack, bedroomTwoWest, [sideDoor(10.41)])
  across(rearWingWidth, bedroomTwoWest, 9.7, [door(14.85)])
  along(bedroomThreeBack, depth, bedroomThreeWest)
  const closetDoors = door(17.45, 2.1)
  across(bedroomThreeWest, bedroomThreeEast, bedroomThreeBack, [door(14.72, 1.45), closetDoors])
  across(bedroomTwoWest, bedroomThreeEast, closetBack)
  along(closetBack, depth, bedroomThreeEast)
  across(bedroomThreeEast, bedroomOneWest, bathroomTwoBack, [door(bathroomTwoHallDoorX, 1.42)])
  along(bedroomWingBack, bathroomTwoBack, bedroomOneWest, [sideDoor(7.67, 1.42)])
  along(bathroomTwoBack, depth, bedroomOneWest, [sideDoor(14.37, 1.4)])

  // The open front door sits against the entry wall. The rear glass leaf is slid aside.
  scene.model(kit.glassDoor, at(frontDoorX - 0.75, 0, depth - 0.62), [1.18, 2.17, 0.075], Math.PI / 2)
  scene.model(kit.glassDoor, at(rearDoorX - 1.82, 0, 0.12), [1.16, 2.17, 0.075])
  rect(0.66, rearWingFront + 0.09, 3.95, rearWingFront + 0.15, 0.045, 2.25, trim, false)
  for (let y = 0.34; y < 2.1; y += 0.32) {
    rect(0.66, rearWingFront + 0.15, 3.95, rearWingFront + 0.175, y, y + 0.017, '#c5bda6', false)
  }

  function gable(left: number, back: number, right: number, front: number, rise: number, endFacingStreet = false) {
    const acrossWidth = right - left
    const roofDepth = spanZ(back, front)
    const halfRun = (endFacingStreet ? acrossWidth : roofDepth) / 2
    const ridge = ceiling + 0.08 + rise
    const angle = Math.atan2(rise, halfRun)
    const span = Math.hypot(halfRun, rise) + 0.32
    for (const side of [-1, 1]) {
      const slope = endFacingStreet ? new BoxGeometry(span, 0.12, roofDepth + 0.38) :
        new BoxGeometry(acrossWidth + 0.38, 0.12, span)
      if (endFacingStreet) slope.rotateZ(-side * angle)
      else slope.rotateX(side * angle)
      const x = (left + right) / 2 + (endFacingStreet ? side * (right - left) / 4 : 0)
      const z = (back + front) / 2 + (endFacingStreet ? 0 : side * (front - back) / 4)
      slope.translate(...at(x, ridge - rise / 2, z))
      scene.surface(slope, roof)
    }
    for (const end of endFacingStreet ? [back, front] : [left, right]) {
      const edge = ceiling + 0.08
      const triangle = endFacingStreet ?
        [at(left, edge, end), at(right, edge, end), at((left + right) / 2, ridge, end)] :
        [at(end, edge, back), at(end, edge, front), at(end, ridge, (back + front) / 2)]
      const panel = new BufferGeometry()
      panel.setAttribute('position', new Float32BufferAttribute(triangle.flat(), 3))
      const firstEnd = end === (endFacingStreet ? back : right)
      panel.setIndex(firstEnd ? [0, 2, 1] : [0, 1, 2])
      panel.computeVertexNormals()
      scene.surface(panel, siding)
    }
  }
  gable(livingWest, bedroomWingBack, width, depth, 1.88)
  gable(garageWidth, 0, rearWingWidth, rearWingFront, 1.46, true)
  gable(0, 0, garageWidth, rearWingFront, 1.18, true)
  rect(9.18, depth - 0.04, 13.44, 17.48, 2.45, 2.64, roof, false)
  for (const x of [9.32, 13.28]) rect(x - 0.058, 17.31, x + 0.058, 17.43, 0, 2.45, trim)

  const frontLanding = 17.5
  const tread = 0.63
  const steps = 4
  const walkwayStart = frontLanding + steps * tread
  function entrySteps(center: number, landing: number, direction: 1 | -1) {
    const foot = landing + direction * steps * tread
    const ground = terrainHeight(worldX(center), worldZ(foot))
    const rise = (floor - ground) / (steps + 1)
    for (let step = 1; step <= steps; step++) {
      const start = landing + direction * (step - 1) * tread
      const end = landing + direction * step * tread
      rect(center - 0.91, Math.min(start, end), center + 0.91, Math.max(start, end), -1.45, -step * rise, concrete)
    }
  }
  rect(9.1, depth, 13.55, frontLanding, -1.45, 0, concrete)
  entrySteps(frontDoorX, frontLanding, 1)
  const rearLanding = -1.25
  rect(6.65, rearLanding, 10.25, 0, -1.45, 0, concrete)
  entrySteps(rearDoorX, rearLanding, -1)
  pavement(scene, worldX(frontDoorX - 0.91), worldX(frontDoorX + 0.91), worldZ(walkwayStart), worldZ(30), concrete)
  pavement(scene, worldX(0.45), worldX(4.25), worldZ(rearWingFront), worldZ(29.5), '#a3998c')
  pavement(scene, worldX(4.25), worldX(frontDoorX - 0.91), worldZ(20.6), worldZ(21.86), concrete)
  pavement(scene, worldX(rearDoorX - 0.91), worldX(rearDoorX + 0.91), worldZ(-5.35), worldZ(rearLanding - steps * tread), concrete)

  function fence(x1: number, z1: number, x2: number, z2: number) {
    const startX = worldX(x1)
    const startZ = worldZ(z1)
    const endX = worldX(x2)
    const endZ = worldZ(z2)
    const length = Math.hypot(endX - startX, endZ - startZ)
    const yaw = Math.atan2(startZ - endZ, endX - startX)
    const height = 1.12
    const sample = (t: number): Vector3Tuple => {
      const x = startX + (endX - startX) * t
      const z = startZ + (endZ - startZ) * t
      return [x, terrainHeight(x, z), z]
    }
    const posts = Math.ceil(length / 2)
    for (let i = 0; i < posts; i++) {
      const start = sample(i / posts)
      const end = sample((i + 1) / posts)
      const center = start.map((value, axis) => (value + end[axis]) / 2) as Vector3Tuple
      const width = length / posts
      scene.box([start[0], start[1] + height / 2, start[2]], [0.067, height + 0.04, 0.067], '#737a75', true)
      scene.solid([center[0], center[1] + height / 2, center[2]], [width, height, 0.035], yaw)
      for (const y of [0.12, 0.35, 0.59, 0.83, height]) {
        scene.box([center[0], center[1] + y, center[2]], [width, y === height ? 0.043 : 0.013, 0.023], '#737a75', false, yaw)
      }
      for (let t = 0.14; t < width; t += 0.14) {
        const [x, y, z] = sample((i + t / width) / posts)
        scene.box([x, y + 0.61, z], [0.012, 1.03, 0.012], '#737a75')
      }
    }
  }
  fence(-2.3, 18, -2.3, -5.8)
  fence(-2.3, -5.8, width + 1.5, -5.8)
  fence(width + 1.5, -5.8, width + 1.5, 18)

  function furniture(asset: typeof kit.table, x: number, z: number, size: Vector3Tuple,
    yaw = 0, colors: Record<string, string> = {}) {
    scene.model(asset, at(x, 0, z), size, yaw, colors)
    scene.solid(at(x, size[1] / 2, z), size, yaw)
  }
  const cabinet = (x: number, z: number, width: number, depth: number, yaw = 0) =>
    furniture(kit.counter, x, z, [width, 0.92, depth], yaw)
  cabinet(8.96, 3.58, 3.31, 0.63)
  cabinet(6.88, 4.6, 2.5, 0.63, Math.PI / 2)
  cabinet(9.15, 6.1, 1.65, 0.82)
  rect(8.41, 3.37, 9.05, 3.76, 0.92, 0.937, '#949d97', false)
  rect(8.67, 3.35, 8.72, 3.42, 0.92, 1.06, '#747f7d', false)
  rect(12.25, 4.46, 13.03, 5.24, 0, 0.92, '#8b8b86')
  rect(12.23, 5.42, 13.03, 6.25, 0, 1.79, '#d8d6cb')
  rect(12.33, 6.44, 13.03, 8.04, 0, ceiling, '#a08463')
  rect(12.34, 8.08, 13.03, 9.16, 0, ceiling, '#858984')
  rect(12.21, 4.55, 12.25, 5.14, 0.26, 0.64, '#4b5354', false)
  rect(12.16, 4.54, 12.25, 5.15, 0.71, 0.755, '#554e46', false)
  rect(12.199, 5.43, 12.23, 6.24, 1.18, 1.21, '#99958a', false)
  for (const [from, to] of [[0.8, 1.12], [1.28, 1.58]]) {
    rect(12.15, 6.05, 12.23, 6.09, from, to, '#7c8278', false)
  }
  for (const z of [6.8, 7.56]) {
    rect(12.26, z - 0.18, 12.34, z + 0.18, 1.14, 1.18, '#665748', false)
  }
  rect(12.28, 8.23, 12.34, 8.27, 1.01, 1.35, '#636a65', false)
  furniture(kit.table, 8.53, 8.36, [0.85, 0.76, 1.42])
  for (const x of [7.79, 9.27]) {
    const yaw = x < 8.53 ? Math.PI / 2 : -Math.PI / 2
    for (const z of [7.98, 8.74]) furniture(kit.chair, x, z, diningChairSize, yaw)
  }
  for (const x of [5.14, 5.9]) {
    rect(x - 0.33, 6.72, x + 0.33, 7.4, 0, 0.93, '#e0dfda')
    rect(x - 0.23, 6.84, x + 0.23, 7.32, 0.93, 0.945, '#7a8584', false)
  }
  furniture(kit.booth, 7.06, 12.06, [2.02, 0.91, 0.83], -Math.PI / 2, { '#ac343e': '#8b7461' })
  furniture(kit.booth, 9.08, 14.98, [1.82, 0.91, 0.81], Math.PI, { '#ac343e': '#8b7461' })
  furniture(kit.chair, 7.34, 14.48, [0.67, 0.86, 0.66], -0.55, { '#987553': '#643d88' })
  rect(12.79, 12.3, 13.32, 13.58, 0, 0.62, '#76634f')
  scene.model(kit.screen, at(13.01, 0.62, 12.96), [0.95, 0.53, 0.13], -Math.PI / 2)
  rect(8.12, 11.16, 10.9, 13.92, 0, 0.012, '#ae8e75', false)

  function bed(wallX: number, wallThickness: number, z: number, mattressWidth: number, mattressLength: number, color: string) {
    const headX = worldX(wallX) - wallThickness / 2 - 0.095
    const centerZ = worldZ(z)
    const half = mattressWidth / 2
    // The beds run east to west and keep their measured mattress sizes.
    const part = (left: number, right: number, near: number, far: number,
      bottom: number, top: number, tint: string, collides = true) =>
      scene.box([headX - (near + far) / 2, floor + (bottom + top) / 2, centerZ + (left + right) / 2],
        [far - near, top - bottom, right - left], tint, collides)
    part(-half - 0.045, half + 0.045, -0.07, mattressLength + 0.045, 0, 0.34, '#715747')
    part(-half, half, 0, mattressLength, 0.34, 0.58, color)
    part(-half - 0.06, half + 0.06, -0.09, 0, 0.34, 1.03, '#715747')
    for (const side of [-1, 1]) {
      const pillowCenter = side * mattressWidth * 0.24
      const halfPillow = mattressWidth * 0.205
      part(pillowCenter - halfPillow, pillowCenter + halfPillow, 0.06, 0.43, 0.58, 0.68, '#ede0ca', false)
    }
  }
  bed(bedroomThreeEast, innerWall, 13.78, inchesToMeters(54), inchesToMeters(75), '#768473')
  bed(bedroomOneWest, innerWall, 10.16, inchesToMeters(60), inchesToMeters(80), '#7f97a5')
  bed(width, outerWall + 0.02, 11.84, inchesToMeters(60), inchesToMeters(80), '#ae8b78')
  // The closet's plaster back faces the middle bedroom. Its doors face the front bedroom.
  const closetDoorCenter = (closetDoors.start + closetDoors.end) / 2
  rect(closetDoors.start, bedroomThreeBack - 0.025, closetDoorCenter - 0.012, bedroomThreeBack + 0.02,
    0.015, closetDoors.head, '#9c8367')
  rect(closetDoorCenter + 0.012, bedroomThreeBack - 0.025, closetDoors.end, bedroomThreeBack + 0.02,
    0.015, closetDoors.head, '#9c8367')
  for (const x of [closetDoorCenter - 0.11, closetDoorCenter + 0.11]) {
    rect(x - 0.027, bedroomThreeBack + 0.02, x + 0.027, bedroomThreeBack + 0.044,
      0.97, 1.11, '#675b4c', false)
  }
  rect(16.27, 6.12, 19.62, 6.74, 0, 2.21, '#9c8367')
  const leafWidth = (19.62 - 16.27) / 4
  for (let leaf = 0; leaf < 4; leaf++) {
    const left = 16.27 + leaf * leafWidth
    rect(left + 0.014, 6.742, left + leafWidth - 0.014, 6.77, 0.02, 2.195, '#aa8f71', false)
    const handle = leaf % 2 === 0 ? left + leafWidth - 0.10 : left + 0.10
    rect(handle - 0.018, 6.77, handle + 0.018, 6.812, 0.98, 1.15, '#675b4c', false)
  }
  rect(25.03 + bathroomTwoExtraWidth, 6.12, width - 0.14, 6.74, 0, 2.21, '#9c8367')
  for (const [left, back, right, front] of [
    [13.2, 6.09, 16.02, 9.65], [18.88, bathroomTwoBack + 0.08, bedroomOneWest - 0.09, 15.51],
  ]) {
    rect(left, back, right, front, 0, 0.012, '#c3bcb0', false)
  }
  rect(13.27, 6.25, 14.03, 7.92, 0.012, 0.51, '#e6e0d7')
  rect(15.32, 7.86, 15.79, 8.54, 0.012, 0.43, '#f2ebe0')
  rect(14.89, 6.16, 15.94, 6.71, 0.012, 0.85, '#e3d7c3')
  rect(18.98, 13.53, 19.74, 15.36, 0.012, 0.51, '#e6e0d7')
  rect(22.1 + bathroomTwoExtraWidth, 14.84, 22.6 + bathroomTwoExtraWidth, 15.45, 0.012, 0.43, '#f2ebe0')
  rect(20.16, 14.89, 21.19, 15.47, 0.012, 0.85, '#e3d7c3')

  for (const [x, z] of [[2.3, 4], [9.5, 2.25], [10.05, 6.85], [10.25, 12.1], [14.62, 8.09],
    [16.22, 13.37], [20.3, 8.92], [25.8 + bathroomTwoExtraWidth, 10], [21.62, 14.48]]) {
    scene.box(at(x, ceiling - 0.025, z), [0.43, 0.05, 0.35], '#fff0d4')
  }

  return { center: centralHouseCenter, ...scene.finish() }
}
