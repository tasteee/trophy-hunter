import type Rapier from '@dimforge/rapier3d-compat'
import { terrainHeight } from './terrain'
import type { PickupValidator } from './pickup-distribution'

export function createPickupValidator(
  world: Rapier.World,
  rapier: typeof Rapier,
  pavementHeight: (x: number, z: number, restingY: number) => number,
  player?: Rapier.Collider,
): PickupValidator {
  const down = { x: 0, y: -1, z: 0 }
  const rotation = { x: 0, y: 0, z: 0, w: 1 }
  const standingRoom = new rapier.Capsule(0.38, 0.29)
  const probe = new rapier.Cuboid(0.38, 0.55, 0.38)
  const flags = rapier.QueryFilterFlags.EXCLUDE_SENSORS

  function floorAt(x: number, z: number) {
    const naturalY = terrainHeight(x, z)
    const expectedY = pavementHeight(x, z, naturalY)
    const ray = new rapier.Ray({ x, y: expectedY + 0.5, z }, down)
    const hit = world.castRayAndGetNormal(ray, 1.15, true, flags, undefined, player)
    if (!hit || hit.normal.y < 0.63) return undefined
    return Math.max(expectedY, expectedY + 0.5 - hit.timeOfImpact)
  }

  return (point, approach) => {
    const groundY = floorAt(point.x, point.z)
    if (groundY === undefined) return 'no walkable floor'
    if (world.intersectionWithShape({ ...point, y: groundY + 0.91 }, rotation, probe, flags, undefined, player)) {
      return 'blocked pickup volume'
    }
    const dx = point.x - approach.x
    const dz = point.z - approach.z
    const length = Math.hypot(dx, dz)
    const steps = Math.max(1, Math.ceil(length / 1.2))
    let lastFloor = floorAt(approach.x, approach.z)
    if (lastFloor === undefined) return 'no walkable approach'

    for (let step = 1; step <= steps; step++) {
      const x = approach.x + dx * step / steps
      const z = approach.z + dz * step / steps
      const floor = step === steps ? groundY : floorAt(x, z)
      if (floor === undefined || Math.abs(floor - lastFloor) > 0.32) return 'steep or broken approach'
      const stepX = dx / steps
      const stepZ = dz / steps
      const hit = world.castShape(
        { x: x - stepX, y: Math.max(lastFloor, floor) + 0.81, z: z - stepZ },
        rotation, { x: stepX, y: 0, z: stepZ }, standingRoom, 0, 1, true, flags, undefined, player,
      )
      if (hit) return 'obstructed approach'
      lastFloor = floor
    }
    return groundY
  }
}
