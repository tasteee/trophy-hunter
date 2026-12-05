import { BufferGeometry, Float32BufferAttribute } from 'three'
import map from './downtown.json'
import { terrainHeight } from './terrain'

type Point = number[]
type Span = { roadId: string; a: Point; b: Point }
type DeckHeight = (x: number, z: number) => number
type DeckPoint = (distance: number, across: number) => [number, number, number]
type Road = typeof map.roads[number]

function smoothstep(t: number) {
  const value = Math.max(0, Math.min(1, t))
  return value * value * (3 - 2 * value)
}

// The elevation grid includes the ground beneath the western crossing.
function highwayGrade(a: Point, b: Point, start: number, end: number,
  riseStart: number, riseEnd: number, blendStart: number, blendEnd: number): DeckHeight {
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const length = Math.hypot(dx, dz)
  return (x, z) => {
    const distance = ((x - a[0]) * dx + (z - a[1]) * dz) / length
    const terrain = terrainHeight(x, z)
    const weight = smoothstep((distance - blendStart) / (riseStart - blendStart))
      * smoothstep((blendEnd - distance) / (blendEnd - riseEnd))
    const grade = start + (end - start) * smoothstep((distance - riseStart) / (riseEnd - riseStart))
    return terrain + Math.max(0, grade - terrain) * weight
  }
}

const westernGrade = highwayGrade([-1815.32, 354.57], [-1863.28, 359.75], 2.56, 2.63, 0, 48, -12, 66)
const westernRoads = new Set(['763007150', '734276283', '734276282', '1026425698', '763007151', '763007152', '763007153', '763007162'])
const highwaySpans = new Set(['734276283', '1026425698'])
const splitSpans = new Set(['172624490', '763007159'])
const eastApproaches = new Set(['763007149', '763007158'])
const westApproaches = new Set(['172624492', '763007157'])
const westMergeRoad = '763007150'
const westMerge = map.roads.find(({ roadId, a }) => roadId === westMergeRoad && a[0] === -1693.72)
const eastSplit = map.roads.find(({ roadId, b }) => roadId === '172624493' && b[0] === -1130.68)
const eastRailLimit = -1172
const parkJunctionWest = -1745.78
// Survey the approaches along the highway and carry that grade across each carriageway.
const splitElevations = [
  [-1725, 2.35], [-1708, 2.59], [-1694, 2.8], [-1670, 3.18], [-1650, 3.77],
  [-1630, 4.68], [-1610, 5.9], [-1535, 10.8], [-1520, 11.15], [-1480, 11.97], [-1430, 12.2],
  [-1400, 12.16], [-1380, 11.62], [-1340, 10.66], [-1290, 9.4],
  [-1240, 8.35], [-1175, 7.05], [-1158, 6.45],
]

const splitNeighbors = new Map<string, Road[]>()
for (const road of map.roads) {
  const { roadId } = road
  if (!splitSpans.has(roadId) && !eastApproaches.has(roadId) && !westApproaches.has(roadId) && roadId !== westMergeRoad) continue
  for (const point of [road.a, road.b]) {
    const key = point.join(',')
    const neighbors = splitNeighbors.get(key) ?? []
    neighbors.push(road)
    splitNeighbors.set(key, neighbors)
  }
}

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
  if (westernRoads.has(roadId)) return westernGrade
  return profiles.get(roadId)
}

export function hasConcreteDeck(roadId: string) {
  return highwaySpans.has(roadId)
}

export function roadSurfaceElevation(road: Road, x: number, z: number) {
  const { a, b, roadId } = road
  const east = Math.max(a[0], b[0])
  const west = Math.min(a[0], b[0])
  const span = splitSpans.has(roadId)
  const approach = eastApproaches.has(roadId)
  const departure = westApproaches.has(roadId)
  const parkShoulder = roadId === westMergeRoad && west >= parkJunctionWest && east <= (westMerge?.a[0] ?? -Infinity)
  if (span || approach || departure || parkShoulder) {
    const hasRails = span || (approach && east <= eastRailLimit) || departure || road === westMerge
    const grade = splitElevation(x)
    if (hasRails) return grade
    const junctionX = approach ? eastSplit?.b[0] : westMerge?.a[0]
    const eastRailEnd = roadId === '763007149' ? -1173.56 : -1176.45
    const parkRailEnd = westMerge?.b[0] ?? west
    const weight = approach
      ? smoothstep(((junctionX ?? east) - x) / ((junctionX ?? east) - eastRailEnd))
      : smoothstep((x - parkJunctionWest) / (parkRailEnd - parkJunctionWest))
    const ground = terrainHeight(x, z)
    return ground + Math.max(0, grade - ground) * weight
  }
  const deck = bridgeProfile(roadId)
  const ground = terrainHeight(x, z)
  return deck ? Math.max(ground, deck(x, z)) : ground
}

