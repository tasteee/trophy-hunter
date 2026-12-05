import type { Vector3Tuple } from 'three'
import map from './downtown.json'
import { centralHouseApproach, centralHouseName, centralHousePoint } from './central-avenue-house'
import { dairyQueenEntrance } from './storefronts'
import { frontBedroomShots, middleBedroomShots, type MemoryShot } from './memory-cutscenes'
import { terrainExtents, terrainHeight } from './terrain'

type Block = { position: Vector3Tuple; size: Vector3Tuple }

export const PLAYER_CLEARANCE = 0.82
const [entranceX, entranceZ] = dairyQueenEntrance
const startZ = entranceZ + 9.6
const bikeX = entranceX - 4.1
const bikeZ = entranceZ + 9.2
export const PLAYER_SPAWN: Vector3Tuple = [entranceX, terrainHeight(entranceX, startZ) + PLAYER_CLEARANCE, startZ]
export const BIKE_SPAWN: Vector3Tuple = [bikeX, terrainHeight(bikeX, bikeZ), bikeZ]
export const SPAWN_YAW = 0

export type TravelStop = {
  id: string
  name: string
  detail: string
  x: number
  z: number
  yaw: number
}

export const travelStops: TravelStop[] = [
  { id: 'dairy-queen', name: 'Dairy Queen', detail: 'Central Avenue', x: PLAYER_SPAWN[0], z: PLAYER_SPAWN[2], yaw: SPAWN_YAW },
  { id: 'stripes', name: 'Stripes', detail: 'West Central Avenue', x: -894, z: 11, yaw: Math.PI },
  { id: 'city-park', name: 'Comanche City Park', detail: 'Municipal pool loop', x: -1215.4, z: 620, yaw: Math.PI / 2 },
  { id: 'east-central', name: centralHouseName, detail: 'US 377', x: centralHouseApproach[0], z: centralHouseApproach[1], yaw: 0 },
]
export type Memory = {
  id: string
  title: string
  position: Vector3Tuple
  text: string
  shots?: readonly MemoryShot[]
}

export const MEMORIES: Memory[] = [
  {
    id: 'christmas-lights',
    title: 'Christmas Lights',
    position: [-30, terrainHeight(-30, -5) + 1.2, -5],
    text: 'We took the long way home to see the Christmas lights. I remember asking if we could drive around one more time.',
  },
  {
    id: '1205-the-middle-bedroom',
    title: 'The Middle Bedroom',
    position: centralHousePoint(21.15, 1.15, 10.16),
    shots: middleBedroomShots,
    text: 'I was about ten, sitting on my bed in the middle bedroom. They had taken the phone away while I was talking to Mom. She called the police, and after they left, Dad came into my room. He told me Mom hadn’t wanted my brother or me. Then he slammed the door. I sat there wondering what I’d done wrong and why he’d said that to me.',
  },
  {
    id: '1205-the-front-bedroom',
    title: 'The Window Facing Sonic',
    position: centralHousePoint(16.1, 1.15, 13.78),
    shots: frontBedroomShots,
    text: 'When I was grounded to my bed in the front bedroom, I watched cars come and go at Sonic. Sometimes I listened to Rick Dees’ Top 40 on Tuesdays. I remember hearing “Lose Yourself,” “Die Another Day,” and “Jenny from the Block.” The rest of the time I had the window and whatever I could think up.',
  },
]

const [[west, east], [north, south]] = map.bounds
const width = east - west
const depth = south - north
const centerX = (east + west) / 2
const centerZ = (south + north) / 2
const groundLevel = terrainExtents.lowest - 2
export const flightCeiling = terrainExtents.highest + 500
const barrierHeight = flightCeiling - groundLevel + 4
const boundaryCenter = groundLevel + barrierHeight / 2

export const ground: Block = {
  position: [centerX, groundLevel - 0.3, centerZ], size: [width + 40, 0.6, depth + 40],
}
export const levelBarriers = map.boundary.slice(1).map(([bx, bz], index) => {
  const [ax, az] = map.boundary[index]
  const dx = bx - ax
  const dz = bz - az
  return {
    x: (ax + bx) / 2, y: boundaryCenter, z: (az + bz) / 2,
    // Overlap adjacent segments so diagonal approaches cannot slip through a corner.
    halfLength: Math.hypot(dx, dz) / 2 + 0.5,
    halfHeight: barrierHeight / 2,
    yaw: Math.atan2(-dz, dx),
  }
})
