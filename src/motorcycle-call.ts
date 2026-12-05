import data from './downtown.json'
import { isCourthouseServiceRoad } from './courthouse-square'
import { feetToMeters } from './world-units'

export type RoadPoint = { x: number; z: number }
export const motorcycleCallDelay = 3
export const motorcycleStopDistance = feetToMeters(10)
export const nearbyMotorcycleRange = 220 // roughly two city blocks in Comanche
const approachLength = 72
const offRoadLimit = 28
const maxLiveRoadLength = 420

type Road = { a: RoadPoint; b: RoadPoint; length: number; dx: number; dz: number }
const roads: Road[] = []
const connections = new Map<string, Road[]>()
const keyOf = ({ x, z }: RoadPoint) => `${x},${z}`
const distance = (a: RoadPoint, b: RoadPoint) => Math.hypot(b.x - a.x, b.z - a.z)
const pointOn = (a: RoadPoint, b: RoadPoint, t: number): RoadPoint => ({
  x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t,
})

for (const { a: [ax, az], b: [bx, bz], roadId, playable } of data.roads) {
  if (!playable || isCourthouseServiceRoad(roadId)) continue
  const length = Math.hypot(bx - ax, bz - az)
  if (length === 0) continue
  const road = { a: { x: ax, z: az }, b: { x: bx, z: bz }, length, dx: (bx - ax) / length, dz: (bz - az) / length }
  roads.push(road)
  for (const point of [road.a, road.b]) {
    const key = keyOf(point)
    const connected = connections.get(key) ?? []
    connected.push(road)
    connections.set(key, connected)
  }
}

type RoadSnap = { road: Road; point: RoadPoint; gap: number }

function nearestRoads(target: RoadPoint, limit = 6): RoadSnap[] {
  const best: RoadSnap[] = []
  for (const road of roads) {
    const along = (target.x - road.a.x) * road.dx + (target.z - road.a.z) * road.dz
    const point = pointOn(road.a, road.b, Math.max(0, Math.min(1, along / road.length)))
    const gap = distance(point, target)
    if (best.length < limit || gap < best[best.length - 1].gap) {
      best.push({ road, point, gap })
      best.sort((a, b) => a.gap - b.gap)
      if (best.length > limit) best.pop()
    }
  }
  return best
}

function shortestRoadPath(start: RoadSnap, end: RoadSnap): RoadPoint[] {
  if (start.road === end.road) return [start.point, end.point]

  const startKey = '__start__'
  const endKey = '__end__'
  const coords = new Map<string, RoadPoint>([
    [startKey, start.point],
    [endKey, end.point],
  ])
  const dist = new Map<string, number>([[startKey, 0]])
  const prev = new Map<string, string>()
  const visited = new Set<string>()
  const queue: { key: string; cost: number }[] = [{ key: startKey, cost: 0 }]

  const relax = (fromKey: string, toKey: string, toPoint: RoadPoint, edgeCost: number, baseCost: number) => {
    const nextCost = baseCost + edgeCost
    if (nextCost > maxLiveRoadLength) return
    if (nextCost < (dist.get(toKey) ?? Infinity)) {
      dist.set(toKey, nextCost)
      prev.set(toKey, fromKey)
      coords.set(toKey, toPoint)
      queue.push({ key: toKey, cost: nextCost })
    }
  }

  const endAKey = keyOf(end.road.a)
  const endBKey = keyOf(end.road.b)

  while (queue.length > 0) {
    let bestIndex = 0
    for (let i = 1; i < queue.length; i++) {
      if (queue[i].cost < queue[bestIndex].cost) bestIndex = i
    }
    const current = queue.splice(bestIndex, 1)[0]
    if (visited.has(current.key)) continue
    visited.add(current.key)
    if (current.key === endKey) break

    if (current.key === startKey) {
      relax(startKey, keyOf(start.road.a), start.road.a, distance(start.point, start.road.a), 0)
      relax(startKey, keyOf(start.road.b), start.road.b, distance(start.point, start.road.b), 0)
      continue
    }

    if (current.key === endAKey) relax(current.key, endKey, end.point, distance(end.road.a, end.point), current.cost)
    if (current.key === endBKey) relax(current.key, endKey, end.point, distance(end.road.b, end.point), current.cost)

    for (const road of connections.get(current.key) ?? []) {
      const other = keyOf(road.a) === current.key ? road.b : road.a
      relax(current.key, keyOf(other), other, road.length, current.cost)
    }
  }

  if (!prev.has(endKey)) return []
  const path: RoadPoint[] = []
  let cursor: string | undefined = endKey
  while (cursor) {
    const pt = coords.get(cursor)
    if (pt) path.push(pt)
    cursor = prev.get(cursor)
  }
  return path.reverse()
}

function cleanRoute(points: RoadPoint[]) {
  const cleaned: RoadPoint[] = []
  for (const pt of points) {
    const last = cleaned[cleaned.length - 1]
    if (!last || distance(last, pt) > 0.45) cleaned.push({ x: pt.x, z: pt.z })
  }
  return cleaned
}

