import { BufferGeometry, Float32BufferAttribute } from 'three'
import type { Vector3Tuple } from 'three'
import { frontage, palette as p } from './east-central-kit'
import { storefrontKit as kit } from './voxel-storefront'
import type { VoxelAssembly } from './voxel-storefront'

// 809 E Central Ave — Akin Pest Control & Lawn Care (NW corner of N Pinto St)
function akinPestControl(scene: VoxelAssembly) {
  const f = frontage(scene, 984.9, -6.5, false)
  f.patch(-7.8, 7.6, -14.0, 17.6, '#aba08b')
  f.patch(-7.0, -2.5, -1.0, 17.8, '#b6aea0', 0.072)
  f.curb(-7.5, -6.8, 17.8)
  f.curb(2.0, 7.4, 17.8)
  // Main stone-veneer front-gabled cottage
  f.wall(1.6, 0, 9.4, 13.4, 3.15, '#b8a98d')
  f.frontGable(1.6, 0, 9.8, 13.5, 3.12, 2.05, '#726352', '#b8a98d')
  // Decorative stone block accents along front
  for (let x = -2.6; x <= 5.8; x += 1.4) {
    f.part(x, 0.85, 0.05, 0.72, 0.36, 0.06, '#9c8c72')
    f.part(x + 0.45, 2.15, 0.05, 0.64, 0.34, 0.06, '#a5957b')
  }
  // Recessed wood porch & windows
  f.part(0.35, 1.38, -0.02, 3.85, 2.58, 0.24, '#7d6245')
  f.glazing(0.85, 1.08, 0.04, 1.05, 2.1, p.dark)
  f.glazing(-1.65, 1.48, 0, 1.55, 1.45, p.dark, 2)
  f.glazing(4.35, 1.48, 0, 1.65, 1.45, p.dark, 2)
  f.glazing(1.6, 4.1, 0, 0.75, 0.85, '#6b5842')
  // Lower attached garage wing on west side
  f.wall(-4.95, -1.35, 4.1, 10.6, 2.65, '#b8a98d')
  f.gable(-4.95, -1.35, 4.35, 10.7, 2.62, 1.32, '#726352', '#b8a98d')
  f.part(-4.95, 1.15, -1.3, 2.95, 2.25, 0.14, '#2f2d2b')
  // Monument sign ("Akin PEST CONTROL & LAWN CARE") at SE corner
  f.part(5.45, 0.48, 8.6, 2.6, 0.96, 0.58, '#9b8d74', true)
  f.part(5.45, 1.52, 8.6, 2.48, 1.18, 0.32, '#dcd8ce', true)
  f.signDouble(5.45, 1.54, 8.6, 2.38, 1.06, 0.32, 'Akin PEST CONTROL', '#b82e28', '#e5e2d8')
}

// 900 E Central Ave — Pate's Rental equipment shed & fenced tractor yard
function patesRentalYard(scene: VoxelAssembly) {
  const f = frontage(scene, 1023.3, -17.1, false)
  f.patch(-16.2, 22.5, -11.5, 25.5, p.gravel)
  f.fence(-15.6, 17.6, 22.2, 17.6, 1.65)
  f.fence(-15.6, -2.0, -15.6, 17.6, 1.65)
  // East enclosed half of equipment barn
  f.wall(2.6, 0, 8.8, 10.4, 3.55, '#c8c3b8')
  // West open carport bay
  f.wall(-4.4, -9.6, 5.2, 0.4, 3.55, '#b5b1a7')
  for (const z of [-0.3, -5.0]) f.part(-6.85, 1.78, z, 0.18, 3.55, 0.18, '#6e6a63', true)
  f.frontGable(0, 0, 14.3, 10.7, 3.52, 1.45, '#b4b1a6', '#c8c3b8')
  // Red gable rake & side trim
  f.part(7.05, 1.78, 0.05, 0.16, 3.55, 0.16, p.brightRed)
  f.part(-7.05, 1.78, 0.05, 0.16, 3.55, 0.16, p.brightRed)
  f.sign(2.5, 2.75, 0.12, 7.6, 1.05, "PATE'S RENTAL", '#9d2d29')
  f.sign(2.5, 1.65, 0.12, 6.2, 0.78, '356-3500', '#9d2d29')
  // Tractors and loaders parked inside the fenced yard
  f.tractor(-7.6, 13.2, '#35783a')
  f.tractor(0.8, 13.0, '#35783a')
  f.tractor(4.2, 12.6, '#35783a')
  f.tractor(7.6, 12.4, '#c7972e')
}

