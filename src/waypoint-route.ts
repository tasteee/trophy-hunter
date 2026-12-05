import data from './downtown.json'
import { isCourthouseServiceRoad } from './courthouse-square'

export type RoadRecord = typeof data.roads[number]
export type Waypoint = { x: number; z: number }
export type RoutePoint = { x: number; z: number }
export type RouteSegment = {
  from: RoutePoint
  to: RoutePoint
  road: RoadRecord
  length: number
}
export type WaypointRoute = {
  start: RoutePoint
  end: RoutePoint
  points: RoutePoint[]
  segments: RouteSegment[]
  length: number
}

type GraphEdge = {
  aKey: string
  bKey: string
  a: RoutePoint
  b: RoutePoint
  dx: number
  dz: number
  length: number
  road: RoadRecord
}

type RoadSnap = {
  edge: GraphEdge
  point: RoutePoint
  distSq: number
}

const keyOf = (x: number, z: number) => `${x},${z}`
const dist = (a: RoutePoint, b: RoutePoint) => Math.hypot(b.x - a.x, b.z - a.z)

const allEdges: GraphEdge[] = []
const rawAdj = new Map<string, GraphEdge[]>()

for (const road of data.roads) {
  if (!road.playable || isCourthouseServiceRoad(road.roadId)) continue
  const [ax, az] = road.a
  const [bx, bz] = road.b
  const length = Math.hypot(bx - ax, bz - az)
  if (length < 1e-4) continue
  const aKey = keyOf(ax, az)
  const bKey = keyOf(bx, bz)
  const edge: GraphEdge = {
    aKey,
    bKey,
    a: { x: ax, z: az },
    b: { x: bx, z: bz },
    dx: (bx - ax) / length,
    dz: (bz - az) / length,
    length,
    road,
  }
  allEdges.push(edge)
  const listA = rawAdj.get(aKey)
  if (listA) listA.push(edge)
  else rawAdj.set(aKey, [edge])
  const listB = rawAdj.get(bKey)
  if (listB) listB.push(edge)
  else rawAdj.set(bKey, [edge])
}

// Keep the main connected road component so any two points on the map always connect.
const mainNodes = (() => {
  const visited = new Set<string>()
  let largest = new Set<string>()
  for (const node of rawAdj.keys()) {
    if (visited.has(node)) continue
    const component = new Set<string>([node])
    const stack = [node]
    visited.add(node)
    while (stack.length > 0) {
      const current = stack.pop()!
      for (const edge of rawAdj.get(current) ?? []) {
        const next = edge.aKey === current ? edge.bKey : edge.aKey
        if (!visited.has(next)) {
          visited.add(next)
          component.add(next)
          stack.push(next)
        }
      }
    }
    if (component.size > largest.size) largest = component
  }
  return largest
})()

const roadEdges = allEdges.filter((edge) => mainNodes.has(edge.aKey) && mainNodes.has(edge.bKey))
const adjacency = new Map<string, GraphEdge[]>()
for (const edge of roadEdges) {
  const listA = adjacency.get(edge.aKey)
  if (listA) listA.push(edge)
  else adjacency.set(edge.aKey, [edge])
  const listB = adjacency.get(edge.bKey)
  if (listB) listB.push(edge)
  else adjacency.set(edge.bKey, [edge])
}

function snapToRoad(target: RoutePoint): RoadSnap | undefined {
  let best: RoadSnap | undefined
  for (const edge of roadEdges) {
    const along = Math.max(0, Math.min(edge.length, (target.x - edge.a.x) * edge.dx + (target.z - edge.a.z) * edge.dz))
    const px = edge.a.x + edge.dx * along
    const pz = edge.a.z + edge.dz * along
    const dx = px - target.x
    const dz = pz - target.z
    const distSq = dx * dx + dz * dz
    if (!best || distSq < best.distSq) {
      best = { edge, point: { x: px, z: pz }, distSq }
    }
  }
  return best
}

type HeapEntry = { key: string; g: number; f: number }

class MinHeap {
  private items: HeapEntry[] = []

  get size() {
    return this.items.length
  }

  push(entry: HeapEntry) {
    const items = this.items
    items.push(entry)
    let index = items.length - 1
    while (index > 0) {
      const parent = (index - 1) >> 1
      if (items[parent].f <= items[index].f) break
      const swap = items[parent]
      items[parent] = items[index]
      items[index] = swap
      index = parent
    }
  }

