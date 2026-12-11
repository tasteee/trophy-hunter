// Doors on the hand-built shop fronts. They do not swing; each one is a pair of library leaves standing shut, drawn by
// buildStaticDoors (kit/house-models.ts) when the player is near. The builders register them here as they draw the wall.
import type { StaticDoor } from './kit/house-models'

export const shopDoors: StaticDoor[] = []

/**
 * A double door centred on `centre` (game metres, `centre[1]` the sill). `along` is the unit direction x/z the wall runs and
 * `out` the unit direction x/z it faces. Each leaf is half the opening, hinged at its outer jamb.
 */
export function addDoublePair(centre: [number, number, number], along: [number, number], out: [number, number], width: number,
  height: number, glass = true, seed = 0) {
  const half = width / 2
  for (const sign of [-1, 1]) {
    shopDoors.push({
      position: [centre[0] + along[0] * sign * half, centre[1], centre[2] + along[1] * sign * half],
      dir: [-along[0] * sign, -along[1] * sign], normal: out, width: half, height, glass, seed,
    })
  }
}