// 905 E Central Ave — Pate's Rental showroom & warehouse
function patesRentalShowroom(scene: VoxelAssembly) {
  const f = frontage(scene, 1054.3, -7.5, false)
  f.patch(-10.5, 24.5, -24.5, 14.2, p.concrete)
  // Rear gabled metal warehouse
  f.wall(0, -5.5, 12.2, 18.0, 3.65, '#c6bfa9')
  f.frontGable(0, -5.5, 12.6, 18.2, 3.62, 1.35, '#d5d4cc', '#c6bfa9')
  f.part(-6.2, 3.62, -14.5, 0.16, 0.2, 18.2, p.red)
  f.part(6.2, 3.62, -14.5, 0.16, 0.2, 18.2, p.red)
  // Front flat-parapet showroom block
  f.wall(0, 0, 12.4, 5.7, 4.42, '#dbd8ce')
  f.part(0, 4.44, -2.8, 12.6, 0.18, 5.85, p.red)
  // Red sloped porch awning over entrance
  f.slope(0, 0, 12.1, -0.05, 1.95, 3.45, 2.65, p.brightRed)
  f.part(0, 2.65, 1.96, 12.1, 0.14, 0.14, '#8f2622')
  f.glazing(-2.6, 1.08, 0, 1.45, 2.15, p.dark)
  f.glazing(2.4, 1.52, 0, 4.6, 1.55, p.dark, 3)
  f.sign(0, 3.92, 0.08, 10.6, 0.85, "PATE'S RENTAL", '#b4302a', '#dbd8ce')
  // Twin-pole sign at front-west corner
  for (const px of [-8.8, -6.2]) f.part(px, 2.35, 3.8, 0.14, 4.7, 0.14, '#8c352d', true)
  f.part(-7.5, 4.25, 3.8, 3.1, 1.45, 0.26, '#e2ddd0')
  f.signDouble(-7.5, 4.28, 3.8, 2.95, 1.25, 0.26, "PATE'S RENTAL", '#a92c27', '#e2ddd0')
}

// Pate's Service Center (narrow white front-gable building east of Pate's Rental)
function patesServiceCenter(scene: VoxelAssembly) {
  const f = frontage(scene, 1085.4, -2.5, false)
  f.patch(-7.5, 10.0, -22.5, 7.2, p.concrete)
  f.wall(0, 0, 8.8, 21.6, 3.15, '#dad8cf')
  f.frontGable(0, 0, 9.1, 21.8, 3.12, 1.65, '#8c8678', '#dad8cf')
  // Horizontal siding accents & red front gable rake
  for (let y = 0.35; y < 3.0; y += 0.32) f.part(0, y, 0.03, 8.75, 0.02, 0.03, '#c3c1b6')
  f.sideSlope(0, 0.08, 0.26, 0, -4.65, 4.82, 3.12, p.brightRed)
  f.sideSlope(0, 0.08, 0.26, 0, 4.65, 4.82, 3.12, p.brightRed)
  f.sign(0, 2.65, 0.08, 7.4, 1.45, "PATE'S", '#ba2e29')
  f.sign(0, 1.52, 0.08, 7.8, 0.72, 'SERVICE CENTER', '#3c4c63')
  // Small rooftop "HANDY RENTAL" sign
  f.part(-1.85, 4.55, -0.35, 2.25, 1.05, 0.16, '#e4e0d5')
  f.sign(-1.85, 4.55, -0.24, 2.15, 0.92, 'HANDY RENTAL', '#a82c27', '#e4e0d5')
}

// 4-bay tan metal garage behind the parking lot west of Clark St
function clarkSideGarages(scene: VoxelAssembly) {
  const f = frontage(scene, 1102.1, -21.6, false)
  f.patch(-12.5, 14.0, -7.8, 25.0, p.concrete)
  f.wall(0, 0, 19.5, 7.1, 3.45, '#ccc7b8')
  f.slope(0, 0, 19.8, -7.2, 0.18, 3.65, 3.42, '#b2b1a8')
  for (const x of [-6.8, -2.3, 2.3, 6.8]) f.rollUpDoor(x, 0, 3.55, 2.75, '#e2e0d7', '#b4b2a7')
  f.parkedCar(-4.2, 13.8, true, '#b6b8b6', Math.PI / 2)
  f.parkedCar(2.6, 11.4, true, '#3b3c3c', Math.PI / 2)
}

