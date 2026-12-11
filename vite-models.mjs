// Serve the sibling library in dev and preview and bundle the game's model selection for static builds.
// MODELS_DIR selects a local checkout. VITE_MODELS_URL selects an independently hosted library.
import { createReadStream, existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { extname, join, normalize, resolve } from 'node:path'

const modelsDir = resolve(process.env.MODELS_DIR ?? '../models')
const types = { '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.json': 'application/json' }

function handler(request, response, next) {
  if (!request.url?.startsWith('/models/')) return next()
  const path = normalize(decodeURIComponent(request.url.slice('/models/'.length).split('?')[0]))
  const file = join(modelsDir, path)
  if (!file.startsWith(modelsDir) || path.split(/[\/]/).includes('node_modules') || !types[extname(file)]) return next()
  try { if (!statSync(file).isFile()) return next() } catch { return next() }
  response.setHeader('Content-Type', types[extname(file)])
  createReadStream(file).pipe(response)
}

export function serveModels() {
  let externalLibrary = false
  return {
    name: 'serve-models',
    configResolved(config) { externalLibrary = Boolean(config.env.VITE_MODELS_URL) },
    configureServer(server) { server.middlewares.use(handler) },
    configurePreviewServer(server) { server.middlewares.use(handler) },
    generateBundle() {
      if (externalLibrary) return
      // A static deployment has no model middleware. Include the GLBs this game can select.
      const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'))
      const outdoor = read('./src/world-model-catalog.json')
      const decor = read('./src/kit/decor-library.json')
      const paths = new Set([
        ...Object.values(outdoor.assets).map(({ model }) => model),
        ...decor.models.map(({ model }) => model),
      ])
      // The lod-1 and lod-2 files that src/model-lods.ts swaps in by distance.
      for (const { levels } of Object.values(read('./src/model-lods.json'))) for (const model of levels) paths.add(model)
      const overrides = new URL('./src/building-overrides/', import.meta.url)
      for (const file of existsSync(overrides) ? readdirSync(overrides) : []) {
        if (!file.endsWith('.house.json')) continue
        const override = read('./src/building-overrides/' + file)
        for (const part of override.parts ?? [override]) {
          for (const { model } of part.bundle?.props ?? []) paths.add(model)
        }
      }
      // The grass ground kit, placed by src/grass-tufts.ts and src/ground-shading.ts.
      const grass = join(modelsDir, 'grass-ground-kit')
      for (const file of existsSync(grass) ? readdirSync(grass) : []) {
        if (file.endsWith('.glb') || file === 'grass-turf-albedo.png') paths.add('grass-ground-kit/' + file)
      }
      // Door leaves are listed in src/kit/house-models.ts rather than any catalog, so include the whole folder.
      const doors = join(modelsDir, 'door-leaves')
      for (const file of existsSync(doors) ? readdirSync(doors) : []) {
        if (file.endsWith('.glb')) paths.add('door-leaves/' + file)
      }
      for (const model of paths) {
        this.emitFile({ type: 'asset', fileName: 'models/' + model, source: readFileSync(join(modelsDir, model)) })
      }
    },
  }
}
