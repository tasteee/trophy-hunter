import { terrainHeight } from './terrain'
import { createVoxelAssemblies, textSign } from './voxel-storefront'

export function buildParkEntrance() {
  // On the far shoulder of the park road at Comanche Trails Road.
  const x = -1542.3
  const z = 397.45
  const scene = createVoxelAssemblies()
  const yaw = -0.30
  const sin = Math.sin(yaw)
  const cos = Math.cos(yaw)
  const y = terrainHeight(x, z)
  for (const offset of [-1.57, 1.57]) {
    const postX = x + offset * cos
    const postZ = z - offset * sin
    const base = terrainHeight(postX, postZ)
    scene.box([postX, base + 1.15, postZ], [0.21, 2.3, 0.21], '#655745', true, yaw)
  }
  scene.box([x, y + 1.65, z], [3.45, 1.01, 0.17], '#786951', true, yaw)
  textSign(scene, [x + 0.09 * sin, y + 1.73, z + 0.09 * cos], [3.21, 0.59], yaw,
    'COMANCHE CITY PARK', '#eee1bb', '#485b46')
  textSign(scene, [x + 0.09 * sin, y + 1.31, z + 0.09 * cos], [1.06, 0.23], yaw, '→', '#eee1bb')
  const assembly = scene.finish()
  assembly.root.name = 'Comanche City Park entrance'
  return { center: [x, z], ...assembly }
}
