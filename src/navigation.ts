import data from './downtown.json'
import { baseballParkingOutline } from './baseball-parking'
import { centralHouseCenter, centralHouseName, centralHouseRings, isCentralHouse } from './central-avenue-house'
import { poolMapCenter, poolRings } from './city-pool-layout'
import { courthouseParkingSections, isCourthouseServiceRoad } from './courthouse-square'
import { distanceSquared } from './downtown'
import type { GamePalette } from './game-palette'
import type { EnemyMapMarker } from './enemy-system'
import type { Waypoint, WaypointRoute } from './waypoint-route'

export type ViewPosition = { x: number; z: number; bearing: number }

export function formatDistance(meters: number) {
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} km`
  return `${Math.max(1, Math.round(meters))} m`
}

export const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
export const headingTicks = Array.from({ length: 24 }, (_, index) => index * 15)
const namedRoads = data.roads.filter(({ name, route }) => name || route)
const mapBuildings = data.buildings.map((building) => isCentralHouse(building.center) ?
  { center: centralHouseCenter, rings: centralHouseRings, landmark: centralHouseName } : building)
const mapAreas = data.areas.map((area) => area.surface === 'pool' ?
  { ...area, center: poolMapCenter, rings: poolRings } : area)
const landmarks = [
  ...mapBuildings.filter((building) => building.landmark),
  ...mapAreas.map((area) => ({ center: area.center, landmark: area.name })),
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

export const mapWidth = 248
export const mapHeight = 174

export type MapView = { x: number; z: number; width: number; height: number; mapScale: number }

export function drawMinimap(
  context: CanvasRenderingContext2D,
  position: ViewPosition,
  palette: GamePalette,
  waypoint?: Waypoint,
  waypointRoute?: WaypointRoute,
  enemies?: readonly EnemyMapMarker[],
) {
  drawStreetMap(context, { ...position, width: mapWidth, height: mapHeight, mapScale: 0.83 }, position, palette, false, waypoint, waypointRoute, enemies)
}

export function drawStreetMap(
  context: CanvasRenderingContext2D, { x, z, width, height, mapScale }: MapView,
  position: ViewPosition, palette: GamePalette, overview = false,
  waypoint?: Waypoint, waypointRoute?: WaypointRoute,
  enemies?: readonly EnemyMapMarker[],
) {
  const localX = (east: number) => (east - x) * mapScale + width / 2
  const localY = (south: number) => (south - z) * mapScale + height / 2
  context.fillStyle = palette.mapBackground
  context.fillRect(0, 0, width, height)

  if (overview) {
    const step = mapScale < 0.4 ? 500 : 100
    const spacing = step * mapScale
    context.beginPath()
    for (let left = localX(0) % spacing; left < width; left += spacing) {
      context.moveTo(left, 0)
      context.lineTo(left, height)
    }
    for (let top = localY(0) % spacing; top < height; top += spacing) {
      context.moveTo(0, top)
      context.lineTo(width, top)
    }
    context.save()
    context.globalAlpha = 0.24
    context.strokeStyle = palette.mapLocalRoad
    context.lineWidth = 1
    context.stroke()
    context.restore()
  }

  context.beginPath()
  for (const section of [...courthouseParkingSections, baseballParkingOutline]) {
    context.moveTo(localX(section[0][0]), localY(section[0][1]))
    for (const [east, south] of section.slice(1)) context.lineTo(localX(east), localY(south))
    context.closePath()
  }
  context.save()
  context.globalAlpha = 0.5
  context.fillStyle = palette.mapLocalRoad
  context.fill()
  context.restore()

  for (const area of mapAreas) {
    context.beginPath()
    for (const ring of area.rings) {
      context.moveTo(localX(ring[0][0]), localY(ring[0][1]))
      for (const [east, south] of ring.slice(1)) context.lineTo(localX(east), localY(south))
      context.closePath()
    }
    context.fillStyle = area.surface === 'pool' ? '#327d98' : '#456451'
    context.fill('evenodd')
  }

  for (const building of mapBuildings) {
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
  context.lineWidth = overview ? Math.max(1.5, 4 * mapScale) : 4
  context.beginPath()
  for (const { a, b } of data.creeks) {
    context.moveTo(localX(a[0]), localY(a[1]))
    context.lineTo(localX(b[0]), localY(b[1]))
  }
  context.stroke()

  for (const road of data.roads) {
    if (isCourthouseServiceRoad(road.roadId)) continue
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
    context.lineWidth = Math.max(overview && !road.corridor ? 0.75 : 1.2, road.width * mapScale * 0.6)
    context.stroke()
  }

  context.save()
  context.beginPath()
  const [[firstX, firstZ], ...edges] = data.boundary
  context.moveTo(localX(firstX), localY(firstZ))
  for (const [edgeX, edgeZ] of edges) context.lineTo(localX(edgeX), localY(edgeZ))
  context.strokeStyle = palette.mapLabel
  context.globalAlpha = 0.65
  context.lineWidth = 1.5
  context.setLineDash([4, 4])
  context.stroke()
  context.restore()

  if (waypointRoute && waypointRoute.points.length >= 2) {
    context.save()
    context.lineCap = 'round'
    context.lineJoin = 'round'
    context.beginPath()
    context.moveTo(localX(waypointRoute.points[0].x), localY(waypointRoute.points[0].z))
    for (let i = 1; i < waypointRoute.points.length; i++) {
      context.lineTo(localX(waypointRoute.points[i].x), localY(waypointRoute.points[i].z))
    }
    context.strokeStyle = palette.waypoint
    context.globalAlpha = 0.28
    context.lineWidth = overview ? Math.max(5.5, 7 * mapScale) : 7
    context.stroke()

    context.globalAlpha = 0.95
    context.lineWidth = overview ? Math.max(2.2, 3 * mapScale) : 2.6
    context.stroke()

    if (waypoint && Math.hypot(waypoint.x - waypointRoute.end.x, waypoint.z - waypointRoute.end.z) > 4) {
      context.beginPath()
      context.moveTo(localX(waypointRoute.end.x), localY(waypointRoute.end.z))
      context.lineTo(localX(waypoint.x), localY(waypoint.z))
      context.setLineDash([4, 4])
      context.globalAlpha = 0.72
      context.lineWidth = 1.5
      context.stroke()
    }
    context.restore()
  }

  if (waypoint && !overview) {
    const wx = localX(waypoint.x)
    const wy = localY(waypoint.z)
    const margin = 9
    const inside = wx >= margin && wx <= width - margin && wy >= margin && wy <= height - margin
    context.save()
    if (inside) {
      context.translate(wx, wy)
      context.beginPath()
      context.arc(0, 0, 7, 0, Math.PI * 2)
      context.fillStyle = palette.waypoint
      context.globalAlpha = 0.25
      context.fill()
      context.globalAlpha = 1
      context.rotate(Math.PI / 4)
      context.fillStyle = palette.waypoint
      context.strokeStyle = palette.mapBackground
      context.lineWidth = 2
      context.strokeRect(-4, -4, 8, 8)
      context.fillRect(-4, -4, 8, 8)
    } else {
      const dx = wx - width / 2
      const dy = wy - height / 2
      const scaleX = dx !== 0 ? (width / 2 - margin) / Math.abs(dx) : Infinity
      const scaleY = dy !== 0 ? (height / 2 - margin) / Math.abs(dy) : Infinity
      const clampScale = Math.min(scaleX, scaleY)
      const edgeX = width / 2 + dx * clampScale
      const edgeY = height / 2 + dy * clampScale
      context.translate(edgeX, edgeY)
      context.rotate(Math.atan2(dy, dx) + Math.PI / 2)
      context.beginPath()
      context.moveTo(0, -5.5)
      context.lineTo(4.5, 4)
      context.lineTo(-4.5, 4)
      context.closePath()
      context.strokeStyle = palette.mapBackground
      context.lineWidth = 2
      context.stroke()
      context.fillStyle = palette.waypoint
      context.fill()
    }
    context.restore()
  }

  context.font = `600 11px ${palette.font}`
  context.textBaseline = 'middle'
  context.lineJoin = 'round'
  for (const { center, landmark } of overview && mapScale < 0.51 ? [] : landmarks) {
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

  if (enemies && enemies.length > 0) {
    context.save()
    for (const enemy of enemies) {
      const ex = localX(enemy.x)
      const ey = localY(enemy.z)
      if (ex < -8 || ex > width + 8 || ey < -8 || ey > height + 8) continue
      const radius = overview ? (enemy.engaged ? 4.2 : 3.3) : (enemy.engaged ? 4.6 : 3.6)
      if (enemy.engaged) {
        context.beginPath()
        context.arc(ex, ey, radius + 3.2, 0, Math.PI * 2)
        context.fillStyle = 'rgba(255, 59, 48, 0.32)'
        context.fill()
      }
      context.beginPath()
      context.arc(ex, ey, radius, 0, Math.PI * 2)
      context.fillStyle = enemy.engaged ? '#ff3b30' : '#e03535'
      context.strokeStyle = palette.mapBackground
      context.lineWidth = 1.6
      context.fill()
      context.stroke()
    }
    context.restore()
  }

  context.save()
  context.translate(localX(position.x), localY(position.z))
  context.rotate(position.bearing * Math.PI / 180)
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
