import type { Vector3Tuple } from 'three'
import { placeFuelProp } from './fuel-props'
import type { FuelProps } from './fuel-props'
import { compactSedan, parkVehicle } from './vehicles'
import type { VehiclePlacements } from './vehicles'
import { raisedWalk } from './raised-walk'
import { terrainHeight } from './terrain'
import { pavement, storefrontKit as kit, textSign } from './voxel-storefront'
import type { VoxelAssembly } from './voxel-storefront'
import { feetToMeters } from './world-units'

export const subwayMapCenter = [-345.63, -12.52]
// Ratios of the two footprints in the map reference, applied to the 55 by 105 ft Dairy Queen.
const width = feetToMeters(55) * 186 / 157
const depth = feetToMeters(105) * 140 / 225
const west = subwayMapCenter[0] - width / 2
const front = -5.95
const entryX = 13.72
const forecourtLift = 0.105

function buildSubwayFuelStop(scene: VoxelAssembly, props: FuelProps, vehicles: VehiclePlacements) {
  const x = -347.4
  const z = 14.2
  const roofUnderside = terrainHeight(x, z) + 4.1
  const canopyWidth = 14.4
  const canopyDepth = 6.4
  const westPillarX = x - 4.4
  const eastPillarX = x + 4.4
  const fascia = '#eee2ca'
  const trim = '#476347'
  const { box } = scene

  box([x, roofUnderside + 0.29, z], [canopyWidth, 0.58, canopyDepth], fascia, true)
  box([x, roofUnderside + 0.52, z], [canopyWidth + 0.09, 0.18, canopyDepth + 0.09], trim)
  textSign(scene, [x, roofUnderside + 0.22, z + canopyDepth / 2 + 0.01], [3.2, 0.35], 0, 'FUEL', trim)

  for (const pillarX of [westPillarX, eastPillarX]) {
    const islandY = terrainHeight(pillarX, z) + forecourtLift + 0.16
    box([pillarX, islandY - 0.19, z], [3.05, 0.38, 1.68], '#b6aa97', true)
    box([pillarX, (islandY + roofUnderside) / 2, z], [0.34, roofUnderside - islandY, 0.34], trim, true)
    for (const dir of [-1, 1]) {
      const pumpX = pillarX + dir * 0.94
      placeFuelProp(scene, props, 'pump', [pumpX, islandY, z], dir * Math.PI / 2)
      box([pumpX, roofUnderside - 0.025, z], [0.7, 0.05, 1.25], '#fff2d5')
    }
  }

  // Two copies of one library car. The first is hot pink; its hood override takes effect once the GLB has a hood material.
  parkVehicle(scene, vehicles, 'car-outside-subway-01', compactSedan, westPillarX + 2.8, z + 0.65, forecourtLift,
    { zones: { 'body-paint': { color: '#FF1493' }, hood: { color: '#FFFFFF' } } })
  parkVehicle(scene, vehicles, 'car-outside-subway-02', compactSedan, -337.5, z + 2.2, forecourtLift)
}