// NW corner of N Clark St & E Central Ave
function clarkCornerStore(scene: VoxelAssembly) {
  const f = frontage(scene, 1121.7, -7.3, false)
  f.patch(-9.5, 10.5, -8.5, 9.6, p.concrete)
  for (const x of [-5.5, -2.5, 0.5, 3.5, 6.5]) f.patch(x, x + 0.09, 2.3, 6.8, p.parkingStripe, 0.072)
  f.wall(0, 0, 15.0, 7.9, 3.55, '#d1cdc0')
  // Front wall: tan stucco upper + red-brown brick skirt
  f.part(0, 2.35, 0.02, 14.95, 2.25, 0.08, '#bda683')
  f.part(0, 0.58, 0.05, 15.05, 1.16, 0.12, '#8b5742')
  // Sloped brown-shingle front porch roof with dark green fascia & steel posts
  f.slope(0, 0, 15.35, -0.1, 2.15, 3.68, 2.66, '#7f6246')
  f.part(0, 2.62, 2.16, 15.35, 0.24, 0.16, p.greenTrim)
  for (const px of [-7.4, -2.5, 2.5, 7.4]) f.part(px, 1.32, 2.08, 0.09, 2.64, 0.09, p.greenTrim, true)
  f.glazing(0.2, 1.08, 0.04, 1.15, 2.15, p.dark)
  f.glazing(-3.6, 1.85, 0.04, 2.6, 1.35, p.dark, 2)
  f.glazing(3.8, 1.85, 0.04, 2.6, 1.35, p.dark, 2)
  // N CLARK ST street sign at SE corner
  f.part(8.6, 1.6, 4.2, 0.07, 3.2, 0.07, '#8d908c', true)
  f.signDouble(8.6, 3.05, 4.2, 1.25, 0.28, 0.06, 'N CLARK ST', '#f2f2ec', '#236640')
}

// Gray cinderblock warehouse behind Clark corner building
function clarkRearWarehouse(scene: VoxelAssembly) {
  const f = frontage(scene, 1122.1, -20.2, false)
  f.wall(0, 0, 18.4, 9.5, 3.35, '#b6b5ac')
  f.part(0, 3.38, -4.75, 18.6, 0.22, 9.7, '#7d817b')
}

// 1001 E Central Ave — Exxon / Food Plaza #12 convenience store
function exxonStore(scene: VoxelAssembly) {
  const f = frontage(scene, 1157.9, -20.8, false)
  f.patch(-16.8, 22.0, -17.0, 20.5, p.concrete)
  // West cinderblock annex (seen on far left of exxon 1.png)
  f.wall(-10.5, -1.8, 6.8, 14.2, 3.15, '#c2c0b6')
  f.part(-10.5, 3.2, -8.9, 7.0, 0.14, 14.4, '#8d8c85')
  // Main convenience store
  f.wall(3.2, 0, 21.0, 16.2, 3.65, '#c4b196')
  // Black upper roof mechanical screen
  f.part(0.5, 4.12, -3.4, 13.8, 0.96, 6.4, '#2b2d2f')
  // Bright red corrugated fascia wrapping front and sides
  f.part(3.2, 3.18, 0.72, 21.5, 1.05, 1.65, p.brightRed)
  for (let x = -7.2; x <= 13.6; x += 0.45) f.part(x, 3.18, 1.56, 0.03, 1.02, 0.04, '#9a2721')
  f.glazing(-1.6, 1.38, 0, 4.8, 2.35, p.dark, 4)
  f.glazing(2.6, 1.15, 0, 1.9, 2.25, p.dark, 2)
  f.glazing(6.6, 1.38, 0, 3.4, 2.35, p.dark, 3)
  f.sign(10.5, 2.25, 0.08, 3.6, 0.65, 'FOOD PLAZA', '#9e332c')
  // Tall Exxon price sign near SW corner
  f.part(-13.8, 2.65, 15.6, 0.22, 5.3, 0.22, '#4a4c4b', true)
  f.part(-13.8, 4.65, 15.6, 2.2, 1.05, 0.34, '#e5e3db')
  f.part(-13.8, 3.1, 15.6, 2.0, 1.9, 0.26, '#274f8a')
  f.signDouble(-13.8, 4.65, 15.6, 2.1, 0.88, 0.34, 'EXXON', '#c42c28', '#e5e3db')
  f.signDouble(-13.8, 3.1, 15.6, 1.85, 1.55, 0.26, '3.39 / 3.59', '#f0eedf', '#274f8a')
}

