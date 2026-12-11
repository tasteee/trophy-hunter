// Writes src/model-lods.json: for every model this game can place, the LOD files the models library has for it and its
// size. `node scripts/build-model-lods.mjs [models dir]` (MODELS_DIR also works).
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const game = resolve(import.meta.dirname, '..')
const models = resolve(process.argv[2] ?? process.env.MODELS_DIR ?? resolve(game, '../models'))
const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
const byModel = new Map(read(resolve(models, 'catalog.json')).assets.map((asset) => [asset.model, asset]))
const base = (path) => path.replace(/-lod\d\.glb$/, '.glb')

const used = new Set()
for (const { model } of Object.values(read(resolve(game, 'src/world-model-catalog.json')).assets)) used.add(base(model))
for (const { model } of read(resolve(game, 'src/kit/decor-library.json')).models) used.add(base(model))
const cars = read(resolve(game, 'src/library-cars.json'))
for (const { model } of [...cars.car, ...cars.pickup]) used.add(base(model))

const out = {}
for (const path of [...used].sort()) {
  const asset = byModel.get(path)
  if (!asset?.lods?.length) continue
  const { width, height, depth } = asset.dimensions
  out[path] = {
    size: Math.round(Math.max(width, height, depth) * 100) / 100,
    levels: [path, ...asset.lods.sort((a, b) => a.level - b.level).map(({ model }) => model)],
  }
}
writeFileSync(resolve(game, 'src/model-lods.json'), JSON.stringify(out) + '\n')
console.log(`${Object.keys(out).length} of ${used.size} placeable models have LODs`)
