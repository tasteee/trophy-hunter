import { BufferGeometry, Float32BufferAttribute } from 'three'
import { isPoolExcavation, poolMapCenter } from './city-pool-layout'
import data from './terrain.json'

const decoded = atob(data.heights)
const bytes = new Uint8Array(decoded.length)
for (let index = 0; index < bytes.length; index++) bytes[index] = decoded.charCodeAt(index)
const centimeters = new DataView(bytes.buffer)
const { west, east, north, south, rows, columns } = data
const stepX = (east - west) / (columns - 1)
const stepZ = (south - north) / (rows - 1)
const tileCells = 48
const naturalValueAt = (column: number, row: number) => centimeters.getInt16((row * columns + column) * 2, true) / 100
const excavation = new Set<number>()
const [poolX, poolZ] = poolMapCenter
for (let row = Math.floor((poolZ - 33 - north) / stepZ); row <= Math.ceil((poolZ + 33 - north) / stepZ); row++) {
  for (let column = Math.floor((poolX - 33 - west) / stepX); column <= Math.ceil((poolX + 33 - west) / stepX); column++) {
    if (isPoolExcavation(west + column * stepX, north + row * stepZ)) excavation.add(row * columns + column)
  }
}
const valueAt = (column: number, row: number) => {
  const height = naturalValueAt(column, row)
  return excavation.has(row * columns + column) ? Math.min(height, -4.25) : height
}

export const terrainExtents = { lowest: data.lowest, highest: data.highest }
export const creekLevels = data.creekLevels

export function terrainHeight(x: number, z: number, natural = false) {
  const u = Math.max(0, Math.min(columns - 1, (x - west) / stepX))
  const v = Math.max(0, Math.min(rows - 1, (z - north) / stepZ))
  const column = Math.min(columns - 2, Math.floor(u))
  const row = Math.min(rows - 2, Math.floor(v))
  const du = u - column
  const dv = v - row
  const sample = natural ? naturalValueAt : valueAt
  const nw = sample(column, row)
  const ne = sample(column + 1, row)
  const sw = sample(column, row + 1)
  const se = sample(column + 1, row + 1)
  // Use the same diagonal as the Rapier heightfield and the visible ground.
  if (du + dv <= 1) return nw + du * (ne - nw) + dv * (sw - nw)
  return se + (1 - du) * (sw - se) + (1 - dv) * (ne - se)
}

type TerrainVertex = [x: number, y: number, z: number]

export function forEachTerrainTriangle(
  minX: number, minZ: number, maxX: number, maxZ: number,
  visit: (triangle: [TerrainVertex, TerrainVertex, TerrainVertex]) => void, natural = false,
) {
  const firstColumn = Math.max(0, Math.floor((minX - west) / stepX))
  const lastColumn = Math.min(columns - 1, Math.ceil((maxX - west) / stepX))
  const firstRow = Math.max(0, Math.floor((minZ - north) / stepZ))
  const lastRow = Math.min(rows - 1, Math.ceil((maxZ - north) / stepZ))
  const sample = natural ? naturalValueAt : valueAt
  const vertex = (i: number, j: number): TerrainVertex => [west + i * stepX, sample(i, j), north + j * stepZ]
  for (let row = firstRow; row < lastRow; row++) {
    for (let column = firstColumn; column < lastColumn; column++) {
      const nw = vertex(column, row)
      const ne = vertex(column + 1, row)
      const sw = vertex(column, row + 1)
      const se = vertex(column + 1, row + 1)
      visit([nw, sw, ne])
      visit([ne, sw, se])
    }
  }
}

export function terrainCollider() {
  const heights = new Float32Array(rows * columns)
  for (let column = 0; column < columns; column++) {
    for (let row = 0; row < rows; row++) {
      heights[column * rows + row] = valueAt(column, row)
    }
  }
  return {
    heights,
    rows: rows - 1,
    columns: columns - 1,
    scale: { x: east - west, y: 1, z: south - north },
    center: { x: (west + east) / 2, y: 0, z: (north + south) / 2 },
  }
}

export function terrainMeshes() {
  const tiles: BufferGeometry[] = []
  for (let startRow = 0; startRow < rows - 1; startRow += tileCells) {
    for (let startColumn = 0; startColumn < columns - 1; startColumn += tileCells) {
      const width = Math.min(tileCells, columns - 1 - startColumn)
      const depth = Math.min(tileCells, rows - 1 - startRow)
      const vertices = []
      const normals = []
      const indices = []
      for (let row = 0; row <= depth; row++) {
        for (let column = 0; column <= width; column++) {
          const i = startColumn + column
          const j = startRow + row
          vertices.push(west + i * stepX, valueAt(i, j), north + j * stepZ)
          const dx = (valueAt(Math.min(columns - 1, i + 1), j) - valueAt(Math.max(0, i - 1), j)) / (2 * stepX)
          const dz = (valueAt(i, Math.min(rows - 1, j + 1)) - valueAt(i, Math.max(0, j - 1))) / (2 * stepZ)
          const length = Math.hypot(dx, 1, dz)
          normals.push(-dx / length, 1 / length, -dz / length)
          if (row === depth || column === width) continue
          const nw = row * (width + 1) + column
          const sw = nw + width + 1
          indices.push(nw, sw, nw + 1, nw + 1, sw, sw + 1)
        }
      }
      const tile = new BufferGeometry()
      tile.setAttribute('position', new Float32BufferAttribute(vertices, 3))
      tile.setAttribute('normal', new Float32BufferAttribute(normals, 3))
      tile.setIndex(indices)
      tiles.push(tile)
    }
  }
  return tiles
}