// 1001 E Central Ave — Exxon fuel canopy (footprint 1107203318)
function exxonCanopy(scene: VoxelAssembly) {
  const f = frontage(scene, 1168.9, -7.0, false)
  // Raised concrete pump island
  f.part(0, 0.06, -3.4, 10.6, 0.16, 5.8, '#b8b2a5')
  // Overhead white canopy deck with bold red fascia band (4.15m clear height)
  f.part(0, 4.68, -3.4, 11.4, 0.96, 6.9, '#e0dfd8', true)
  f.part(0, 4.72, -3.4, 11.48, 0.62, 6.98, p.brightRed)
  f.part(0, 4.18, -3.4, 11.1, 0.08, 6.6, '#d1d0c8')
  // Exxon logo white panel on front, back, and ends
  f.part(-2.8, 4.72, 0.09, 2.6, 0.66, 0.06, '#e5e4dc')
  f.sign(-2.8, 4.72, 0.14, 2.4, 0.56, 'EXXON', '#c42c28', '#e5e4dc')
  f.part(5.76, 4.72, -3.4, 0.06, 0.66, 2.6, '#e5e4dc')
  f.sign(5.81, 4.72, -3.4, 2.4, 0.56, 'EXXON', '#c42c28', '#e5e4dc', Math.PI / 2)
  f.part(-5.76, 4.72, -3.4, 0.06, 0.66, 2.6, '#e5e4dc')
  f.sign(-5.81, 4.72, -3.4, 2.4, 0.56, 'EXXON', '#c42c28', '#e5e4dc', -Math.PI / 2)
  // Two white canopy support columns & two blue/white Exxon pumps
  for (const side of [-1, 1]) {
    f.part(side * 2.95, 2.1, -3.4, 0.38, 4.2, 0.38, '#dfded7', true)
    const px = side * 3.75
    scene.model(kit.pump, f.at(px, 0.14, -3.4), [0.95, 1.75, 0.68], f.yaw, {
      '#d7d8ce': '#254c86',
      '#ac343e': '#d5d5ce',
    })
    scene.solid(f.at(px, 1.0, -3.4), [0.95, 1.75, 0.68], f.yaw)
    // Pump bumper guard & trash bin
    f.part(side * 4.55, 0.48, -3.4, 0.1, 0.85, 0.72, '#3d4042', true)
    f.part(side * 2.25, 0.45, -3.4, 0.45, 0.85, 0.45, '#595b59', true)
  }
}

// 1007 E Central Ave — Gail's Donuts & Bakery
function gailsDonuts(scene: VoxelAssembly) {
  const f = frontage(scene, 1201.5, -28.2, false)
  f.patch(-16.5, 17.5, -11.5, 25.0, p.concrete)
  // Warm yellow storefront building
  f.wall(0, 0, 14.4, 10.4, 2.88, '#d4bc6c')
  f.part(0, 0.18, 0.04, 14.5, 0.36, 0.08, '#959186')
  // Tall maroon corrugated mansard roof
  f.slope(0, 0, 15.1, -0.45, 0.65, 4.58, 2.86, '#6e2d31')
  for (let x = -7.2; x <= 7.2; x += 0.38) f.slope(x, 0, 0.03, -0.42, 0.68, 4.61, 2.89, '#83393e')
  f.part(0, 4.6, -5.4, 15.0, 0.16, 10.4, '#8d8b84')
  f.part(0, 2.85, 0.66, 15.15, 0.12, 0.1, '#dfddd4')
  // Door, steps, and wide horizontal windows
  f.glazing(-1.6, 1.12, 0, 1.2, 2.15, p.dark)
  f.part(-1.6, 0.12, 0.55, 1.75, 0.24, 0.9, '#6e4e3a')
  f.glazing(-4.6, 1.72, 0, 3.8, 1.05, p.dark, 4)
  f.glazing(2.4, 1.72, 0, 5.2, 1.05, p.dark, 5)
  // Small wooden/green snow-cone shack just east
  f.wall(9.6, -1.6, 3.6, 4.2, 2.5, '#b8a97e')
  f.frontGable(9.6, -1.6, 3.9, 4.4, 2.48, 0.85, '#466147', '#b8a97e')
  // White twin-post roadside sign ("Gail's Donuts & Bakery")
  for (const px of [-11.4, -8.8]) f.part(px, 1.85, 18.2, 0.1, 3.7, 0.1, '#c9c4b4', true)
  f.part(-10.1, 3.35, 18.2, 2.85, 1.72, 0.22, '#e4e2d8')
  f.signDouble(-10.1, 3.65, 18.2, 2.68, 0.95, 0.22, "Gail's", '#9d2c2e', '#e4e2d8')
  f.signDouble(-10.1, 2.88, 18.2, 2.68, 0.52, 0.22, 'Donuts & Bakery', '#8b3536', '#e4e2d8')
}

