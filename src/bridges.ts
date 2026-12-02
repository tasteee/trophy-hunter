import map from './downtown.json'
import { terrainHeight } from './terrain'

type Point = number[]
type Span = { roadId: string; a: Point; b: Point }

function cross(a: Point, b: Point) {
  return a[0] * b[1] - a[1] * b[0]
}

function creekCrossing(a: Point, b: Point) {
  const road = [b[0] - a[0], b[1] - a[1]]
  for (const creek of map.creeks) {
    const channel = [creek.b[0] - creek.a[0], creek.b[1] - creek.a[1]]
    const delta = [creek.a[0] - a[0], creek.a[1] - a[1]]
    const factor = cross(road, channel)
    if (Math.abs(factor) < 0.00001) continue
    const roadT = cross(delta, channel) / factor
    const creekT = cross(delta, road) / factor
    if (roadT >= 0 && roadT <= 1 && creekT >= 0 && creekT <= 1) return roadT
  }
}

function parkSpans() {
  const spans: Span[] = []
  for (const road of map.roads) {
    if (road.name !== 'Indian Creek Drive' && road.name !== 'Comanche Trails Road') continue
    const { a, b, roadId } = road
    const t = creekCrossing(a, b)
    if (t === undefined) continue
    const dx = b[0] - a[0]
    const dz = b[1] - a[1]
    const length = Math.hypot(dx, dz)
    const reach = 16 / length
    const at = (fraction: number) => [a[0] + dx * fraction, a[1] + dz * fraction]
    spans.push({ roadId, a: at(t - reach), b: at(t + reach) })
  }
  return spans
}

function profile({ a, b }: Span) {
  const ax = a[0]
  const az = a[1]
  const dx = b[0] - ax
  const dz = b[1] - az
  const length = Math.hypot(dx, dz)
  const start = terrainHeight(ax, az)
  const end = terrainHeight(b[0], b[1])

  return (x: number, z: number) => {
    const t = ((x - ax) * dx + (z - az) * dz) / (length * length)
    const across = Math.abs((x - ax) * dz - (z - az) * dx) / length
    const terrain = terrainHeight(x, z)
    if (across > 13 || t <= 0 || t >= 1) return terrain
    // Meet the existing grade at both ends and let the deck cross over the bank.
    const blend = Math.min(1, t * length / 3, (1 - t) * length / 3)
    const deck = start + (end - start) * t
    return terrain + Math.max(0, deck - terrain) * blend
  }
}

const profiles = new Map([...map.bridgeWays, ...parkSpans()].map(span => [span.roadId, profile(span)]))

export function bridgeProfile(roadId: string) {
  return profiles.get(roadId)
}