  pop(): HeapEntry | undefined {
    const items = this.items
    if (items.length === 0) return undefined
    const top = items[0]
    const last = items.pop()!
    if (items.length > 0) {
      items[0] = last
      let index = 0
      const length = items.length
      while (true) {
        const left = index * 2 + 1
        const right = left + 1
        let smallest = index
        if (left < length && items[left].f < items[smallest].f) smallest = left
        if (right < length && items[right].f < items[smallest].f) smallest = right
        if (smallest === index) break
        const swap = items[index]
        items[index] = items[smallest]
        items[smallest] = swap
        index = smallest
      }
    }
    return top
  }
}

export function findRoadRoute(from: RoutePoint, to: RoutePoint): WaypointRoute | undefined {
  const startSnap = snapToRoad(from)
  const endSnap = snapToRoad(to)
  if (!startSnap || !endSnap) return undefined

  if (startSnap.edge === endSnap.edge) {
    const length = dist(startSnap.point, endSnap.point)
    const segments: RouteSegment[] = length > 1e-4
      ? [{ from: startSnap.point, to: endSnap.point, road: startSnap.edge.road, length }]
      : []
    const points = segments.length ? [startSnap.point, endSnap.point] : [startSnap.point]
    return { start: startSnap.point, end: endSnap.point, points, segments, length }
  }

  const startKey = '__start__'
  const endKey = '__end__'
  const coords = new Map<string, RoutePoint>([
    [startKey, startSnap.point],
    [endKey, endSnap.point],
  ])
  const gScore = new Map<string, number>([[startKey, 0]])
  const cameFrom = new Map<string, { prevKey: string; road: RoadRecord }>()
  const closed = new Set<string>()
  const open = new MinHeap()
  open.push({ key: startKey, g: 0, f: dist(startSnap.point, endSnap.point) })

  const relax = (fromKey: string, toKey: string, toPoint: RoutePoint, edgeCost: number, baseG: number, road: RoadRecord) => {
    const nextG = baseG + edgeCost
    if (nextG < (gScore.get(toKey) ?? Infinity)) {
      gScore.set(toKey, nextG)
      cameFrom.set(toKey, { prevKey: fromKey, road })
      coords.set(toKey, toPoint)
      open.push({ key: toKey, g: nextG, f: nextG + dist(toPoint, endSnap.point) })
    }
  }

  while (open.size > 0) {
    const current = open.pop()!
    if (closed.has(current.key)) continue
    closed.add(current.key)
    if (current.key === endKey) break

    if (current.key === startKey) {
      relax(startKey, startSnap.edge.aKey, startSnap.edge.a, dist(startSnap.point, startSnap.edge.a), 0, startSnap.edge.road)
      relax(startKey, startSnap.edge.bKey, startSnap.edge.b, dist(startSnap.point, startSnap.edge.b), 0, startSnap.edge.road)
      continue
    }

    if (current.key === endSnap.edge.aKey) {
      relax(current.key, endKey, endSnap.point, dist(endSnap.edge.a, endSnap.point), current.g, endSnap.edge.road)
    }
    if (current.key === endSnap.edge.bKey) {
      relax(current.key, endKey, endSnap.point, dist(endSnap.edge.b, endSnap.point), current.g, endSnap.edge.road)
    }

    for (const edge of adjacency.get(current.key) ?? []) {
      const nextKey = edge.aKey === current.key ? edge.bKey : edge.aKey
      const nextPoint = edge.aKey === current.key ? edge.b : edge.a
      relax(current.key, nextKey, nextPoint, edge.length, current.g, edge.road)
    }
  }

  if (!cameFrom.has(endKey)) return undefined

  const reversedSegments: RouteSegment[] = []
  let cursor = endKey
  while (cursor !== startKey) {
    const step = cameFrom.get(cursor)
    if (!step) break
    const fromPt = coords.get(step.prevKey)!
    const toPt = coords.get(cursor)!
    const segLen = dist(fromPt, toPt)
    if (segLen > 1e-4) {
      reversedSegments.push({ from: fromPt, to: toPt, road: step.road, length: segLen })
    }
    cursor = step.prevKey
  }

  const segments = reversedSegments.reverse()
  const points: RoutePoint[] = [startSnap.point]
  let totalLength = 0
  for (const segment of segments) {
    points.push(segment.to)
    totalLength += segment.length
  }

  return { start: startSnap.point, end: endSnap.point, points, segments, length: totalLength }
}
