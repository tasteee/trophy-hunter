import { terrainPatch } from './road-ribbon'

export const baseballParkingOutline = [
  [-1395.22, 415.94], [-1382.88, 418.32], [-1362.28, 423.3], [-1339.9, 429.83],
  [-1307.93, 442.09], [-1323.3, 493.38], [-1325.92, 495.83], [-1329.94, 496.41],
  [-1353.96, 491.83], [-1356.1, 490.2], [-1358.06, 488.15], [-1361.42, 483.17],
]

export const baseballParkingRoad = '763030030'
export const gravelOffset = 0.105

export function baseballParking() {
  const [originX, originZ] = baseballParkingOutline[0]
  const [east, south] = baseballParkingOutline[4]
  const length = Math.hypot(east - originX, south - originZ)
  const dx = (east - originX) / length
  const dz = (south - originZ) / length
  const point = (along: number, across: number) => [
    originX + dx * along - dz * across, originZ + dz * along + dx * across,
  ]
  const inside = ([x, z]: number[]) => baseballParkingOutline.every(([ax, az], i) => {
    const [bx, bz] = baseballParkingOutline[(i + 1) % baseballParkingOutline.length]
    return (bx - ax) * (z - az) - (bz - az) * (x - ax) >= 2 * Math.hypot(bx - ax, bz - az)
  })

  const paint = []
  const stallWidth = 2.8
  const stallDepth = 5.3
  const lineWidth = 0.12
  for (const row of [4, 23, 42]) {
    const dividers = []
    for (let along = 4; along < length - 3; along += stallWidth) {
      const outline = [
        point(along, row), point(along + lineWidth, row),
        point(along + lineWidth, row + stallDepth), point(along, row + stallDepth),
      ]
      if (outline.every(inside)) dividers.push(outline)
    }
    if (dividers.length < 2) continue
    for (const divider of dividers) {
      const mesh = terrainPatch(divider, gravelOffset + 0.012)
      if (mesh) paint.push(mesh)
    }
  }
  return { gravel: terrainPatch(baseballParkingOutline, gravelOffset), paint }
}