function splitElevation(x: number) {
  const index = splitElevations.findIndex(([east]) => east >= x)
  if (index === -1) return splitElevations[splitElevations.length - 1][1]
  if (index === 0) return splitElevations[0][1]
  const [west, westHeight] = splitElevations[index - 1]
  const [east, eastHeight] = splitElevations[index]
  return westHeight + (eastHeight - westHeight) * (x - west) / (east - west)
}

function deckPrism(length: number, left: number, right: number, bottom: number, top: number, point: DeckPoint) {
  const segments = Math.ceil(length / 1.5)
  const positions: number[] = []
  const indices: number[] = [0, 1, 2, 0, 2, 3]
  for (let i = 0; i <= segments; i++) {
    const distance = length * i / segments
    for (const [across, height] of [[left, bottom], [right, bottom], [right, top], [left, top]]) {
      const [x, y, z] = point(distance, across)
      positions.push(x, y + height, z)
    }
    if (i === segments) break
    for (let edge = 0; edge < 4; edge++) {
      const from = i * 4 + edge
      const to = i * 4 + (edge + 1) % 4
      indices.push(from, from + 4, to, to, from + 4, to + 4)
    }
  }
  const end = segments * 4
  indices.push(end, end + 2, end + 1, end, end + 3, end + 2)
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

export function concreteDeck(a: Point, b: Point, width: number, roadOffset: number, deck: DeckHeight, railEnd: number) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  const dx = (b[0] - a[0]) / length
  const dz = (b[1] - a[1]) / length
  return concreteSection(length, width, roadOffset, railEnd, (distance, across) => {
    const x = a[0] + dx * distance - dz * across
    const z = a[1] + dz * distance + dx * across
    return [x, deck(x, z), z]
  })
}

function concreteSection(length: number, width: number, roadOffset: number, railEnd: number, point: DeckPoint, outsideOnly = false) {
  const edge = width / 2
  const slab = deckPrism(length, -edge - 0.22, edge + 0.22, roadOffset - 0.58, roadOffset - 0.04, point)
  const sides = outsideOnly ? [edge] : [-edge, edge]
  const rails = railEnd === 0 ? [] : sides.map((side) => deckPrism(length * railEnd, side - 0.19, side + 0.19,
    roadOffset - 0.09, roadOffset + 0.87, point))
  return { slab, rails }
}

// Adjacent segments meet at the same miter so curved pavement and both rails share a seam.
function miter(road: Road, at: Point, dx: number, dz: number) {
  const neighbor = splitNeighbors.get(at.join(','))?.find((candidate) => candidate !== road)
  if (!neighbor) return 0
  const far = neighbor.a.join(',') === at.join(',') ? neighbor.b : neighbor.a
  const direction = at === road.a ? -1 : 1
  const length = Math.hypot(far[0] - at[0], far[1] - at[1])
  const nx = direction * (far[0] - at[0]) / length
  const nz = direction * (far[1] - at[1]) / length
  return (dz * nx - dx * nz) / (1 + dx * nx + dz * nz)
}

