import { readFile, writeFile } from 'node:fs/promises'
import { fromFile } from 'geotiff'
import proj4 from 'proj4'

const path = (name) => new URL(name, import.meta.url)
const map = JSON.parse(await readFile(path('../src/downtown.json'), 'utf8'))
const [[west, east], [north, south]] = map.bounds
const columns = Math.ceil((east - west) / 4) + 1
const rows = Math.ceil((south - north) / 4) + 1
const stepX = (east - west) / (columns - 1)
const stepZ = (south - north) / (rows - 1)
const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
const lerp = (a, b, t) => a + (b - a) * t

const tiff = await fromFile(path('./comanche-terrain.tif'))
try {
  const image = await tiff.getImage()
  const keys = await image.getGeoKeys()
  if (keys.ProjectedCSTypeGeoKey !== 26914) throw new Error('Expected NAD83 / UTM zone 14N elevation data')
  const [left, top] = await image.getOrigin()
  const [pixelX, pixelY] = await image.getResolution()
  const width = image.getWidth()
  const height = image.getHeight()
  const raster = await image.readRasters({ samples: [0], interleave: true })
  const transform = proj4('EPSG:4326', '+proj=utm +zone=14 +datum=NAD83 +units=m +no_defs')
  const [lon, lat] = map.origin
  const [scaleX, scaleZ] = map.metersPerDegree

  function elevation(x, z) {
    const [easting, northing] = transform.forward([lon + x / scaleX, lat - z / scaleZ])
    const u = (easting - left) / pixelX - 0.5
    const v = (northing - top) / pixelY - 0.5
    const i = Math.floor(u)
    const j = Math.floor(v)
    if (i < 0 || j < 0 || i >= width - 1 || j >= height - 1) {
      throw new Error(`Terrain point ${x}, ${z} is outside the elevation raster`)
    }
    const index = j * width + i
    const values = [raster[index], raster[index + 1], raster[index + width], raster[index + width + 1]]
    if (values.some((value) => !Number.isFinite(value) || value < -100 || value > 1500)) {
      throw new Error(`No valid elevation at ${x}, ${z}`)
    }
    return lerp(lerp(values[0], values[1], u - i), lerp(values[2], values[3], u - i), v - j)
  }

  const reference = Math.round(elevation(0, 0))
  const samples = new Float64Array(rows * columns)
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      samples[j * columns + i] = elevation(west + i * stepX, north + j * stepZ) - reference
    }
  }

  const original = samples.slice()
  const banks = 12
  const creekLevels = []
  for (const { a, b } of map.creeks) {
    const [ax, az] = a
    const [bx, bz] = b
    const dx = bx - ax
    const dz = bz - az
    const lengthSquared = dx * dx + dz * dz
    const creekStart = elevation(ax, az) - reference - 0.35
    const creekEnd = elevation(bx, bz) - reference - 0.35
    creekLevels.push([Number(creekStart.toFixed(2)), Number(creekEnd.toFixed(2))])

    const firstColumn = Math.max(0, Math.floor((Math.min(ax, bx) - banks - west) / stepX))
    const lastColumn = Math.min(columns - 1, Math.ceil((Math.max(ax, bx) + banks - west) / stepX))
    const firstRow = Math.max(0, Math.floor((Math.min(az, bz) - banks - north) / stepZ))
    const lastRow = Math.min(rows - 1, Math.ceil((Math.max(az, bz) + banks - north) / stepZ))
    for (let j = firstRow; j <= lastRow; j++) {
      const z = north + j * stepZ
      for (let i = firstColumn; i <= lastColumn; i++) {
        const x = west + i * stepX
        const t = clamp(((x - ax) * dx + (z - az) * dz) / lengthSquared, 0, 1)
        const distance = Math.hypot(x - ax - t * dx, z - az - t * dz)
        if (distance >= banks) continue
        const fade = clamp((banks - distance) / (banks - 3.6), 0, 1)
        const index = j * columns + i
        const bed = lerp(creekStart, creekEnd, t) - 0.8
        const carved = lerp(original[index], Math.min(original[index], bed), fade * fade * (3 - 2 * fade))
        samples[index] = Math.min(samples[index], carved)
      }
    }
  }

  let lowest = Infinity
  let highest = -Infinity
  const centimeters = Buffer.alloc(samples.length * 2)
  for (let i = 0; i < samples.length; i++) {
    const value = Math.round(samples[i] * 100)
    if (Math.abs(value) > 32767) throw new Error('Terrain exceeds signed centimeter storage')
    centimeters.writeInt16LE(value, i * 2)
    lowest = Math.min(lowest, value / 100)
    highest = Math.max(highest, value / 100)
  }

  const output = {
    source: 'USGS 3DEP, NAD83 / UTM zone 14N',
    reference, west, north, east, south, columns, rows, lowest, highest,
    heights: centimeters.toString('base64'), creekLevels,
  }
  await writeFile(path('../src/terrain.json'), JSON.stringify(output) + '\n')
  console.log(`Baked ${columns} × ${rows} terrain samples around ${reference} m datum. Local elevations: ${lowest} to ${highest} m.`)
} finally {
  await tiff.close()
}

