import map from './downtown.json'
import { eastEastCentralModels } from './east-central-east'
import { westEastCentralModels } from './east-central-west'
import { neighborhoodHouseModels } from './neighborhood-houses'
import { createVoxelAssemblies } from './voxel-storefront'
import type { VoxelAssembly } from './voxel-storefront'
import { westCentralModels } from './west-central-storefronts'

const models = new Map<string, readonly [(scene: VoxelAssembly) => void, string?]>([
  ...westEastCentralModels,
  ...eastEastCentralModels,
  ...westCentralModels,
  ...neighborhoodHouseModels,
].map(([id, model, name]) => [id, [model, name]]))

export const hasReferenceBuilding = (id: string) => models.has(id) || id === '734276191'

export function buildReferenceBuildings() {
  return map.buildings.flatMap(({ buildingId, center, landmark }) => {
    const entry = models.get(buildingId)
    if (!entry) return []
    const [model, name] = entry
    const scene = createVoxelAssemblies()
    model(scene)
    const assembly = scene.finish()
    assembly.root.name = name || landmark || buildingId
    return [{ center, ...assembly }]
  })
}
