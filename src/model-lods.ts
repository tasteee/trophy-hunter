import lods from './model-lods.json'

/** The files the models library holds for one model: the model itself, then lod-1, then lod-2 (see scripts/build-model-lods.mjs). */
export type ModelLevels = { size: number; levels: string[] }
const table = lods as Record<string, ModelLevels>

/** The full-detail path of a model, whichever level a path names. */
export const baseModel = (path: string) => path.replace(/-lod\d\.glb$/, '.glb')

export function modelLevels(path: string): ModelLevels | undefined {
  return table[baseModel(path)]
}

/**
 * Distances, in multiples of the model's longest side, past which it steps down to lod-1 and lod-2. A model's on-screen
 * height is about (screen height / 2 tan(fov / 2)) * size / distance, so for the game's ~75° view on a 1080p screen
 * 5 sizes away is ~140 px tall and 14 sizes away ~50 px. Small things therefore step down within a few metres and a
 * 25 m tree keeps full detail for over 100 m.
 */
export const LOD1_SIZES = 5
export const LOD2_SIZES = 14

export function switchDistances(size: number): [number, number] {
  return [size * LOD1_SIZES, size * LOD2_SIZES]
}
