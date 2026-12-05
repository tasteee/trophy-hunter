import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const game = resolve(import.meta.dirname, '..')
const models = resolve(process.argv[2] ?? process.env.MODELS_DIR ?? resolve(game, '../models'))
const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
const write = (name, data) => writeFileSync(resolve(game, 'src', name), JSON.stringify(data) + '\n')
const catalog = new Map(read(resolve(models, 'catalog.json')).assets.map((asset) => [asset.slug, asset]))
const palettes = {
  canopy: [
    'oak-young-a-green', 'oak-mature-b-green', 'oak-mature-a-winter', 'oak-mature-d-autumn',
    'elm-young-a-winter', 'elm-young-b-autumn', 'elm-mature-a-green',
    'sycamore-young-a-winter', 'sycamore-mature-a-autumn', 'sycamore-young-b-green',
    'maple-young-a-winter', 'maple-young-c-autumn', 'gnarled-dead-oak-mature-a',
  ],
  yardTree: [
    'oak-sapling-a-green', 'oak-sapling-b-autumn', 'elm-sapling-a-winter',
    'magnolia-young-a-green', 'magnolia-sapling-a-green', 'dogwood-young-a-autumn',
    'dogwood-sapling-b-green', 'peach-young-a-winter', 'fig-young-a-green',
  ],
  creekTree: [
    'willow-young-a-green', 'willow-young-b-winter', 'willow-mature-a-green',
    'swamp-cypress-young-a', 'swamp-cypress-young-b', 'swamp-cypress-mature-a',
    'sycamore-young-a-winter',
  ],
  bareTree: ['oak-mature-a-winter', 'elm-young-a-winter', 'sycamore-young-a-winter', 'maple-young-a-winter'],
  shrub: [
    'boxwood-ball-small', 'boxwood-ball-medium', 'boxwood-cone-small', 'boxwood-cube-small',
    'hydrangea-small-a', 'hydrangea-medium-b', 'rose-small-b', 'agave-small-a-green',
    'prickly-pear-small-a-green',
  ],
  flower: [
    'rose-small-a-bloom', 'rose-small-b-bloom', 'rose-medium-a-bloom',
    'hydrangea-small-a-bloom', 'hydrangea-small-b-bloom', 'hydrangea-medium-a-bloom',
  ],
}
const fixtures = [
  'streetlight-cobra-single', 'streetlight-cobra-short', 'streetlight-downtown',
  'streetlight-downtown-double', 'traffic-signal-horizontal', 'road-sign-stop',
  'road-sign-speed-limit-25', 'road-sign-speed-limit-30', 'street-furniture-mailbox-residential',
]
const assets = Object.fromEntries([...new Set([...Object.values(palettes).flat(), ...fixtures])].map((slug) => {
  const asset = catalog.get(slug)
  if (!asset) throw new Error(`Missing model from the catalog: ${slug}`)
  const { width, depth, height } = asset.dimensions
  const model = fixtures.includes(slug) ? asset.model : asset.lods?.at(-1)?.model ?? asset.model
  return [slug, { model, width, height, depth }]
}))
write('world-model-catalog.json', { palettes, assets })

const { origin, metersPerDegree, bounds } = read(resolve(game, 'src/downtown.json'))
const features = (layer) => read(resolve(game, 'map-data/osm-layers', layer + '.geojson')).features
const local = ([lon, lat]) => [
  Math.round((lon - origin[0]) * metersPerDegree[0] * 100) / 100,
  Math.round((origin[1] - lat) * metersPerDegree[1] * 100) / 100,
]
const tags = (feature) => feature.properties.tags
const roads = Object.fromEntries(features('roads').map((f) => {
  const { highway, maxspeed } = tags(f)
  return [f.properties.osmId, { highway, ...(maxspeed && { maxspeed }) }]
}))
const points = features('points').flatMap((f) => {
  const { highway, natural, direction } = tags(f)
  const kind = ['traffic_signals', 'stop', 'street_lamp'].includes(highway) ? highway
    : ['tree', 'shrub'].includes(natural) ? natural : undefined
  if (!kind || f.geometry.type !== 'Point') return []
  const position = local(f.geometry.coordinates)
  if (!position.every((value, i) => value >= bounds[i][0] && value <= bounds[i][1])) return []
  return [{ kind, position, ...(direction && { direction }) }]
})
const keepClear = [...features('land-cover'), ...features('water')].flatMap((f) => {
  const t = tags(f)
  const reserved = ['pitch', 'track', 'swimming_pool', 'stadium'].includes(t.leisure)
    || ['farmland', 'vineyard', 'cemetery'].includes(t.landuse)
    || t.amenity === 'parking' || t.natural === 'water' || Boolean(t.water)
  if (!reserved) return []
  const { type, coordinates } = f.geometry
  const polygons = type === 'MultiPolygon' ? coordinates : type === 'Polygon' ? [coordinates] : []
  return polygons.map(([outline]) => outline.map(local))
})
const paths = features('paths').flatMap((f) => {
  if (f.geometry.type !== 'LineString' || tags(f).bridge === 'yes') return []
  const points = f.geometry.coordinates.map(local)
  return points.slice(1).flatMap((b, i) => {
    const a = points[i]
    return a[0] === b[0] && a[1] === b[1] ? [] : [{ a, b }]
  })
})
write('world-model-sites.json', { roads, points, keepClear, paths })
console.log(`${Object.keys(assets).length} models and ${points.length} mapped placements indexed`)