export function buildSubway(scene: VoxelAssembly, fuelProps: FuelProps, vehicles: VehiclePlacements) {
  const { box, model, solid } = scene
  const floor = -1.98
  const ceiling = 2.76
  const wallDepth = 0.14
  const green = '#56704d'
  const darkGreen = '#365240'
  const warmGray = '#bcb7ad'
  const cream = '#e1d3b8'
  const exterior = '#ad9b82'
  const baseTrim = '#7a6553'
  const at = (x: number, y: number, d: number): Vector3Tuple => [west + x, floor + y, front - d]

  pavement(scene, west - 2.8, west + width + 1.1, front - 2.5, front + 7.05, '#777578')
  pavement(scene, -344.2, -331, front + 6.9, 27, '#777578', forecourtLift)
  pavement(scene, -358, -344.2, front + 6.9, 26.8, '#777578', forecourtLift)
  buildSubwayFuelStop(scene, fuelProps, vehicles)
  for (const [from, to] of [[-361.5, -357.8], [-350, -341.1], [-333.3, -328.8]]) {
    raisedWalk(scene, [from, 25.5], [to, 25.4], [from, 24.2], [to, 24.1], cream,
      { base: 0.105, top: 0.245 })
  }
  for (const x of [0.52, 3.23, 5.94, 8.65, 16.86, 19.57]) {
    pavement(scene, west + x, west + x + 0.085, front + 2.01, front + 6.97, '#d8cdb3', 0.061)
  }
  box(at(width / 2, -0.34, depth / 2), [width + 0.08, 0.68, depth + 0.10], baseTrim, true)
  box(at(width / 2, -0.27, -0.81), [width + 0.12, 0.24, 1.62], '#b6a891', true)
  box(at(entryX, -0.075, -0.41), [2.37, 0.15, 0.82], '#bcb3a5', true)
  box(at(entryX, 0.012, 0.82), [1.26, 0.018, 1.3], '#524b46')

  function wall(center: Vector3Tuple, span: number, yaw: number, color: string) {
    model(kit.solid, center, [span, ceiling, wallDepth], yaw, { [warmGray]: color })
    solid([center[0], floor + ceiling / 2, center[2]], [span, ceiling, wallDepth], yaw)
  }
  const across = (left: number, right: number, d: number, color = cream) =>
    wall(at((left + right) / 2, 0, d), right - left, 0, color)
  const along = (near: number, far: number, x: number, color = cream) =>
    wall(at(x, 0, (near + far) / 2), far - near, Math.PI / 2, color)

  along(0, depth, 0, exterior)
  along(0, depth, width, exterior)
  across(0, width, depth, exterior)

  const entryWidth = 3.0
  const doorHeight = ceiling * 57 / 64
  const doorWidth = entryWidth * 28 / 64
  const jamb = (entryWidth - doorWidth) / 2
  function frontWindows(left: number, right: number, panes: number) {
    const span = right - left
    model(kit.window, at((left + right) / 2, 0, 0), [span, ceiling, wallDepth], 0, { [warmGray]: baseTrim })
    solid(at((left + right) / 2, ceiling / 2, 0), [span, ceiling, wallDepth])
    for (let i = 0; i <= panes; i++) {
      box(at(left + i * span / panes, ceiling * 0.625, 0), [0.052, ceiling * 0.75, 0.17], '#53575a')
    }
    box(at((left + right) / 2, ceiling / 4, 0), [span, 0.05, 0.17], '#53575a')
  }
  across(0, 0.74, 0, exterior)
  frontWindows(0.74, entryX - entryWidth / 2, 5)
  frontWindows(entryX + entryWidth / 2, width - 0.95, 2)
  across(width - 0.95, width, 0, exterior)
  model(kit.frame, at(entryX, 0, 0), [entryWidth, ceiling, wallDepth], 0, { [warmGray]: exterior })
  for (const side of [-1, 1]) {
    solid(at(entryX + side * (doorWidth + jamb) / 2, ceiling / 2, 0), [jamb, ceiling, wallDepth])
  }
  solid(at(entryX, (ceiling + doorHeight) / 2, 0), [doorWidth, ceiling - doorHeight, wallDepth])
  model(kit.glassDoor, at(entryX - doorWidth / 2 + 0.055, 0, doorWidth / 2),
    [doorWidth, doorHeight, 0.075], Math.PI / 2)

  box(at(width / 2, ceiling + 0.09, depth / 2), [width + 0.22, 0.18, depth + 0.16], '#dbd0be', true)
  box(at(width / 2, 3.09, -0.25), [width + 0.26, 0.72, 0.67], exterior, true)
  box(at(width / 2, 3.47, depth / 2), [width + 0.32, 0.19, depth + 0.25], '#4d4b46', true)
  box(at(width / 2, 2.92, -0.64), [width + 0.28, 0.095, 0.15], darkGreen)
  scene.sign(at(width * 0.53, 3.12, -0.592), [5.88, 0.62], 0, (ctx) => {
    ctx.fillStyle = '#345641'
    ctx.fillRect(0, 0, 512, 128)
    ctx.font = 'italic bold 99px Arial'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#f3c34e'
    ctx.fillText('SUB', 32, 65)
    const secondHalf = 32 + ctx.measureText('SUB').width
    ctx.fillStyle = '#f1e9d4'
    ctx.fillText('WAY', secondHalf, 65)
  })

  const partitionD = 7.42
  const partitionLength = 11.71
  const partitionX = 0.06 + partitionLength / 2
  const partitionHeight = 1.14
  box(at(partitionX, partitionHeight / 2, partitionD), [partitionLength, partitionHeight, wallDepth], green, true)
  box(at(partitionX, partitionHeight + 0.022, partitionD), [partitionLength + 0.035, 0.044, wallDepth + 0.035], darkGreen)
  for (const d of [0.062, partitionD - 0.089]) {
    box(at(5.89, 0.245, d), [11.5, 0.49, 0.035], '#665748')
  }
  for (const d of [1.35, 6.02]) {
    for (const x of [1.45, 4.15, 6.85, 9.55]) {
      const upholstery = { '#ac343e': '#6c794e' }
      model(kit.booth, at(x, 0, d - 0.74), [1.76, 1.05, 0.54], 0, upholstery)
      model(kit.booth, at(x, 0, d + 0.74), [1.76, 1.05, 0.54], Math.PI, upholstery)
      model(kit.table, at(x, 0, d), [1.49, 0.75, 0.74], 0, { '#dec9ad': '#d3b58c' })
      solid(at(x, 0.53, d), [1.76, 1.06, 2.03])
    }
  }

  const rear = 15.46
  const bathroomWall = 5.92
  const officeWall = 8.08
  across(0, bathroomWall, rear)
  along(rear, 16.76, bathroomWall)
  along(17.87, depth, bathroomWall)
  box(at(bathroomWall, (ceiling + 2.08) / 2, 17.315), [wallDepth, ceiling - 2.08, 1.11], cream, true)
  box(at(bathroomWall - 0.56, 1.04, 16.81), [1.10, 2.08, 0.075], '#8c7861', true)
  textSign(scene, at(bathroomWall + 0.09, 2.31, 17.315), [1.04, 0.24], Math.PI / 2, 'RESTROOM', darkGreen)
  box(at(4.35, 0.70, depth - 0.31), [0.65, 0.19, 0.5], '#eee8dd', true)
  box(at(4.35, 0.88, depth - 0.45), [0.055, 0.23, 0.08], '#555a5d')
  along(rear, depth, officeWall)
  across(officeWall, width, rear)
  box(at(officeWall - 0.086, 1.02, 18.05), [0.06, 2.04, 0.95], '#947b65')
  textSign(scene, at(officeWall - 0.087, 2.27, 18.05), [0.88, 0.23], -Math.PI / 2, 'OFFICE', darkGreen)

  for (const x of [0.81, 2.34, 3.87, 5.12]) {
    model(kit.cooler, at(x, 0, 15.02), [1.23, 2.05, 0.79])
    solid(at(x, 1.025, 15.02), [1.23, 2.05, 0.79])
  }
  for (const d of [9.0, 10.53, 12.06, 13.59]) {
    model(kit.cooler, at(0.47, 0, d), [1.49, 2.05, 0.75], Math.PI / 2)
    solid(at(0.47, 1.025, d), [1.49, 2.05, 0.75], Math.PI / 2)
  }
  const bayWidth = 1.61
  const wallRackDepth = 0.48
  const wallRackD = partitionD + (wallDepth + wallRackDepth) / 2
  const rows = [
    { rack: kit.wallSnackRack, d: wallRackD, rackDepth: wallRackDepth, height: 1.08, bays: 6 },
    { rack: kit.snackRack, d: 10.11, rackDepth: 1, height: 1.47, bays: 5 },
    { rack: kit.snackRack, d: 12.52, rackDepth: 0.9, height: 1.35, bays: 5 },
  ]
  // Align the ends near the checkout. Beyond the last row, the rear aisle
  // continues past the coolers and drinks counter to the restroom opening.
  const rowEnd = partitionX + partitionLength / 2
  const chipRackDepth = 0.34
  const chipRackX = rowEnd + chipRackDepth / 2
  const chipRackYaw = Math.PI / 2
  for (const { rack, d, rackDepth, height, bays } of rows) {
    const rowWidth = bays * bayWidth
    const rowStart = rowEnd - rowWidth
    for (let bay = 0; bay < bays; bay++) {
      const x = rowStart + (bay + 0.5) * bayWidth
      model(rack, at(x, 0, d), [bayWidth, height, rackDepth])
    }
    solid(at((rowStart + rowEnd) / 2, height / 2, d), [rowWidth, height, rackDepth])

    const chipRackSize: Vector3Tuple = [Math.min(rackDepth, 0.82), Math.min(height, 1.22), chipRackDepth]
    model(kit.chipRack, at(chipRackX, 0, d), chipRackSize, chipRackYaw)
    solid(at(chipRackX, chipRackSize[1] / 2, d), chipRackSize, chipRackYaw)
  }

  function counter(x: number, d: number, span: number, counterDepth: number, yaw = 0, frontColor = '#cbbc9d') {
    model(kit.counter, at(x, 0, d), [span, 1.01, counterDepth], yaw, { '#d6cebf': frontColor, '#a67d66': '#9e8b70' })
    solid(at(x, 0.505, d), [span, 1.01, counterDepth], yaw)
  }
  counter(12.05, 14.97, 7.63, 0.78)
  for (const x of [9.45, 11.02, 13.06]) model(kit.sodaDispenser, at(x, 1.01, 14.92), [1.17, 0.67, 0.66])
  textSign(scene, at(12.06, 2.23, rear - 0.079), [4.15, 0.3], 0, 'SELF-SERVE DRINKS', darkGreen)

  const lineX = 16.55
  counter(lineX, 2.25, 3.65, 1.03, -Math.PI / 2, '#77845b')
  model(kit.register, at(lineX, 1.01, 2.42), [0.42, 0.38, 0.28], -Math.PI / 2)
  textSign(scene, at(lineX, 2.29, 2.52), [1.37, 0.32], -Math.PI / 2, 'CHECKOUT', '#f7e2b6', darkGreen)

  counter(lineX, 10.19, 9.65, 1.03, -Math.PI / 2, '#77845b')
  for (let i = 0; i < 5; i++) {
    model(kit.sandwichDisplay, at(lineX, 1.01, 6.31 + i * 1.92), [1.92, 0.53, 0.91], -Math.PI / 2)
  }
  counter(width - 0.54, 9.27, 11.98, 0.90, -Math.PI / 2)
  for (const d of [7.26, 8.77]) {
    box(at(width - 0.48, 1.27, d), [0.69, 0.52, 0.82], '#62686d')
    box(at(width - 0.845, 1.29, d), [0.045, 0.33, 0.62], '#353f44')
  }
  for (const [i, title] of ['SANDWICHES', 'TOPPINGS', 'COMBOS'].entries()) {
    const d = 7.3 + i * 2.03
    model(kit.screen, at(width - 0.17, 1.90, d), [1.9, 0.58, 0.10], -Math.PI / 2)
    textSign(scene, at(width - 0.23, 2.19, d), [1.75, 0.36], -Math.PI / 2, title, '#f5e5c7', darkGreen)
  }

  box(at(width / 2, 0.003, depth / 2), [width, 0.006, depth], '#c9b898')
  for (let line = 0.51; line < width; line += 0.51) {
    box(at(line, 0.007, depth / 2), [0.012, 0.002, depth], '#968772')
  }
  for (let line = 0.51; line < depth; line += 0.51) {
    box(at(width / 2, 0.009, line), [width, 0.002, 0.012], '#968772')
  }
  for (const x of [2.15, 5.66, 9.44, 13.44, 17.68]) {
    for (let d = 2.0; d < depth; d += 3.86) {
      box(at(x, ceiling - 0.023, d), [0.56, 0.043, 1.17], '#fff1d4')
    }
  }
}
