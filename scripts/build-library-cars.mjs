// Indexes the everyday cars, SUVs and pickups in the sibling `models` library for parked traffic, with each one's
// size and body paint colour (read from its `paint` material), and writes src/library-cars.json. Run again after the
// library changes:
//   node scripts/build-library-cars.mjs [path-to-models]
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(process.argv[2] ?? new URL('../../models', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'))
// The ordinary vehicles a small Texas town has parked in its lots and driveways. Show cars stay out.
const wanted = {
  car: ['cars/family-sedan', 'cars/compact-sedan', 'cars/boxy-80s-sedan', 'cars/luxury-sedan', 'cars/hatchback',
    'cars/station-wagon', 'cars/sport-wagon', 'suvs-and-off-road/luxury-suv', 'suvs-and-off-road/classic-boxy-4x4'],
  pickup: ['trucks/pickup', 'trucks/crew-cab-pickup', 'trucks/regular-cab-pickup', 'trucks/heavy-duty-pickup',
    'trucks/classic-stepside-pickup', 'trucks/dually-pickup', 'trucks/rusted-farm-truck'],
}

/** The `paint` material's base colour as an sRGB hex string, read straight out of the GLB's JSON chunk. */
function paintOf(file) {
  const buf = readFileSync(file)
  const length = buf.readUInt32LE(12)
  const gltf = JSON.parse(buf.subarray(20, 20 + length).toString('utf8'))
  const material = gltf.materials?.find((m) => m.name === 'paint')
  const [r, g, b] = material?.pbrMetallicRoughness?.baseColorFactor ?? [0.5, 0.5, 0.5]
  const srgb = (c) => Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055))
  return '#' + [r, g, b].map((c) => srgb(c).toString(16).padStart(2, '0')).join('')
}

const out = { car: [], pickup: [] }
for (const [kind, families] of Object.entries(wanted)) {
  for (const family of families) {
    const [collection, prefix] = family.split('/')
    const dir = join(root, collection)
    for (const name of readdirSync(dir).filter((n) => n.startsWith(prefix + '-') && n.endsWith('.metadata.json')).sort()) {
      const meta = JSON.parse(readFileSync(join(dir, name), 'utf8'))
      const slug = meta.slug
      const lod = `${slug}-lod1.glb`
      const model = existsSync(join(dir, lod)) ? lod : meta.files.model
      const { width, height, depth } = meta.dimensions
      const r = (n) => Math.round(n * 1000) / 1000
      out[kind].push({ model: `${collection}/${model}`, family: prefix, paint: paintOf(join(dir, meta.files.model)), size: [r(width), r(height), r(depth)] })
    }
  }
}
const target = new URL('../src/library-cars.json', import.meta.url)
writeFileSync(target, JSON.stringify(out, null, 1) + '\n')
console.log(`${out.car.length} cars, ${out.pickup.length} pickups`)
