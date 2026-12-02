import type { KinematicCharacterController } from '@dimforge/rapier3d-compat'
import type { Vector3 } from 'three'

export function findWallImpact(controller: KinematicCharacterController, movement: Vector3, minimumApproach = 0.0001) {
  for (let index = 0; index < controller.numComputedCollisions(); index++) {
    const collision = controller.computedCollision(index)
    if (!collision) continue
    const normal = collision.normal1
    const approach = -(movement.x * normal.x + movement.z * normal.z)
    if (Math.abs(normal.y) < 0.45 && approach >= minimumApproach) return collision
  }
}

export function launchRider(velocity: Vector3, movement: Vector3, normal: { x: number; z: number }, dt: number) {
  const speed = movement.length() / dt
  const horizontalNormalLength = Math.hypot(normal.x, normal.z)
  const x = normal.x / horizontalNormalLength
  const z = normal.z / horizontalNormalLength
  const approach = -(movement.x * x + movement.z * z)
  // Keep movement along the wall and rebound away from the surface.
  velocity.set(movement.x + 1.35 * approach * x, 0, movement.z + 1.35 * approach * z)
  velocity.setLength(Math.min(14, speed * 0.29))
  return Math.min(4.2, 1.65 + speed * 0.065)
}