// 1009 E Central Ave — The China Star Restaurant (true footprint 734276241)
function chinaStar(scene: VoxelAssembly) {
  const f = frontage(scene, 1237.5, -24.9, false)
  f.patch(-16.0, 17.0, -18.5, 19.6, '#a39b8e')
  f.curb(-12.5, -6.0, 19.4)
  f.curb(5.2, 11.2, 19.4)
  for (const [x, z, width, depth, height] of [
    [-9.4, -1.0, 6.8, 15.2, 3.65],
    [0.45, 0, 13.0, 17.6, 3.32],
    [9.9, -0.85, 5.9, 13.8, 3.25],
  ]) {
    f.wall(x, z, width, depth, height, '#cbcbc0')
    f.gable(x, z + 0.22, width + 0.37, depth + 0.21, height - 0.06, 0.92, '#b33e32', '#cbcbc0')
    f.slope(x, z, width + 0.34, -0.35, 0.32, height + 0.52, height - 0.08, '#b33e32')
    for (let h = 0.23; h < height - 0.2; h += 0.22) f.part(x, h, z + 0.014, width, 0.015, 0.025, '#b6b7ad')
  }
  for (const [x, width, z] of [[-11.0, 2.1, -1.0], [-7.9, 2.15, -1.0], [-3.5, 3.55, 0], [9.8, 4.25, -0.85]]) {
    f.glazing(x, 1.87, z, width - 0.24, 0.83, '#576253', 2)
    f.slope(x, z, width, -0.05, 0.75, 2.67, 2.30, '#4f8060')
  }
  f.glazing(2.45, 1.05, 0, 1.03, 2.1, '#423d35')
  for (let i = -4; i <= 4; i++) {
    f.part(2.45 + i * 0.2, 2.43, 0.36, 0.205, 0.13 + 0.21 * Math.sqrt(1 - (i / 4.3) ** 2), 0.70, '#a23c40')
  }
  f.part(-3.5, 0.48, 0.83, 1.46, 0.085, 0.42, '#826b4f')
  for (const x of [-4.06, -2.93]) f.part(x, 0.27, 0.83, 0.084, 0.54, 0.36, '#5b584c')
  // Tall black pole sign ("CHINA STAR RESTAURANT")
  f.part(6.8, 2.95, 14.5, 0.22, 5.9, 0.22, '#2d2d2c', true)
  f.part(6.8, 5.45, 14.5, 3.65, 1.65, 0.36, '#7a2524')
  f.signDouble(6.8, 5.65, 14.5, 3.45, 0.98, 0.36, 'CHINA STAR', '#e8c456', '#7a2524')
  f.signDouble(6.8, 4.92, 14.5, 3.45, 0.42, 0.36, 'RESTAURANT', '#e5e2d5', '#3d3c39')
}

// 808 Pate's west low annex (South side)
function patesSouthAnnex(scene: VoxelAssembly) {
  const f = frontage(scene, 940.2, 42.0, true)
  f.patch(-9.5, 9.5, -20.0, 13.5, p.concrete)
  f.wall(0, 0, 16.8, 19.2, 3.3, '#cfc8b6')
  f.gable(0, 0, 17.2, 19.5, 3.28, 1.15, '#9d9584', '#cfc8b6')
}