export function motorcycleDriveRoute(
  bikePos: RoadPoint,
  player: RoadPoint,
  canCross: (from: RoadPoint, to: RoadPoint) => boolean,
): RoadPoint[] {
  const gap = distance(bikePos, player)
  if (gap > nearbyMotorcycleRange || gap <= motorcycleStopDistance + 0.5) return []

  const directStop = pointOn(bikePos, player, 1 - motorcycleStopDistance / gap)
  // Drive straight across a parking lot or open road when there is an unobstructed line of sight.
  if (gap <= 85 && canCross(bikePos, directStop)) {
    return cleanRoute([bikePos, directStop])
  }

  const bikeSnaps = nearestRoads(bikePos, 6)
  const playerSnaps = nearestRoads(player, 4)
  const endSnap = playerSnaps[0]
  if (!endSnap || endSnap.gap > 65) return []

  const startSnap = bikeSnaps.find((snap) => snap.gap <= 50 && canCross(bikePos, snap.point))
    ?? (bikeSnaps[0] && bikeSnaps[0].gap <= 22 ? bikeSnaps[0] : undefined)
  if (!startSnap) return []

  const roadPath = shortestRoadPath(startSnap, endSnap)
  if (roadPath.length < 2) return []

  const route: RoadPoint[] = [{ x: bikePos.x, z: bikePos.z }, ...roadPath]
  // Skip an unnecessary perpendicular jog onto the road if we can cut cleanly to the next waypoint.
  if (route.length >= 3 && distance(route[0], route[2]) <= 45 && canCross(route[0], route[2])) {
    route.splice(1, 1)
  }

  if (endSnap.gap > motorcycleStopDistance && endSnap.gap <= offRoadLimit) {
    const stop = pointOn(endSnap.point, player, 1 - motorcycleStopDistance / endSnap.gap)
    if (canCross(endSnap.point, stop)) route.push(stop)
  }
  return cleanRoute(route)
}

function traceRoad(start: RoadPoint, road: Road, end: RoadPoint) {
  const points = [start]
  const visited = new Set([road])
  let remaining = approachLength
  let from = start
  let previous = road
  let to = end
  while (remaining > 0) {
    const length = distance(from, to)
    if (length >= remaining) {
      points.push(pointOn(from, to, remaining / length))
      return { points, length: approachLength }
    }
    if (length > 0) points.push(to)
    remaining -= length
    const toKey = keyOf(to)
    const sign = previous.b === to ? 1 : -1
    let best: { road: Road; end: RoadPoint; alignment: number } | undefined
    for (const next of connections.get(toKey) ?? []) {
      if (visited.has(next)) continue
      const nextSign = keyOf(next.a) === toKey ? 1 : -1
      const alignment = (previous.dx * next.dx + previous.dz * next.dz) * sign * nextSign
      if (!best || alignment > best.alignment) {
        best = { road: next, end: nextSign === 1 ? next.b : next.a, alignment }
      }
    }
    if (!best) break
    visited.add(best.road)
    previous = best.road
    from = to
    to = best.end
  }
  return { points, length: approachLength - remaining }
}

export function motorcycleApproach(
  player: RoadPoint, heading: number, canLeaveRoad: (from: RoadPoint, to: RoadPoint) => boolean,
) {
  const nearest = nearestRoads(player, 1)[0]
  if (!nearest) return []

  const { road, point, gap } = nearest
  if (gap > 65) return []
  const a = traceRoad(point, road, road.a)
  const b = traceRoad(point, road, road.b)
  // Prefer the approach on the side the player is looking when both directions have enough road.
  const score = ({ points, length }: typeof a) => {
    const start = points[points.length - 1]
    return length + 4 * (-(start.x - point.x) * Math.sin(heading) - (start.z - point.z) * Math.cos(heading)) / approachLength
  }
  const route = (score(a) >= score(b) ? a.points : b.points).reverse()
  if (gap > motorcycleStopDistance && gap <= offRoadLimit) {
    const stop = pointOn(point, player, 1 - motorcycleStopDistance / gap)
    if (canLeaveRoad(point, stop)) route.push(stop)
  }
  return route
}

export function routeLength(route: RoadPoint[]) {
  let total = 0
  for (let i = 1; i < route.length; i++) total += distance(route[i - 1], route[i])
  return total
}

export function stopBeforePlayer(from: RoadPoint, to: RoadPoint, player: RoadPoint) {
  const dx = to.x - from.x
  const dz = to.z - from.z
  const px = from.x - player.x
  const pz = from.z - player.z
  const distanceOutside = px * px + pz * pz - motorcycleStopDistance ** 2
  if (distanceOutside <= 0) return 0
  const lengthSquared = dx * dx + dz * dz
  const dot = px * dx + pz * dz
  const discriminant = dot * dot - lengthSquared * distanceOutside
  if (lengthSquared === 0 || discriminant < 0) return undefined
  const t = (-dot - Math.sqrt(discriminant)) / lengthSquared
  return t >= 0 && t <= 1 ? t : undefined
}
