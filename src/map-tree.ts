import { terrainHeight } from './terrain'
import type { VoxelAssembly } from './voxel-storefront'

export function mapTree(scene: VoxelAssembly, x: number, z: number, size: number, leafy: boolean, yaw: number) {
  scene.trees.push({ x, z, size, leafy, yaw })
  // Keep the existing authored trunk collider at the model's pivot.
  const trunkWidth = 0.48 * size
  scene.solid([x, terrainHeight(x, z) + 0.83 * size, z], [trunkWidth, 1.85 * size, trunkWidth], yaw)
}
