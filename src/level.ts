import type { Vector3Tuple } from 'three'
import { downtownBounds } from './downtown'
import { terrainExtents, terrainHeight } from './terrain'

type Block = { position: Vector3Tuple; size: Vector3Tuple }

export const PLAYER_CLEARANCE = 0.82
export const PLAYER_SPAWN: Vector3Tuple = [-29, terrainHeight(-29, 23) + PLAYER_CLEARANCE, 23]
export const BIKE_SPAWN: Vector3Tuple = [-26, terrainHeight(-26, 27.6), 27.6]
export const SPAWN_YAW = -Math.PI / 2
export const MEMORY = {
  id: 'christmas-lights',
  title: 'Christmas Lights',
  position: [-30, terrainHeight(-30, -5) + 1.2, -5] as Vector3Tuple,
  text: 'We took the long way home to see the Christmas lights. I remember asking if we could drive around one more time.',
}

const [[west, east], [north, south]] = downtownBounds
const width = east - west
const depth = south - north
const centerX = (east + west) / 2
const centerZ = (south + north) / 2
const groundLevel = terrainExtents.lowest - 2
const barrierHeight = terrainExtents.highest - groundLevel + 12
const boundaryCenter = groundLevel + barrierHeight / 2

export const ground: Block = {
  position: [centerX, groundLevel - 0.3, centerZ], size: [width + 40, 0.6, depth + 40],
}
export const levelBarriers: Block[] = [
  { position: [west, boundaryCenter, centerZ], size: [1, barrierHeight, depth + 2] },
  { position: [east, boundaryCenter, centerZ], size: [1, barrierHeight, depth + 2] },
  { position: [centerX, boundaryCenter, north], size: [width + 2, barrierHeight, 1] },
  { position: [centerX, boundaryCenter, south], size: [width + 2, barrierHeight, 1] },
]
