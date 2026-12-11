// Where roadside squads may appear: on or beside a playable road, a good way from the player and out of their view.
import data from './downtown.json'
import { isCourthouseServiceRoad } from './courthouse-square'

type Road = (typeof data.roads)[number]
const roads = data.roads.filter((road) => road.playable && !isCourthouseServiceRoad(road.roadId)
  && Math.hypot(road.b[0] - road.a[0], road.b[1] - road.a[1]) >= 8)

function inside(x: number, z: number, ring: number[][]) {
  let hit = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j]
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi) hit = !hit
  }
  return hit
}

export type RoadSite = { x: number; z: number; /** Unit direction the road runs. */ dirX: number; dirZ: number; roadWidth: number }

/**
 * A random spot on a playable road between `minDistance` and `maxDistance` from (px, pz). A spot straight ahead of the
 * player (inside `forward`'s cone) must be at least `aheadDistance` away so squads do not pop into view.
 */
export function pickRoadSite(
  px: number, pz: number, minDistance: number, maxDistance: number, forwardX: number, forwardZ: number,
  aheadDistance: number, random: () => number = Math.random,
): RoadSite | undefined {
  for (let attempt = 0; attempt < 24; attempt++) {
    const road: Road = roads[Math.floor(random() * roads.length)]
    const [ax, az] = road.a, [bx, bz] = road.b
    const length = Math.hypot(bx - ax, bz - az)
    const t = 0.1 + random() * 0.8
    const x = ax + (bx - ax) * t, z = az + (bz - az) * t
    const d = Math.hypot(x - px, z - pz)
    if (d < minDistance || d > maxDistance) continue
    const forwardLength = Math.hypot(forwardX, forwardZ) || 1
    const ahead = ((x - px) * forwardX + (z - pz) * forwardZ) / (d * forwardLength || 1)
    if (ahead > 0.5 && d < aheadDistance) continue
    if (!inside(x, z, data.boundary)) continue
    return { x, z, dirX: (bx - ax) / length, dirZ: (bz - az) / length, roadWidth: road.width }
  }
  return undefined
}