// 808 E Central Ave — Pate's (South side, west of S Pinto St)
function pates808(scene: VoxelAssembly) {
  const f = frontage(scene, 963.8, 39.7, true)
  f.patch(-35.0, 12.0, -21.5, 12.0, p.concrete)
  // Front white flat-parapet storefront (east/left half projects forward)
  f.wall(-4.0, 0, 13.4, 10.8, 4.25, '#dcdbd2')
  f.part(-4.0, 2.86, 0.28, 13.7, 0.24, 0.56, p.brightRed)
  f.part(-4.0, 4.26, -5.4, 13.6, 0.16, 11.0, '#b9b7ae')
  // Signage on white parapet + red graphic panel on left + windows on right
  f.sign(-4.0, 3.65, 0.08, 6.2, 0.78, "PATE'S", '#ba2e2a', '#dcdbd2')
  f.sign(-4.0, 2.54, 0.08, 1.4, 0.34, '808', '#33312e')
  f.sign(-7.5, 1.55, 0.08, 4.8, 1.35, "PATE'S", '#ba2e2a', '#d7d5cc')
  f.glazing(-1.4, 1.15, 0, 1.3, 2.2, p.dark)
  f.glazing(0.85, 1.62, 0, 3.1, 1.45, p.dark, 2)
  // Red steel bumper rail along front sidewalk
  f.part(0.6, 0.42, 1.45, 3.8, 0.1, 0.1, p.brightRed, true)
  // Rear/west continuation
  f.wall(5.4, -10.4, 10.6, 10.4, 3.35, '#cfc8b6')
  f.wall(-4.0, -10.8, 13.4, 10.0, 3.35, '#cfc8b6')
  // Parked cars in the 7-car lot east of 808 Pate's
  f.parkedCar(-15.5, 3.5, true, '#a63834', Math.PI)
  f.parkedCar(-19.5, 3.5, false, '#6e7275', Math.PI)
  f.parkedCar(-23.5, 3.5, true, '#d8d6ce', Math.PI)
  f.parkedCar(-27.5, 3.5, false, '#383b40', Math.PI)
}

// Pate's rear lumber barn behind 808 parking lot
function patesLumberBarn(scene: VoxelAssembly) {
  const f = frontage(scene, 972.6, 70.2, true)
  f.patch(-19.0, 19.0, -26.5, 29.0, p.gravel)
  f.wall(0, 0, 35.0, 25.0, 4.1, '#bdb7a6')
  f.gable(0, 0, 35.6, 25.4, 4.08, 1.9, '#97948c', '#bdb7a6')
  for (const x of [-10, 0, 10]) f.part(x, 1.55, 0.05, 5.2, 3.1, 0.12, '#3d3a34')
}

// 900 E Central Ave — Pate's Hardware, Inc. (SE corner of S Pinto St, west of Miguel's)
function patesHardware(scene: VoxelAssembly) {
  const f = frontage(scene, 1034.8, 37.9, true)
  f.patch(-24.5, 26.5, -28.5, 14.8, p.concrete)
  // West corner (positive u = right when looking South) bold RED storefront
  f.wall(16.4, 0, 12.6, 11.4, 4.65, '#a4332e')
  f.part(16.4, 4.68, -5.7, 12.8, 0.18, 11.6, '#7a2521')
  f.glazing(18.6, 1.55, 0, 4.8, 2.25, '#dcd9cf', 4)
  f.glazing(13.2, 1.15, 0, 2.1, 2.25, '#dcd9cf', 2)
  f.part(13.2, 2.55, 0.45, 2.8, 0.16, 0.9, '#8b2622')
  // Tall twin-pole "PATE'S HARDWARE, INC." sign in front of red storefront
  for (const px of [15.8, 20.4]) f.part(px, 3.35, 6.2, 0.2, 6.7, 0.2, '#8f2c27', true)
  f.part(18.1, 5.65, 6.2, 4.95, 2.15, 0.36, '#8f2c27')
  f.signDouble(18.1, 5.9, 6.2, 4.65, 1.2, 0.36, "PATE'S", '#a62d28', '#e5ddc8')
  f.signDouble(18.1, 5.05, 6.2, 4.65, 0.55, 0.36, 'HARDWARE, INC.', '#6d2a26', '#e5ddc8')
  f.part(18.1, 3.75, 6.2, 4.6, 1.05, 0.24, '#e6e1d3')
  // Massive tan/cream gabled metal hardware warehouse extending east toward Miguel's
  f.wall(-4.6, -0.6, 32.8, 27.4, 4.25, '#cfc5ae')
  f.gable(-4.6, -0.6, 33.2, 27.8, 4.22, 2.1, '#b7b19e', '#cfc5ae')
  f.wall(16.4, -11.4, 12.6, 16.6, 4.25, '#cfc5ae')
  f.gable(16.4, -11.4, 12.8, 16.8, 4.22, 1.75, '#b7b19e', '#cfc5ae')
  for (let x = -20; x <= 11; x += 4.2) f.part(x, 2.1, -0.56, 0.06, 4.15, 0.06, '#b8ae97')
}

