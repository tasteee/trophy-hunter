import { BoxGeometry } from 'three'
import type { Vector3Tuple } from 'three'
import { loadFuelProps, parkFuelCar, placeFuelProp } from './fuel-props'
import type { FuelProps } from './fuel-props'
import { libraryCar, placeSeed } from './library-cars'
import { loadVehicles } from './vehicles'
import type { VehiclePlacements } from './vehicles'
import { raisedWalk } from './raised-walk'
import { terrainHeight } from './terrain'
import { createVoxelAssemblies, diningChairSize, pavement, storefrontKit as kit, textSign } from './voxel-storefront'
import type { VoxelAssembly } from './voxel-storefront'
import { buildSubway, subwayMapCenter } from './subway'
import { feetToMeters } from './world-units'

// The mapped centroids of OSM ways 1107204185 and 734276185.
const dairyQueenCenter = [-299.62, -2.15]
const brookshiresCenter = [-312.22, 107.78]
export function replacesStorefrontFootprint([x, z]: number[]) {
  return [dairyQueenCenter, brookshiresCenter, subwayMapCenter].some(([cx, cz]) => Math.hypot(x - cx, z - cz) < 0.75)
}

const charcoal = '#424145'
const roof = '#343238'
const cream = '#bba789'
const brick = '#8c6250'
const red = '#b7343b'
const metal = '#656972'
const warmGray = '#bcb7ad'
const blackGlass = '#272e32'
const concrete = '#b6aa97'
const parking = '#777577'

const dairyQueenWidth = feetToMeters(55)
const dairyQueenDepth = feetToMeters(105)
const dairyQueenWest = -310.1
const dairyQueenFront = 12.6
const dairyQueenDoorX = 6.56
export const dairyQueenEntrance = [dairyQueenWest + dairyQueenDoorX, dairyQueenFront] as const
function dairyQueenLot(scene: VoxelAssembly, west: number, east: number, back: number, front: number) {
  const { box, model, solid } = scene
  const lotWest = west - 17.6
  const lotEast = east + 4.8
  const lotRear = back - 5.2
  const lotFront = 25.2
  const paint = '#cfc6b6'
  pavement(scene, lotWest, lotEast, lotRear, lotFront, parking)
  pavement(scene, west - 1.04, west - 0.06, back, front + 1.68, concrete, 0.066)
  // Two rows face the west aisle, with a one-way lane around the rear and east side.
  const bayPitch = 3.15
  for (const { left, right, count } of [
    { left: lotWest + 0.55, right: lotWest + 5.55, count: 7 },
    { left: west - 6.05, right: west - 1.05, count: 5 },
  ]) {
    const start = front + 1.45 - bayPitch * count
    for (let i = 0; i <= count; i++) {
      const z = start + i * bayPitch
      pavement(scene, left, right, z, z + 0.08, paint, 0.064)
    }
  }
  const stallStart = west + 1.6
  const stallPitch = (east - west - 1.9) / 4
  for (const x of [west - 5.25, ...Array.from({ length: 5 }, (_, i) => stallStart + i * stallPitch)]) {
    pavement(scene, x, x + 0.08, front + 1.67, front + 7.15, paint, 0.064)
  }
  pavement(scene, east + 4.25, east + 4.33, lotRear + 2.3, lotFront, paint, 0.064)

  function parkedCar(x: number, z: number, pickup: boolean, color: string, yaw = 0) {
    const y = terrainHeight(x, z) + 0.067
    const car = libraryCar(pickup, color, placeSeed(x, z))
    scene.libraryModel(car.model, [x, y, z], yaw)
    solid([x, y + car.size[1] / 2, z], car.size, yaw)
  }
  // Keep the stall aligned with the doorway clear to give pedestrians a direct approach.
  parkedCar(stallStart + stallPitch * 0.5, front + 4.5, false, '#933f42')
  parkedCar(stallStart + stallPitch * 2.5, front + 4.5, true, '#e2ded3')
  parkedCar(stallStart + stallPitch * 3.5, front + 4.5, false, '#a27c69')
  parkedCar(west - 3.55, front - 0.52, true, '#a94a49', Math.PI / 2)
  parkedCar(lotWest + 3.04, front - 7.1, false, '#6e7885', -Math.PI / 2)
}

