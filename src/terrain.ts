import { BufferGeometry, Float32BufferAttribute } from 'three'
import data from './terrain.json'

const bytes = Uint8Array.from(atob(data.heights), (value) => value.charCodeAt(0))
const centimeters = new DataView(bytes.buffer)
const { west, east, north, south, rows, columns } = data
const stepX = (east - west) / (columns - 1)
const stepZ = (south - north) / (rows - 1)
const tileCells = 24
const valueAt = (column: number, row: number) => centimeters.getInt16((row * columns + column) * 2, true) / 100

export const terrainExtents = { lowest: data.lowest, highest: data.highest }
export const creekLevels = data.creekLevels

export function terrainHeight(x: number, z: number) {
  const u = Math.max(0, Math.min(columns - 1, (x - west) / stepX))
  const v = Math.max(0, Math.min(rows - 1, (z - north) / stepZ))
  const column = Math.min(columns - 2, Math.floor(u))
  const row = Math.min(rows - 2, Math.floor(v))
  const du = u - column
  const dv = v - row
  const nw = valueAt(column, row)
  const ne = valueAt(column + 1, row)
  const sw = valueAt(column, row + 1)
  const se = valueAt(column + 1, row + 1)
  // Use the same diagonal as the Rapier heightfield and the visible ground.
  if (du + dv <= 1) return nw + du * (ne - nw) + dv * (sw - nw)
  return se + (1 - du) * (sw - se) + (1 - dv) * (ne - se)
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