// 1000 E Central Ave — Miguel's Restaurant (upgraded with blue awning, teepee, east lot wall, multi-tier sign)
function miguels(scene: VoxelAssembly) {
  const f = frontage(scene, 1073.6, 38, true)
  f.patch(-18.5, 13.5, -24, 18.5, '#a49a89')
  f.wall(0, 0, 12.1, 22.5, 3.26, '#b9a282')
  f.part(0, 0.39, 0.041, 12.12, 0.79, 0.12, '#93443a')
  f.part(0, 3.23, 0.16, 12.57, 0.16, 0.24, '#914537')
  // Hipped shingled roof
  const corners: Vector3Tuple[] = [
    [-6.34, 3.32, 0.26], [6.34, 3.32, 0.26], [6.34, 3.32, -22.78], [-6.34, 3.32, -22.78],
    [0, 5.97, -5.78], [0, 5.97, -16.65],
  ]
  const roof = new BufferGeometry()
  roof.setAttribute('position', new Float32BufferAttribute(corners.flatMap(([x, y, z]) => f.at(x, y, z)), 3))
  roof.setIndex([0, 1, 4, 1, 2, 5, 1, 5, 4, 2, 3, 5, 3, 0, 4, 3, 4, 5])
  roof.computeVertexNormals()
  scene.surface(roof, '#897052')
  // Front windows
  for (const [x, width] of [[-4.45, 0.95], [-3.17, 0.95], [-1.91, 0.95], [0, 2.42], [1.91, 0.95], [3.17, 0.95], [4.45, 0.95]]) {
    f.glazing(x, 1.78, 0.03, width, 1.75, '#a0523d', width > 2 ? 2 : 1)
  }
  // Royal blue front awning with "Miguel's" lettering (miguels.png)
  f.slope(0, 0.05, 10.6, 0, 1.05, 3.05, 2.38, '#1b3b76')
  f.sign(0, 2.74, 0.62, 6.2, 0.72, "Miguel's", '#d66d7e')
  // East side covered patio porch
  f.slope(-7.28, -2.9, 2.55, -2.2, 0.84, 2.6, 2.26, '#99493d')
  for (const z of [-4.4, -2.46, -0.5, 0.7]) f.part(-8.48, 1.17, z, 0.13, 2.34, 0.13, p.red, true)
  // Rock garden + iconic white canvas TEEPEE on the west (positive u) side!
  f.patch(4.8, 12.2, 1.6, 8.6, '#8f815f', 0.084)
  const teepeeU = 8.4
  const teepeeV = 5.1
  f.cylinder(teepeeU, 2.25, teepeeV, 0.16, 2.15, 4.5, '#dcdad2', true, 10)
  f.part(teepeeU, 0.78, teepeeV + 1.65, 0.75, 1.35, 0.25, '#3b2e24')
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    f.part(teepeeU + Math.cos(a) * 0.24, 5.15, teepeeV + Math.sin(a) * 0.24, 0.07, 1.75, 0.07, '#756651', false, a)
  }
  // Low tan-and-red masonry perimeter wall along east edge of parking lot (miguels parking lot.png)
  f.part(-18.2, 0.72, -4.0, 0.42, 1.44, 34.0, '#c8b392', true)
  f.part(-18.2, 0.24, -4.0, 0.48, 0.48, 34.1, '#a33b33')
  for (let z = -19; z <= 12; z += 3.8) f.part(-18.2, 0.82, z, 0.24, 1.65, 0.24, '#6e5c48')
  // Multi-tier "Miguel's RESTAURANT" pole sign
  for (const pole of [-14.35, -11.25]) f.part(pole, 2.55, 12.2, 0.15, 5.1, 0.15, '#c9c6bc', true)
  f.part(-12.8, 4.55, 12.2, 3.4, 1.28, 0.24, '#3d7474')
  f.signDouble(-12.8, 4.56, 12.2, 3.2, 1.12, 0.24, "MIGUEL'S", '#f0dd9f', '#3d7474')
  f.part(-12.8, 2.95, 12.2, 2.85, 1.12, 0.18, '#e3e0d6')
  f.signDouble(-12.8, 2.96, 12.2, 2.7, 0.95, 0.18, "Miguel's RESTAURANT", '#3a4a4e', '#e3e0d6')
  f.part(-12.8, 1.45, 12.2, 3.2, 1.15, 0.16, '#dfd9c7')
}

