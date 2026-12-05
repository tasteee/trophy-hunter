import type { Vector3Tuple } from 'three'
import { centralHousePoint } from './central-avenue-house'
import { terrainHeight } from './terrain'

export type SantaRoof = { position: Vector3Tuple, yaw: number }

// OSM house footprints with a clear span for the sleigh and team. Downtown supplies the roof height.
export const flatSantaRoofAnchors: Readonly<Record<string, Vector3Tuple | undefined>> = {
  '1107199987': [92.37, 189.22, Math.PI / 2],
  '1107202856': [1788.5, -74, Math.PI / 2],
  '1107207320': [-10.87, -200.8, 0],
  '1107207321': [4.04, -200.4, 0],
}

function ridge(x: number, z: number, u: number, v: number, height: number): SantaRoof {
  // These houses face east. Their main ridges follow the local u axis.
  return { position: [x + v, terrainHeight(x, z) + 0.08 + height, z - u], yaw: Math.PI }
}

export const modeledSantaRoofs: SantaRoof[] = [
  ridge(-426.1, -805.15, -1.7, 0.08 - 13.8 / 2, 2.77 + 1.3),
  ridge(-430.7, -839.9, 0, 0.1 - 11.6 / 2, 2.7 + 1.31),
  ridge(257.35, -320.4, 0, 0.23 - 10.58 / 2, 2.57 + 1.23),
  { position: centralHousePoint(18, 4.8, 10.8), yaw: Math.PI / 2 },
]
