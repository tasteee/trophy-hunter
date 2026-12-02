import data from './downtown.json'
import { distanceSquared } from './downtown'
import type { GamePalette } from './game-palette'

export type ViewPosition = { x: number; z: number; bearing: number }

export const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
export const headingTicks = Array.from({ length: 24 }, (_, index) => index * 15)
const namedRoads = data.roads.filter(({ name, route }) => name || route)
const landmarks = [
  ...data.buildings.filter((building) => building.landmark),
  ...data.areas.map((area) => ({ center: area.center, landmark: area.name })),
]
const parkRoads = data.roads.filter((road) => road.park)

export function streetLabel(x: number, z: number) {
  let nearest: typeof namedRoads[number] | undefined
  let nearestDistance = Infinity
  let onStreet: typeof namedRoads[number] | undefined
  let onStreetDistance = Infinity
  for (const road of namedRoads) {
    const distance = distanceSquared([x, z], road.a, road.b)
    if (distance < nearestDistance) {
      nearest = road
      nearestDistance = distance
    }
    if (distance <= (road.width / 2 + 0.6) ** 2 && distance < onStreetDistance) {
      onStreet = road
      onStreetDistance = distance
    }
  }

  const label = ({ name, route }: typeof namedRoads[number]) => name && route ? `${name} · ${route}` : name || route
  if (onStreet) return label(onStreet)
  if (x > -43 && x < 69 && z > -77 && z < 31) return 'Courthouse Square'
  if (parkRoads.some(({ a, b }) => distanceSquared([x, z], a, b) <= 23 ** 2)) return 'Comanche City Park'
  if (nearest && nearestDistance <= 45 ** 2) return `Near ${label(nearest)}`
  return 'Comanche'
}

const mapScale = 0.83
export const mapWidth = 248
export const mapHeight = 174

export function drawMinimap(context: CanvasRenderingContext2D, { x, z, bearing }: ViewPosition, palette: GamePalette) {
  const width = mapWidth
  const height = mapHeight
  const localX = (east: number) => (east - x) * mapScale + width / 2
  const localY = (south: number) => (south - z) * mapScale + height / 2
  context.fillStyle = palette.mapBackground
  context.fillRect(0, 0, width, height)

  for (const area of data.areas) {
    context.beginPath()
    for (const ring of area.rings) {
      context.moveTo(localX(ring[0][0]), localY(ring[0][1]))
      for (const [east, south] of ring.slice(1)) context.lineTo(localX(east), localY(south))
      context.closePath()
    }
    context.fillStyle = area.surface === 'pool' ? '#327d98' : '#456451'
    context.fill('evenodd')
  }

  for (const building of data.buildings) {
    if (Math.abs(localX(building.center[0]) - width / 2) > width / 2 + 65 ||
      Math.abs(localY(building.center[1]) - height / 2) > height / 2 + 65) continue
    context.beginPath()
    for (const ring of building.rings) {
      context.moveTo(localX(ring[0][0]), localY(ring[0][1]))
      for (const [east, south] of ring.slice(1)) context.lineTo(localX(east), localY(south))
      context.closePath()
    }
    context.fillStyle = building.landmark ? palette.landmark : palette.mapBuilding
    context.fill('evenodd')
  }

  context.lineCap = 'round'
  context.strokeStyle = '#5499b1'
  context.lineWidth = 4
  context.beginPath()
  for (const { a, b } of data.creeks) {
    context.moveTo(localX(a[0]), localY(a[1]))
    context.lineTo(localX(b[0]), localY(b[1]))
  }
  context.stroke()

  for (const road of data.roads) {
    const ax = localX(road.a[0])
    const ay = localY(road.a[1])
    const bx = localX(road.b[0])
    const by = localY(road.b[1])
    if (Math.max(ax, bx) < -10 || Math.min(ax, bx) > width + 10 ||
      Math.max(ay, by) < -10 || Math.min(ay, by) > height + 10) continue
    context.beginPath()
    context.moveTo(ax, ay)
    context.lineTo(bx, by)
    context.strokeStyle = road.corridor ? palette.amber : road.name ? palette.mapStreet : palette.mapLocalRoad
    context.lineWidth = Math.max(1.2, road.width * mapScale * 0.6)
    context.stroke()
  }

  context.font = `600 11px ${palette.font}`
  context.textBaseline = 'middle'
  context.lineJoin = 'round'
  for (const { center, landmark } of landmarks) {
    const left = localX(center[0])
    const top = localY(center[1]) - 9
    const textWidth = context.measureText(landmark).width
    if (left < 0 || left > width || top < 12 || top > height - 10) continue
    const textX = Math.max(5, Math.min(width - textWidth - 5, left - textWidth / 2))
    context.lineWidth = 3.5
    context.strokeStyle = palette.mapBackground
    context.strokeText(landmark, textX, top)
    context.fillStyle = palette.mapLabel
    context.fillText(landmark, textX, top)
  }

  context.save()
  context.translate(width / 2, height / 2)
  context.rotate(bearing * Math.PI / 180)
  context.beginPath()
  context.moveTo(0, -9)
  context.lineTo(6, 6)
  context.lineTo(0, 3)
  context.lineTo(-6, 6)
  context.closePath()
  context.lineWidth = 2.5
  context.strokeStyle = palette.mapBackground
  context.stroke()
  context.fillStyle = palette.mapPlayer
  context.fill()
  context.restore()
}