// Open dark-steel agricultural equipment canopy (South side across from Gail's Donuts, 1007 TX-36)
function agEquipmentCanopy(scene: VoxelAssembly) {
  const f = frontage(scene, 1186.3, 48.0, true)
  f.patch(-28.0, 35.0, -39.5, 35.0, p.gravel)
  // Wide open canopy roof on thin steel columns (ride-through open space!)
  f.part(0, 5.35, -19.2, 44.8, 0.34, 38.4, '#5a3d2e', true)
  f.part(0, 5.56, -19.2, 45.0, 0.12, 38.6, '#7a5743')
  for (let x = -21.8; x <= 22.0; x += 7.26) {
    for (let z = -0.5; z >= -38.0; z -= 9.35) {
      f.part(x, 2.68, z, 0.2, 5.36, 0.2, '#3d3935', true)
    }
  }
  // Silver fertilizer spreaders lined up on the west/right side (past sonic but before miguels.png)
  for (const x of [24.2, 27.6, 31.0]) {
    f.part(x, 1.25, 11.5, 2.1, 1.25, 2.8, '#b6b8b3', true)
    f.part(x, 0.45, 11.5, 1.8, 0.6, 2.2, '#424445')
  }
  // White storage tanks on the east/left side
  f.cylinder(-24.2, 1.4, 10.5, 1.1, 1.1, 2.8, '#d5d6ce', true, 10)
  f.cylinder(-26.8, 1.4, 11.8, 1.1, 1.1, 2.8, '#d5d6ce', true, 10)
}

// Long white/cream metal ag warehouse east of open canopy (South side)
function agWhiteWarehouse(scene: VoxelAssembly) {
  const f = frontage(scene, 1235.8, 28.2, true)
  f.patch(-10.5, 10.5, -37.2, 18.8, p.gravel)
  f.wall(0, 0, 15.8, 36.4, 4.6, '#d6d4c8')
  f.frontGable(0, 0, 16.2, 36.8, 4.58, 1.2, '#c1c0b6', '#d6d4c8')
  f.part(0, 4.55, 0.08, 16.2, 0.24, 0.18, '#4e5f72')
  // Roll-up bays along west/right side facing the open canopy
  for (const z of [-6.0, -14.0, -22.0]) f.rollUpDoor(7.9, z, 4.2, 3.4, '#e3e2da', '#b7b6ae', false, 'right')
}

export const westEastCentralModels = new Map<string, (scene: VoxelAssembly) => void>([
  // North side (800-1000 block)
  ['1107203348', akinPestControl],
  ['1107203323', patesRentalYard],
  ['734276230', patesRentalShowroom],
  ['1107203321', patesServiceCenter],
  ['1107203320', clarkSideGarages],
  ['1107203322', clarkCornerStore],
  ['1107203319', clarkRearWarehouse],
  ['1107203316', exxonStore],
  ['1107203318', exxonCanopy],
  ['1107203317', gailsDonuts],
  ['734276241', chinaStar],
  // South side (800-1000 block)
  ['734276232', patesSouthAnnex],
  ['734276231', pates808],
  ['734276226', patesLumberBarn],
  ['734276227', patesHardware],
  ['734276229', miguels],
  ['734276238', agEquipmentCanopy],
  ['734276239', agWhiteWarehouse],
])
