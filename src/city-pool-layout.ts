type Point = [number, number]

// Local X follows the pool building's back wall. Local Z points onto the deck.
const origin: Point = [-1247.42, 568.12]
const heading = Math.atan2(2.39, 12.29)
const cos = Math.cos(heading)
const sin = Math.sin(heading)
export const poolYaw = -heading
export const poolDeckHeight = -0.26
export const poolDeck = { west: -7.2, east: 29.8, back: 0, front: 38.5 }
export const poolBasin = { west: -0.4, join: 10.6, east: 23.1, back: 8.85, wing: 20.1, front: 33.55 }

export function poolWorld(x: number, z: number): Point {
  return [origin[0] + x * cos - z * sin, origin[1] + x * sin + z * cos]
}

const { west, join, east, back, wing, front } = poolBasin
export const poolRings = [[
  poolWorld(join, back), poolWorld(east, back), poolWorld(east, front),
  poolWorld(west, front), poolWorld(west, wing), poolWorld(join, wing), poolWorld(join, back),
]]
export const poolMapCenter = poolWorld(14.4, 21)

export function isPoolBuilding([x, z]: number[]) {
  return Math.hypot(x + 1235.58, z - 566.68) < 0.75
}

export function isPoolExcavation(x: number, z: number) {
  const dx = x - origin[0]
  const dz = z - origin[1]
  const localX = dx * cos + dz * sin
  const localZ = -dx * sin + dz * cos
  // Extend the cut to nearby heightfield vertices so the concrete can form the
  // basin's straight sides independently of the four-metre terrain grid.
  const margin = 4.7
  return localX >= west - margin && localX <= east + margin &&
    localZ >= back - margin && localZ <= front + margin &&
    (localX >= join - margin || localZ >= wing - margin)
}