function dairyQueen(scene: VoxelAssembly) {
  const { box, model, solid } = scene
  const width = dairyQueenWidth
  const depth = dairyQueenDepth
  const west = dairyQueenWest
  const front = dairyQueenFront
  const east = west + width
  const floor = -2.36
  const ceiling = 2.72
  const thickness = 0.13
  // Plan coordinates start at the front-left corner and measure back from the street.
  const at = (x: number, height: number, d: number): Vector3Tuple => [west + x, floor + height, front - d]
  const diningWall = 8.8
  const staffDepth = 7.78
  const kitchenSide = 13.82
  const kitchenBack = 12.43
  const restDepth = 27.4
  const restroomSide = 3.45
  const doorX = dairyQueenDoorX
  const doorBay = 3.22
  const doorLeft = doorX - doorBay / 2
  const doorRight = doorX + doorBay / 2
  const opening = doorBay * 28 / 64
  const openingHeight = ceiling * 57 / 64

  dairyQueenLot(scene, west, east, front - depth, front)
  box(at(width / 2, -0.345, depth / 2), [width + 0.08, 0.69, depth + 0.08], '#9f8065', true)
  box(at(width / 2, -0.32, -0.84), [width + 0.12, 0.34, 1.68], concrete, true)
  box(at(doorX, -0.09, -0.41), [2.5, 0.18, 0.82], '#b9b0a1', true)

  function wall(base: Vector3Tuple, length: number, yaw: number, finish: string) {
    model(kit.solid, base, [length, ceiling, thickness], yaw, { [warmGray]: finish })
    solid([base[0], base[1] + ceiling / 2, base[2]], [length, ceiling, thickness], yaw)
  }
  const across = (x1: number, x2: number, d: number, finish = warmGray) =>
    wall(at((x1 + x2) / 2, 0, d), x2 - x1, 0, finish)
  const along = (d1: number, d2: number, x: number, finish = warmGray) =>
    wall(at(x, 0, (d1 + d2) / 2), d2 - d1, Math.PI / 2, finish)

  function glazing(center: Vector3Tuple, span: number, yaw: number, panes: number) {
    model(kit.window, center, [span, ceiling, thickness], yaw, { [warmGray]: '#7f4544' })
    const [x, y, z] = center
    for (let i = 0; i <= panes; i++) {
      const offset = span * (i / panes - 0.5)
      box([x + offset * Math.cos(yaw), y + ceiling * 0.625, z - offset * Math.sin(yaw)],
        [0.048, ceiling * 0.75, 0.15], metal, false, yaw)
    }
    box([x, y + ceiling / 4, z], [span, 0.05, 0.18], metal, false, yaw)
    solid([x, y + ceiling / 2, z], [span, ceiling, thickness], yaw)
  }
  glazing(at(doorLeft / 2, 0, 0), doorLeft, 0, 3)
  const frontGlassEnd = 13.66
  glazing(at((doorRight + frontGlassEnd) / 2, 0, 0), frontGlassEnd - doorRight, 0, 3)
  across(frontGlassEnd, width, 0, '#a39684')
  glazing(at(0, 0, restDepth / 2), restDepth, Math.PI / 2, 11)
  along(restDepth, depth, 0, '#a39684')
  across(0, width, depth, '#a39684')

  model(kit.frame, at(doorX, 0, 0), [doorBay, ceiling, thickness], 0, { [warmGray]: '#7f4544' })
  const jamb = (doorBay - opening) / 2
  for (const side of [-1, 1]) {
    solid(at(doorX + side * (opening + jamb) / 2, ceiling / 2, 0), [jamb, ceiling, thickness])
  }
  solid(at(doorX, (ceiling + openingHeight) / 2, 0), [opening, ceiling - openingHeight, thickness])
  model(kit.glassDoor, at(doorX - opening / 2 + 0.06, 0, opening / 2),
    [opening, openingHeight, 0.07], Math.PI / 2)
  box(at(doorX, 0.011, 0.79), [opening, 0.019, 1.2], '#4c4242')

  const windowD = 6.65
  const serviceWindow = 1.9
  along(0, windowD - serviceWindow / 2, width, '#a39684')
  along(windowD + serviceWindow / 2, depth, width, '#a39684')
  box(at(width, 0.51, windowD), [thickness, 1.02, serviceWindow], '#a39684', true)
  box(at(width, (ceiling + 2.14) / 2, windowD),
    [thickness, ceiling - 2.14, serviceWindow], '#a39684', true)
  box(at(width, 1.58, windowD), [0.045, 1.12, serviceWindow], 'glass', true)
  box(at(width, 1.03, windowD), [0.34, 0.08, serviceWindow], metal)
  for (const offset of [-0.92, 0, 0.92]) {
    box(at(width, 1.58, windowD + offset), [0.15, 1.12, 0.055], metal)
  }
  box(at(width + 0.38, 2.22, windowD), [0.91, 0.12, 2.33], '#a3453e')

  const canopyDepth = 5.55
  const canopyLip = 3.11
  const fasciaColor = '#b74d43'
  box(at(width / 2, ceiling + 0.15, depth / 2), [width + 0.14, 0.30, depth + 0.12], '#e0d7c5', true)
  box(at(width / 2, 3.23, depth / 2), [width + 0.22, 0.20, depth + 0.2], '#505054', true)
  box(at(width / 2, 2.57, -canopyDepth / 2), [width, 0.19, canopyDepth], '#c1af9b', true)
  box(at(width / 2, 3.62, -canopyDepth / 2 + 0.13), [width, 0.10, canopyDepth - 0.26], '#625858', true)
  for (const edge of [0.13, width - 0.13]) {
    box(at(edge, canopyLip, -canopyDepth / 2), [0.24, 1.05, canopyDepth], fasciaColor)
    const [px, , pz] = at(edge + (edge < 1 ? 0.25 : -0.25), 0, -canopyDepth + 0.32)
    const grade = terrainHeight(px, pz)
    const top = floor + 2.55
    box([px, (top + grade) / 2, pz], [0.13, top - grade, 0.13], edge < 1 ? '#8f4239' : '#495d71', true)
  }
  const fascia = (x: number, w: number, thickness: number, offset: number, color: string) =>
    scene.surface(new BoxGeometry(w, 1.2, thickness).rotateX(-0.25)
      .translate(...at(x, canopyLip, -canopyDepth - offset)), color)
  fascia(width / 2, width, 0.18, 0, fasciaColor)
  for (let seam = 0.27; seam < width; seam += 0.48) {
    fascia(seam, 0.021, 0.065, 0.109, '#d36753')
  }

  const badge = at(width / 2, canopyLip + 0.025, -canopyDepth - 0.25)
  scene.sign(badge, [3.25, 0.93], 0, (ctx) => {
    ctx.fillStyle = '#f0e4cf'
    ctx.fillRect(0, 0, 512, 128)
    ctx.fillStyle = '#a83239'
    ctx.beginPath()
    ctx.ellipse(256, 62, 116, 45, -0.07, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#f8e6ce'
    ctx.font = 'italic bold 64px Arial'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('DQ', 256, 66)
  })

  along(staffDepth, depth, diningWall)
  across(diningWall, width, kitchenBack)
  along(staffDepth, kitchenBack, kitchenSide)
  across(kitchenSide, width, staffDepth)
  // The restroom opens from the back end of the left aisle.
  across(restroomSide, diningWall, restDepth)
  along(restDepth, 28.68, restroomSide)
  along(29.78, depth, restroomSide)
  box(at(restroomSide, (ceiling + 2.1) / 2, 29.23), [thickness, ceiling - 2.1, 1.1], warmGray, true)
  box(at(restroomSide + 0.56, 1.035, 29.76), [1.1, 2.07, 0.075], '#947b65', true)
  textSign(scene, at(restroomSide - 0.073, 2.31, 29.23), [1.03, 0.2], -Math.PI / 2, 'RESTROOM', charcoal)
  box(at(4.38, 0.68, 31.68), [0.66, 0.22, 0.45], '#eee6d6', true)
  box(at(4.38, 0.86, 31.8), [0.055, 0.22, 0.09], metal)

  box(at(diningWall / 2, 0.002, depth / 2), [diningWall, 0.004, depth], '#c8bca8')
  const tile = 0.44
  for (let seam = tile; seam < diningWall; seam += tile) {
    box(at(seam, 0.005, depth / 2), [0.012, 0.002, depth], '#777069')
  }
  for (let seam = tile; seam < depth; seam += tile) {
    box(at(diningWall / 2, 0.006, seam), [diningWall, 0.002, 0.012], '#777069')
  }
  box(at((diningWall + width) / 2, 0.003, kitchenBack / 2), [width - diningWall, 0.006, kitchenBack], '#afaaa2')
  for (const lightX of [1.8, 4.6, 7.1, 11.2, 15.15]) {
    const last = lightX < diningWall ? depth : kitchenBack
    for (let d = 1.75; d < last; d += 4.48) {
      box(at(lightX, ceiling - 0.022, d), [0.53, 0.041, 1.08], '#fff0d2')
    }
  }

  function booth(x: number, d: number) {
    model(kit.booth, at(x, 0, d + 0.81), [1.8, 1.08, 0.54], Math.PI)
    model(kit.booth, at(x, 0, d - 0.81), [1.8, 1.08, 0.54])
    model(kit.table, at(x, 0, d), [1.55, 0.75, 0.85])
    solid(at(x, 0.54, d), [1.8, 1.08, 2.16])
  }
  for (const d of [1.7, 6.08, 10.68, 15.25, 19.82, 24.38]) {
    booth(1.04, d)
    model(kit.pendant, at(1.04, 1.93, d), [0.31, 0.77, 0.31])
  }
  for (const d of [15.25, 19.82, 24.38]) booth(diningWall - 1.02, d)
  for (const d of [6.08, 10.68, 15.25, 19.82, 24.38]) {
    const x = 4.51
    model(kit.table, at(x, 0, d), [0.94, 0.75, 1.33])
    for (const side of [-1, 1]) {
      for (const offset of [-0.34, 0.34]) {
        model(kit.chair, at(x + side * 0.7, 0, d + offset), diningChairSize, side * Math.PI / 2,
          { '#987553': '#cec4b5', '#292e35': '#913d46' })
      }
    }
    solid(at(x, 0.455, d), [1.83, 0.91, 1.33])
  }

  const stainless = { '#a67d66': '#b5b9bb', '#d6cebf': '#828688' }
  function counter(x: number, d: number, span: number, size: number, yaw = 0, colors: Record<string, string> = stainless) {
    model(kit.counter, at(x, 0, d), [span, 1.03, size], yaw, colors)
    solid(at(x, 0.515, d), [span, 1.03, size], yaw)
  }
  counter(8.27, 10.46, 3.13, 0.94, Math.PI / 2)
  box(at(8.36, 1.33, 10.24), [0.66, 0.62, 1.12], '#55545a')
  for (const d of [9.95, 10.23, 10.51]) {
    box(at(7.998, 1.30, d), [0.07, 0.16, 0.14], '#ac3d40')
  }
  textSign(scene, at(8.129, 2.06, 10.46), [1.78, 0.24], -Math.PI / 2, 'DRINKS', '#f1ddbe', charcoal)

  const orderD = 5.16
  counter(11.59, orderD, 5.6, 0.77, 0, {})
  for (const x of [10.13, 12.97]) {
    model(kit.register, at(x, 1.03, orderD), [0.4, 0.36, 0.27])
  }
  model(kit.register, at(13.86, 1.03, orderD), [0.4, 0.36, 0.27], Math.PI)
  for (const [i, title] of ['BASKETS', 'BURGERS', 'TREATS', 'SHAKES'].entries()) {
    const x = 9.55 + i * 1.24
    model(kit.screen, at(x, 1.94, orderD + 0.88), [1.16, 0.54, 0.09])
    textSign(scene, at(x, 2.21, orderD + 0.828), [1.05, 0.32], 0, title, '#f9e6cd', i % 2 ? '#553640' : '#924252')
  }

  // Keep a clear view over the half-height pass to the grills and fryer line.
  counter(10.63, staffDepth, 3.66, 0.43)
  counter(10.75, 11.83, 3.9, 0.99)
  box(at(10.75, 1.97, 11.84), [3.9, 0.38, 0.86], '#858a8b')
  for (const x of [9.51, 10.73, 11.94]) {
    box(at(x, 1.067, 11.83), [0.96, 0.07, 0.66], '#3e3c3d')
    box(at(x + 0.19, 1.116, 11.93), [0.12, 0.062, 0.33], metal)
  }

  const windowCounterX = width - 0.43
  const prepStart = 0.55
  const windowCounterEnd = windowD + serviceWindow / 2
  const orderCounterEdge = orderD - 0.77 / 2
  const toppingsX = 14.02
  counter(windowCounterX, (prepStart + windowCounterEnd) / 2, windowCounterEnd - prepStart, 0.86, Math.PI / 2)
  counter(toppingsX, (prepStart + orderCounterEdge) / 2, orderCounterEdge - prepStart, 0.86, Math.PI / 2)
  model(kit.register, at(windowCounterX, 1.03, 5.31), [0.42, 0.38, 0.28], -Math.PI / 2)
  model(kit.blizzardMixer, at(windowCounterX + 0.09, 1.03, 2.35), [0.55, 0.81, 0.51], -Math.PI / 2)
  model(kit.toppingRack, at(toppingsX - 0.06, 1.03, 2.44), [2.59, 0.31, 0.51], Math.PI / 2)
  box(at(windowCounterX + 0.03, 1.054, windowD + 0.16), [0.47, 0.048, 0.44], '#675d56')
  for (const [x, d, h] of [[windowCounterX, 3.1, 0.27], [windowCounterX + 0.11, 3.34, 0.19], [toppingsX, 4.42, 0.18]]) {
    box(at(x, 1.03 + h / 2, d), [0.14, h, 0.14], '#eee4d2')
    box(at(x, 1.03 + h, d), [0.16, 0.03, 0.16], '#c5a798')
  }
}

function brookshires(scene: VoxelAssembly, fuelProps: FuelProps) {
  const { box, model } = scene
  const base = terrainHeight(-319, 84) + 0.08
  const front = 84
  const blackTrim = '#393339'
  const mainColor = '#ac997e'
  const height = 5.55
  const parkingLift = 0.105
  const fuelPavementLift = 0.125
  pavement(scene, -408, -269, 40.2, 88, parking, parkingLift)
  for (const [from, to] of [[-403, -390], [-379, -364], [-353, -301], [-289, -273]]) {
    raisedWalk(scene, [from, 39.9], [to, 39.65], [from, 41.45], [to, 41.2], concrete,
      { base: 0.11, top: 0.25 })
  }
  pavement(scene, -398.8, -373.6, 69.5, 76.6, '#aba29a', fuelPavementLift)
  pavement(scene, -361.5, -283.4, 79.8, 83.6, concrete, 0.125)
  for (let px = -356; px < -286; px += 2.75) {
    pavement(scene, px, px + 0.10, 72.9, 78.2, '#ddd5bf', 0.119)
    pavement(scene, px, px + 0.10, 57.8, 63.1, '#d7cfbe', 0.119)
  }

  for (const [from, to, rear, h] of [[-360.5, -310.5, 129.5, height], [-310.5, -283.1, 125.7, 4.65]]) {
    const x = (from + to) / 2
    const depth = rear - front
    box([x, base + h / 2 - 0.6, (rear + front) / 2 + 0.15], [to - from, h + 1.2, depth - 0.3], mainColor, true)
    box([x, base + h + 0.11, (rear + front) / 2], [to - from + 0.32, 0.23, depth + 0.2], blackTrim, true)
  }
  box([-279.5, base + 1.2, 115.8], [7.2, 3.8, 19.8], mainColor, true)
  box([-274.9, base + 1.4, 82.9], [15.0, 4.4, 9.7], '#a7a6a0', true)
  box([-274.9, base + 3.69, 82.9], [15.2, 0.2, 9.85], blackTrim)
  for (const gx of [-278.5, -272.2]) {
    box([gx, base + 1.38, 77.99], [3.35, 2.95, 0.13], '#d4d4cd')
    for (let h = 0.29; h < 2.9; h += 0.31) {
      box([gx, base + h, 77.91], [3.35, 0.035, 0.025], '#a5a6a3')
    }
  }

  for (const [left, right, fascia, label] of [
    [-360.45, -342, 4.25, 'CURBSIDE PICKUP'],
    [-342, -310.5, 4.42, "Brookshire’s"],
    [-310.5, -296, 3.95, 'Walgreens'],
    [-296, -283.2, 3.78, ''],
  ] as const) {
    const x = (left + right) / 2
    const span = right - left
    model(kit.solid, [x, base + 2.95, front + 0.02], [span, fascia - 2.68, 0.23], 0,
      { [warmGray]: label === 'CURBSIDE PICKUP' ? blackTrim : cream })
    for (let gx = left + 0.42; gx < right - 0.35; gx += 2.1) {
      const pane = Math.min(1.94, right - gx - 0.19)
      model(kit.window, [gx + pane / 2, base, front - 0.075], [pane, 2.9, 0.21], 0,
        { [warmGray]: brick, glass: label ? blackGlass : '#393538' })
      box([gx, base + 1.55, front - 0.21], [0.087, 2.89, 0.145], metal)
    }
    box([left + 0.2, base + 1.51, front - 0.25], [0.39, 3.02, 0.57], cream)
    box([x, base + 2.93, front - 0.50], [span - 0.15, 0.22, 1.0], blackTrim)
    if (label) {
      const background = label === 'CURBSIDE PICKUP' ? blackTrim : cream
      textSign(scene, [x, base + (2.97 + fascia) / 2, front - 0.108],
        [label === 'CURBSIDE PICKUP' ? 9 : 11.5, 1.15], Math.PI, label,
        label === 'CURBSIDE PICKUP' ? '#e7e9bb' : '#a63039', background)
    }
  }
  const doors = -326.2
  box([doors, base + 1.28, front - 0.27], [4.1, 2.56, 0.19], '#2f454b')
  for (const dx of [-2.0, 0, 2.0]) box([doors + dx, base + 1.3, front - 0.39], [0.09, 2.6, 0.1], '#b8b5aa')
  for (const dx of [-2.9, 2.9]) model(kit.bollard, [doors + dx, base - 0.06, 81.9], [0.14, 0.96, 0.14])
  const cartX = -346.5
  const cartZ = 67
  const cartY = terrainHeight(cartX, cartZ)
  for (const side of [-1, 1]) {
    const x = cartX + side * 1.15
    for (const z of [cartZ - 2.1, cartZ + 2.1]) {
      box([x, cartY + 0.52, z], [0.07, 1.04, 0.07], metal, true)
    }
    box([x, cartY + 0.83, cartZ], [0.065, 0.065, 4.25], metal, true)
  }

  const fuelX = -386.1
  const fuelZ = 73.05
  const pillarOffsets = [-8.5, -2.85, 2.85, 8.5]
  const grade = terrainHeight(fuelX, fuelZ)
  box([fuelX, grade + 4.26, fuelZ], [24.2, 0.83, 6.25], '#d2c2a8', true)
  box([fuelX, grade + 4.7, fuelZ], [24.35, 0.13, 6.38], blackTrim)
  textSign(scene, [fuelX, grade + 4.27, fuelZ - 3.14], [11.9, 0.7], Math.PI, "Brookshire’s", '#ac2634')
  const kioskZ = fuelZ + 4.1
  const kioskY = terrainHeight(fuelX, kioskZ)
  box([fuelX, kioskY + 1.24, kioskZ], [4.8, 2.6, 2.65], cream, true)
  box([fuelX, kioskY + 2.59, kioskZ], [5.05, 0.18, 2.82], blackTrim)
  model(kit.window, [fuelX, kioskY + 0.55, kioskZ - 1.34], [3.0, 1.6, 0.08], 0,
    { [warmGray]: cream, glass: blackGlass })
  for (const dx of pillarOffsets) {
    const px = fuelX + dx
    const y = terrainHeight(px, fuelZ)
    box([px, y + 0.065, fuelZ], [3.0, 0.16, 1.85], concrete)
    box([px, (y + grade + 3.9) / 2, fuelZ], [0.23, grade + 3.9 - y, 0.23], charcoal, true)
    for (const dir of [-1, 1]) {
      placeFuelProp(scene, fuelProps, 'pump', [px + dir * 0.87, y + 0.145, fuelZ], dir * Math.PI / 2)
      model(kit.bollard, [px + dir * 1.11, y + 0.145, fuelZ - dir * 0.76], [0.12, 0.9, 0.12])
    }
  }
  const westLaneX = fuelX + (pillarOffsets[0] + pillarOffsets[1]) / 2
  parkFuelCar(scene, fuelProps, westLaneX, fuelZ + 0.65, fuelPavementLift)
  const poleX = -361
  const poleZ = 43.5
  const poleBase = terrainHeight(poleX, poleZ)
  for (const offset of [-3.55, 3.55]) box([poleX + offset, poleBase + 3.95, poleZ], [0.24, 7.9, 0.28], blackTrim, true)
  box([poleX, poleBase + 7.26, poleZ], [8.0, 1.4, 0.44], '#e4d6bd')
  box([poleX, poleBase + 6.17, poleZ], [6.9, 0.65, 0.27], charcoal)
  textSign(scene, [poleX, poleBase + 7.23, poleZ - 0.23], [7.65, 1.16], Math.PI, "Brookshire’s", '#a63039')
  textSign(scene, [poleX, poleBase + 6.16, poleZ - 0.15], [6.4, 0.52], Math.PI, 'FUEL', '#f1d3a3')
}

export function buildStorefronts() {
  const dairy = createVoxelAssemblies()
  dairyQueen(dairy)
  const groceryAssembly = createVoxelAssemblies()
  const groceryFuel: FuelProps = { pump: [], car: [] }
  brookshires(groceryAssembly, groceryFuel)
  const grocery = groceryAssembly.finish()
  const sandwichShop = createVoxelAssemblies()
  const subwayFuel: FuelProps = { pump: [], car: [] }
  const subwayVehicles: VehiclePlacements = []
  buildSubway(sandwichShop, subwayFuel, subwayVehicles)
  const subway = sandwichShop.finish()
  const disposeFuel = loadFuelProps([
    { root: grocery.root, props: groceryFuel },
    { root: subway.root, props: subwayFuel },
  ])
  const disposeVehicles = loadVehicles([{ root: subway.root, vehicles: subwayVehicles }])
  return [
    { center: dairyQueenCenter, ...dairy.finish() },
    {
      center: brookshiresCenter,
      ...grocery,
      dispose() {
        disposeFuel()
        grocery.dispose()
      },
    },
    {
      center: subwayMapCenter,
      ...subway,
      dispose() {
        disposeVehicles()
        subway.dispose()
      },
    },
  ]
}