export function splitOverpass(road: Road, roadOffset: number) {
  const { a, b, roadId, width, divided } = road
  const east = Math.max(a[0], b[0])
  const west = Math.min(a[0], b[0])
  const span = splitSpans.has(roadId)
  const approach = eastApproaches.has(roadId)
  const departure = westApproaches.has(roadId)
  const parkShoulder = roadId === westMergeRoad && west >= parkJunctionWest && east <= (westMerge?.a[0] ?? -Infinity)
  if (!span && !approach && !departure && !parkShoulder) return
  const hasRails = span || (approach && east <= eastRailLimit) || departure || road === westMerge
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  const dx = (b[0] - a[0]) / length
  const dz = (b[1] - a[1]) / length
  const junction = approach ? eastSplit : westMerge
  const junctionX = approach ? eastSplit?.b[0] : westMerge?.a[0]
  const mergeAtStart = a[0] === junctionX
  const mergeAtEnd = b[0] === junctionX
  const joinsMerge = divided && (mergeAtStart || mergeAtEnd)
  const startMiter = mergeAtStart ? 0 : miter(road, a, dx, dz)
  const endMiter = mergeAtEnd ? 0 : miter(road, b, dx, dz)
  // Each divided deck meets one half of the shared road. Its outer rail joins
  // the shared shoulder while the median rail ends before the lanes converge.
  let mergeNormal = [0, 0]
  if (joinsMerge && junction) {
    const mergeDx = junction.b[0] - junction.a[0]
    const mergeDz = junction.b[1] - junction.a[1]
    const mergeLength = Math.hypot(mergeDx, mergeDz)
    const side = Math.sign(dx * mergeDx + dz * mergeDz)
    mergeNormal = [-side * mergeDz / mergeLength, side * mergeDx / mergeLength]
  }
  const segments = Math.ceil(length / 1.5)
  const step = length / segments
  const eastRailEnd = roadId === '763007149' ? -1173.56 : -1176.45
  const parkRailEnd = westMerge?.b[0] ?? west
  const point: DeckPoint = (distance, across) => {
    const skew = startMiter * Math.max(0, 1 - distance / step)
      + endMiter * Math.max(0, 1 - (length - distance) / step)
    const mergeWeight = joinsMerge ? (mergeAtStart ? 1 - distance / length : distance / length) : 0
    const mergeOffset = (across + width / 2) * mergeWeight
    const x = a[0] + dx * (distance + skew * across) - dz * across * (1 - mergeWeight) + mergeNormal[0] * mergeOffset
    const z = a[1] + dz * (distance + skew * across) + dx * across * (1 - mergeWeight) + mergeNormal[1] * mergeOffset
    const centerX = a[0] + dx * distance
    const grade = splitElevation(centerX)
    if (hasRails) return [x, grade, z]
    const weight = approach
      ? smoothstep(((junctionX ?? east) - centerX) / ((junctionX ?? east) - eastRailEnd))
      : smoothstep((centerX - parkJunctionWest) / (parkRailEnd - parkJunctionWest))
    const ground = terrainHeight(x, z)
    return [x, ground + Math.max(0, grade - ground) * weight, z]
  }
  function surface(start: number, end: number, half: number, offset: number, center = 0, apron = false) {
    const columns = hasRails || half < 1 ? 1 : 4
    const apronColumns = apron ? 5 : 0
    const positions: number[] = []
    const indices: number[] = []
    const stations = [start]
    for (let row = Math.floor(start / step) + 1; row * step < end; row++) stations.push(row * step)
    stations.push(end)
    for (const [row, distance] of stations.entries()) {
      const before = Math.min(segments - 1, Math.floor(distance / step)) * step
      const t = (distance - before) / step
      for (let column = 0; column <= columns + apronColumns; column++) {
        const laneColumn = column - apronColumns
        const across = center + half * (2 * Math.max(0, laneColumn) / columns - 1)
        if (laneColumn < 0) {
          // Feather the south shoulder into the ground where the park traffic joins.
          const centerX = a[0] + dx * distance
          const fade = smoothstep((centerX - parkJunctionWest) / 7)
            * smoothstep(((westMerge?.a[0] ?? east) - centerX) / 7)
          const fraction = -laneColumn / apronColumns
          const [x, , z] = point(distance, across - (0.01 + 4 * fade) * fraction)
          const [, edgeHeight] = point(distance, across)
          const ground = terrainHeight(x, z)
          positions.push(x, ground + (edgeHeight + offset - ground) * (1 - fraction), z)
        } else {
          const [x, y, z] = point(before, across)
          const [nextX, nextY, nextZ] = point(before + step, across)
          positions.push(x + (nextX - x) * t, y + (nextY - y) * t + offset, z + (nextZ - z) * t)
        }
        if (row === stations.length - 1 || column === columns + apronColumns) continue
        const first = row * (columns + apronColumns + 1) + column
        const next = first + columns + apronColumns + 1
        indices.push(first, first + 1, next, next, first + 1, next + 1)
      }
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    return geometry
  }
  const markings: BufferGeometry[] = []
  if (!divided) markings.push(surface(0, length, 0.075, roadOffset + 0.028))
  for (let start = 0; start + 2.6 <= length; start += 9) {
    for (const center of divided ? [0] : [-3.5, 3.5]) {
      markings.push(surface(start, start + 2.6, 0.055, roadOffset + 0.028, center))
    }
  }
  return {
    pavement: surface(0, length, width / 2, roadOffset, 0, parkShoulder),
    markings,
    concrete: hasRails ? concreteSection(length, width, roadOffset, 1, point, joinsMerge) : undefined,
  }
}
