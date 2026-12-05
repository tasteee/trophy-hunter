import { BoxGeometry } from 'three'
import { frontage, palette as p } from './east-central-kit'
import { mapTree } from './map-tree'
import type { VoxelAssembly } from './voxel-storefront'

// 1100 E Central Ave — White & red 3-bay auto shop (east of N Worth St)
function worthAutoShop(scene: VoxelAssembly) {
  const f = frontage(scene, 1272.2, -17.5, false)
  f.patch(-6.2, 18.0, -19.2, 9.6, p.concrete)
  f.wall(0, 0, 9.9, 18.4, 4.05, '#dddcd3')
  f.frontGable(0, 0, 10.2, 18.7, 4.02, 0.98, '#b4b2a9', '#dddcd3')
  // Bold red corner columns & roof trim (buildings right after liquor store.png)
  for (const x of [-4.95, 4.95]) {
    f.part(x, 2.02, 0.04, 0.22, 4.08, 0.22, p.brightRed)
    f.part(x, 2.02, -18.4, 0.22, 4.08, 0.22, p.brightRed)
    f.part(x, 4.05, -9.2, 0.2, 0.2, 18.7, p.brightRed)
  }
  f.sideSlope(0, 0.08, 0.22, 0, -5.15, 5.05, 4.02, p.brightRed)
  f.sideSlope(0, 0.08, 0.22, 0, 5.15, 5.05, 4.02, p.brightRed)
  // Front (South) red awning & entry door
  f.slope(0, 0, 9.2, -0.05, 1.55, 3.25, 2.65, p.brightRed)
  f.glazing(2.4, 1.12, 0, 1.15, 2.15, p.dark)
  // East wall (facing gravel lot): office window + 2 dark open service bays + 1 white roll-up bay
  f.glazingSide(4.95, 1.65, -2.5, 2.1, 1.25, p.dark, 2, 1)
  f.part(4.99, 1.65, -7.2, 0.12, 3.3, 3.6, '#2b2a27')
  f.part(4.99, 1.65, -11.4, 0.12, 3.3, 3.6, '#2b2a27')
  f.rollUpDoor(4.95, -15.6, 3.5, 3.3, '#e4e3db', '#b6b5ac', false, 'right')
  // Red bay framing strips
  for (const z of [-5.2, -9.3, -13.5, -17.5]) f.part(4.98, 1.9, z, 0.16, 3.8, 0.16, p.brightRed)
  // White twin-pole rectangular sign on west/front corner
  for (const px of [-7.6, -5.8]) f.part(px, 2.05, 3.2, 0.12, 4.1, 0.12, '#4a4a48', true)
  f.part(-6.7, 3.45, 3.2, 2.65, 1.35, 0.24, '#e3e2da')
}

// Small light-gray gabled cottage east of worthAutoShop
function worthGrayCottage(scene: VoxelAssembly) {
  const f = frontage(scene, 1301.2, -22.2, false)
  f.patch(-16.5, 10.0, -9.0, 11.6, p.gravel)
  f.wall(0, 0, 8.5, 8.0, 2.75, '#bab9ae')
  f.gable(0, 0, 8.85, 8.4, 2.72, 1.85, '#c9cbc6', '#bab9ae')
  // Standing seam ribs on silver metal roof
  for (let x = -4.1; x <= 4.1; x += 0.65) f.slope(x, 0, 0.03, -4.0, 0.2, 4.6, 2.74, '#adb0ab')
  // Centered front door + concrete steps + symmetric paired windows
  f.glazing(0, 1.12, 0, 1.12, 2.15, p.dark)
  f.part(0, 0.16, 0.55, 1.75, 0.32, 0.95, '#b6b2a6')
  f.glazing(-2.55, 1.48, 0, 1.85, 1.25, '#e2e0d7', 2)
  f.glazing(2.55, 1.48, 0, 1.85, 1.25, '#e2e0d7', 2)
}

// 1107 E Central Ave — The Liquor Store (true footprint 1107202874, NW corner of N Victor St)
function liquorStore(scene: VoxelAssembly) {
  const f = frontage(scene, 1335.4, -27.3, false)
  f.patch(-16.0, 16.5, -11.5, 14.2, '#9e978c')
  f.wall(-8.2, -0.05, 8.4, 10.1, 3.85, '#b8ad93')
  f.wall(3.8, 0, 16.0, 10.4, 3.12, '#bcb29b')
  f.slope(-8.2, 0, 8.6, -10.1, 0.17, 3.80, 3.84, '#8d4c42')
  f.slope(3.8, 0, 16.3, -10.4, 0.48, 3.55, 3.13, '#aaa9a1')
  f.part(3.8, 3.10, 0.48, 16.35, 0.13, 0.16, '#843f34')
  f.patch(-3.2, 11.9, 0, 1.18, '#aba08f', 0.115)
  for (let x = -4.0; x < 11.6; x += 0.32) f.part(x, 1.54, 0.027, 0.025, 2.99, 0.048, '#aaa287')
  f.rollUpDoor(-9.2, 0, 3.9, 2.75, '#cbc9ba', '#9e9b8e', true)
  f.glazing(8.0, 1.09, 0, 1.02, 2.17, p.dark)
  f.glazing(10.1, 1.59, 0, 1.26, 1.06, p.dark)
  f.sign(3.6, 3.57, 0.46, 3.7, 0.66, 'LIQUOR LIQUOR', '#a8463b', '#cdc6ad')
  scene.sign(f.at(4.1, 1.56, 0.069), [4.0, 2.6], f.yaw, (ctx) => {
    ctx.fillStyle = '#594d37'
    ctx.textAlign = 'center'
    ctx.font = 'bold 40px Georgia'
    ctx.fillText('THE LIQUOR STORE', 256, 53)
    for (let x = 120; x <= 390; x += 135) {
      ctx.fillStyle = '#815641'
      ctx.fillRect(x - 40, 154, 80, 83)
      ctx.strokeStyle = '#486348'
      ctx.lineCap = 'round'
      ctx.lineWidth = 21
      ctx.beginPath()
      ctx.moveTo(x, 170)
      ctx.lineTo(x, 99)
      ctx.moveTo(x, 141)
      ctx.lineTo(x - 27, 129)
      ctx.lineTo(x - 27, 106)
      ctx.moveTo(x, 148)
      ctx.lineTo(x + 28, 136)
      ctx.lineTo(x + 28, 111)
      ctx.stroke()
    }
  }, [512, 256])
}

// 1204 TX-36 — White clapboard house immediately west of Grand Central Grocery
function housePastGrandCentral(scene: VoxelAssembly) {
  const f = frontage(scene, 1420.6, -30.1, false)
  // Concrete curb apron & gravel driveway on east side
  f.patch(-3.5, 9.8, 0, 10.6, '#b7afa1', 0.068)
  f.patch(4.8, 9.5, -13.5, 6.5, '#9d937e', 0.072)
  // Left projecting front-gabled wing
  f.wall(-5.7, 0, 6.2, 13.1, 2.75, '#dad9d1')
  f.frontGable(-5.7, 0, 6.5, 13.4, 2.72, 1.65, '#8a8983', '#dad9d1')
  f.glazing(-7.2, 1.48, 0, 0.95, 1.38, '#53514b')
  f.glazing(-4.3, 1.48, 0, 0.95, 1.38, '#53514b')
  // Right main cross-gabled wing
  f.wall(1.8, -1.6, 8.9, 11.4, 2.75, '#dad9d1')
  f.gable(1.8, -1.6, 9.2, 11.7, 2.72, 1.6, '#8a8983', '#dad9d1')
  for (let y = 0.28; y < 2.72; y += 0.2) {
    f.part(-5.7, y, 0.015, 6.2, 0.015, 0.02, '#c1c1b6')
    f.part(1.8, y, -1.585, 8.9, 0.015, 0.02, '#c1c1b6')
  }
  // Small gabled front entry porch
  f.glazing(1.6, 1.08, -1.6, 1.05, 2.12, '#3a342e')
  f.frontGable(1.6, -0.35, 2.5, 1.35, 2.45, 0.65, '#8a8983', '#dad9d1')
  for (const px of [0.45, 2.75]) f.part(px, 1.22, -0.45, 0.1, 2.45, 0.1, '#d4d3cb')
  f.part(1.6, 0.12, -0.8, 2.4, 0.24, 1.4, '#aba69c')
  // Paired windows flanking front door + window AC unit
  f.glazing(-1.05, 1.48, -1.6, 1.75, 1.35, '#8e8d85', 2)
  f.glazing(4.35, 1.48, -1.6, 1.75, 1.35, '#8e8d85', 2)
  f.part(4.85, 1.05, -1.35, 0.62, 0.45, 0.45, '#cfd0c9')
  // Open carport roof on east side
  f.part(7.6, 2.48, -7.8, 3.2, 0.14, 6.2, '#b9b8b0')
  for (const z of [-4.9, -10.7]) f.part(9.1, 1.24, z, 0.12, 2.48, 0.12, '#6c6a64', true)
  mapTree(scene, 1410.6, -29, 1.32, false, 1.1)
  mapTree(scene, 1430.5, -34, 1.45, false, 0.48)
}

// 1209 E Central Ave — GRAND CENTRAL GROCERY (whole yellow-tan commercial building + shared lot + ice machine + pole sign)
function grandCentralGrocery(scene: VoxelAssembly) {
  const f = frontage(scene, 1445.5, -25.3, false)
  // Shared concrete parking lot stretching east to the car wash
  f.patch(-12.5, 66.5, -57.5, 5.2, '#a39c8e')
  f.curb(-12.0, -2.5, 5.1)
  f.curb(22.0, 39.0, 5.1)
  // Painted parking stalls along east storefront
  for (let z = -6; z >= -48; z -= 3.2) f.patch(13.2, 18.8, z, z + 0.09, p.parkingStripe, 0.072)
  // Whole building: continuous yellow-tan painted masonry grocery store (55.6m deep!)
  f.wall(-0.2, 0, 22.0, 55.6, 4.45, '#cfb46c')
  f.part(-0.2, 4.5, -27.8, 22.35, 0.22, 55.9, '#a58949')
  // Raised central grocery parapet crown along the east-facing storefront
  f.part(10.6, 4.95, -26.0, 0.85, 1.1, 22.0, '#cfb46c')
  f.part(10.6, 5.54, -26.0, 0.96, 0.18, 22.2, '#a33b32')
  // East-facing covered sidewalk & continuous storefront canopy
  f.patch(10.8, 13.6, -55.0, 0.0, '#bcb4a4', 0.082)
  f.part(11.9, 3.05, -27.8, 2.2, 0.24, 54.8, '#b59955')
  for (let z = -1.5; z >= -54.0; z -= 5.25) {
    f.part(12.85, 1.52, z, 0.22, 3.05, 0.22, '#baa05d', true)
  }
  // Storefront glass bays & central double sliding doors facing the parking lot
  for (const z of [-8.0, -15.5, -35.5, -43.0, -50.0]) {
    f.glazingSide(10.8, 1.52, z, 5.6, 2.25, p.dark, 4, 1)
  }
  f.glazingSide(10.8, 1.38, -25.8, 7.6, 2.65, '#3b4244', 4, 1)
  // Prominent "GRAND CENTRAL GROCERY" signs facing east (lot/highway) AND south (highway end wall)
  f.sign(11.08, 4.95, -26.0, 18.8, 1.15, 'GRAND CENTRAL GROCERY', '#9d2b26', '#ebe2c6', Math.PI / 2)
  f.sign(11.08, 3.72, -10.5, 9.5, 0.65, 'FRESH MEATS · PRODUCE', '#4e3c24', '#cfb46c', Math.PI / 2)
  f.sign(11.08, 3.72, -41.5, 9.5, 0.65, 'GROCERIES · MARKET', '#4e3c24', '#cfb46c', Math.PI / 2)
  // South highway-facing end wall sign
  f.part(0, 2.85, 0.08, 15.8, 1.65, 0.12, '#ebe2c6')
  f.sign(0, 2.85, 0.16, 15.2, 1.35, 'GRAND CENTRAL GROCERY', '#9d2b26', '#ebe2c6')
  // Tall roadside pole sign + readerboard (grand central grocery.png)
  f.part(32.8, 3.65, -4.5, 0.22, 7.3, 0.22, '#303234', true)
  f.part(32.8, 6.45, -4.5, 4.2, 1.95, 0.36, '#a4302b')
  f.signDouble(32.8, 6.72, -4.5, 3.9, 0.92, 0.36, 'GRAND CENTRAL', '#9b2a25', '#efe6cc')
  f.signDouble(32.8, 5.88, -4.5, 3.9, 0.68, 0.36, 'GROCERY', '#efe6cc', '#a4302b')
  f.part(32.8, 4.55, -4.5, 3.55, 1.15, 0.26, '#2b2d30')
  // Blue Ice Vending Machine kiosk (exact OSM node x=1485.8, z=-39.3 -> u=40.3, v=-14.0)
  f.part(40.3, 1.42, -14.0, 2.35, 2.85, 2.55, '#2b6cb0', true)
  f.part(40.3, 2.55, -12.68, 2.15, 0.55, 0.08, '#e8e8e2')
  f.sign(40.3, 2.55, -12.62, 2.0, 0.46, 'ICE', '#1d4d82', '#e8e8e2')
  // Parked cars in lot
  f.parkedCar(16.2, -12.5, false, '#62666b', -Math.PI / 2)
  f.parkedCar(16.2, -18.8, false, '#b5b2a8', -Math.PI / 2)
  f.parkedCar(25.5, -24.5, true, '#dbd9d0', 0)
}

// Single-bay drive-thru Car Wash in Grand Central Grocery's parking lot, next to Chicken E (1107203310)
function grandCentralCarWash(scene: VoxelAssembly) {
  const f = frontage(scene, 1509.1, -40.0, false)
  f.patch(-12.0, 7.0, -16.0, 15.0, '#a69f90')
  // Open drive-thru tunnel! Equipment room on west, pillar wall on east, overhead roof & stepped parapet
  f.wall(-3.15, 0, 2.3, 11.5, 4.15, '#c8be9e')
  f.wall(3.65, 0, 1.3, 11.5, 4.15, '#c8be9e')
  // Overhead roof & lintel (3.25m clear vertical height x 4.5m wide open tunnel!)
  f.part(0, 3.92, -5.75, 8.6, 1.18, 11.5, '#c8be9e', true)
  // Stepped limestone front parapet (matching grand central grocery.png)
  f.part(0, 4.75, -0.25, 6.2, 0.52, 0.52, '#c8be9e')
  f.part(0, 5.15, -0.25, 3.8, 0.35, 0.52, '#c8be9e')
  // Dark bay interior trim & purple/tan CAR WASH sign over bay
  f.part(0.55, 3.25, -5.75, 4.55, 0.12, 11.3, '#2d2c2a')
  f.part(0.55, 3.92, 0.08, 4.2, 0.68, 0.1, '#583f5e')
  f.sign(0.55, 3.92, 0.15, 4.0, 0.54, 'CAR WASH', '#eadfb8', '#583f5e')
  // Twin vacuum island west of car wash (grand central grocery.png)
  f.part(-8.5, 0.08, -3.5, 4.2, 0.16, 1.9, '#b5ada0')
  for (const vx of [-9.7, -7.3]) {
    f.part(vx, 0.72, -3.5, 0.58, 1.25, 0.58, '#4f6278', true)
    f.part(vx, 1.48, -3.5, 0.62, 0.32, 0.62, '#d8b441')
  }
}

// 1213 E Central Ave — Chicken Express (upgraded: drive-thru around back & up west side, east parapet/awning, pole sign)
function chickenExpress(scene: VoxelAssembly) {
  const f = frontage(scene, 1537.4, -40.3, false)
  // Full paved lot wrapping all four sides for the drive-thru loop (enters east, loops behind north, exits up west side)
  f.patch(-17.8, 24.5, -34.0, 14.5, '#a29a8a')
  // Darker concrete drive-thru loop ribbon: east entry -> back (north) -> far/west side -> back to front
  f.patch(8.8, 13.8, -32.2, 8.0, '#8d877a', 0.072)
  f.patch(-13.8, 13.8, -32.4, -27.4, '#8d877a', 0.072)
  f.patch(-13.8, -8.8, -32.2, 13.0, '#8d877a', 0.072)
  // Painted drive-thru guide stripes along the loop
  for (const z of [-6, -15, -24]) f.patch(11.15, 11.45, z - 1.2, z + 1.2, '#dfd7be', 0.078)
  for (const x of [6, 0, -6]) f.patch(x - 1.2, x + 1.2, -30.05, -29.75, '#dfd7be', 0.078)
  for (const z of [-22, -13, -4, 5]) f.patch(-11.45, -11.15, z - 1.2, z + 1.2, '#dfd7be', 0.078)
  // Curb edges & east parking divider island (chicken e.png)
  f.curb(-17.0, -13.6, 14.2)
  f.curb(12.2, 22.8, 14.2)
  f.part(16.2, 0.12, -13.5, 0.72, 0.24, 14.5, '#b6ae9d')
  // Main building body + stone wainscot wrapping front and sides
  f.wall(0, 0, 15.6, 26.0, 4.05, '#c3ad85')
  f.part(0, 0.56, -13.0, 15.76, 1.12, 26.16, '#c5b191')
  f.part(0, 4.03, -13.0, 15.95, 0.20, 26.2, p.red)
  // Front covered patio porch & standing-seam red roof
  f.patch(-8.5, 8.5, 0, 3.5, '#ad9e83', 0.105)
  f.slope(0, 0, 17.4, -0.12, 3.65, 3.63, 2.72, '#ae4d40')
  for (let x = -8.2; x < 8.45; x += 0.46) f.slope(x, 0, 0.035, -0.1, 3.59, 3.688, 2.768, '#bf5a4b')
  f.part(0, 2.72, 3.66, 17.4, 0.16, 0.17, '#a03630')
  for (const x of [-8.12, -2.65, 2.65, 8.12]) {
    f.part(x, 1.37, 3.1, 0.43, 2.75, 0.43, '#c5b191', true)
    for (let y = 0.16; y < 2.65; y += 0.27) f.part(x, y, 3.1, 0.45, 0.028, 0.45, '#ae9979')
  }
  for (const x of [-4.7, 4.7]) {
    f.glazing(x, 1.84, 0, 5.3, 1.56, p.dark, 5)
    f.part(x, 0.74, 1.75, 1.60, 0.09, 0.69, '#806d51')
    for (const offset of [-0.51, 0.51]) {
      f.part(x, 0.45, 1.75 + offset, 1.60, 0.08, 0.25, '#806d51')
      f.part(x + offset, 0.36, 1.75, 0.085, 0.72, 0.48, '#5a5142')
    }
  }
  f.glazing(0, 1.06, 0, 1.37, 2.12, p.dark)
  // Front arched parapet & Chicken Express oval emblem
  f.part(0, 4.18, -0.04, 3.65, 1.76, 0.40, p.cream)
  for (let i = -5; i <= 5; i++) {
    const height = 0.11 + 0.63 * Math.sqrt(1 - (i / 5.2) ** 2)
    f.part(i * 0.34, 4.98 + height / 2, 0.14, 0.355, height, 0.32, '#a84135')
  }
  const paintChickenLogo = (ctx: CanvasRenderingContext2D) => {
    ctx.fillStyle = '#f0bd51'
    ctx.beginPath()
    ctx.ellipse(256, 64, 245, 57, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#853820'
    ctx.lineWidth = 8
    ctx.stroke()
    ctx.fillStyle = '#833722'
    ctx.textAlign = 'center'
    ctx.font = 'bold 41px Georgia'
    ctx.fillText('Chicken', 256, 61)
    ctx.font = 'bold italic 36px Georgia'
    ctx.fillText('Express', 260, 96)
  }
  scene.sign(f.at(0, 4.30, 0.18), [3.28, 1.2], f.yaw, paintChickenLogo)
  // East side (Jones St side, chicken e.png): red awning, windows, side door, and second arched stone parapet!
  f.sideSlope(7.8, -6.5, 11.4, 0, 1.85, 3.25, 2.68, '#ae4d40')
  f.part(9.65, 2.68, -6.5, 0.16, 0.16, 11.4, '#a03630')
  f.glazingSide(7.8, 1.84, -4.4, 5.2, 1.56, p.dark, 4, 1)
  f.glazingSide(7.8, 1.08, -10.5, 1.18, 2.12, p.dark, 1, 1)
  f.part(7.88, 3.15, -13.2, 0.42, 4.2, 3.2, '#c5b191')
  for (let i = -4; i <= 4; i++) {
    const h = 0.1 + 0.56 * Math.sqrt(1 - (i / 4.2) ** 2)
    f.part(7.92, 5.18 + h / 2, -13.2 + i * 0.35, 0.34, h, 0.36, '#a84135')
  }
  scene.sign(f.at(8.14, 4.42, -13.2), [2.85, 1.05], f.yaw + Math.PI / 2, paintChickenLogo)
  // Far/West side: drive-thru pickup window + red awning + rear-west order menu board
  f.part(-8.35, 1.72, -11.6, 1.1, 3.45, 4.8, '#c3ad85', true)
  f.glazingSide(-8.9, 1.55, -11.6, 2.1, 1.25, p.dark, 2, -1)
  f.sideSlope(-8.9, -11.6, 5.2, 0, -1.65, 3.2, 2.7, '#ae4d40')
  // Drive-thru menu board along outer edge of west lane (leaving 4.8m clear lane width!)
  f.part(-15.1, 1.48, -21.5, 0.28, 2.35, 3.2, '#8b2f28', true)
  f.sign(-14.92, 1.65, -21.5, 2.95, 1.65, 'DRIVE-THRU MENU', '#f0cf65', '#422d26', Math.PI / 2)
  // Tall iconic Chicken Express pole sign + yellow readerboard on west front corner (chicken e.png)
  f.part(-14.6, 3.1, 5.2, 0.26, 6.2, 0.26, '#8f2c27', true)
  f.part(-14.6, 6.2, 5.2, 4.4, 1.8, 0.38, '#a4362c')
  scene.sign(f.at(-14.6, 6.2, 5.42), [4.2, 1.65], f.yaw, paintChickenLogo)
  scene.sign(f.at(-14.6, 6.2, 4.98), [4.2, 1.65], f.yaw + Math.PI, paintChickenLogo)
  f.part(-14.6, 4.05, 5.2, 3.65, 1.75, 0.28, '#e3be4e')
  f.signDouble(-14.6, 4.05, 5.2, 3.45, 1.45, 0.28, 'DRIVE THRU · SWEET TEA', '#7d2820', '#e3be4e')
  // East corner tall light pole
  f.lightPole(19.5, 6.5, 8.2, false)
}

// 1301/1302 E Central Ave — Regency Inn Motel (U-shaped motel east of N Jones St)
function regencyInn(scene: VoxelAssembly) {
  const f = frontage(scene, 1599.4, -37.5, false)
  // Dark asphalt courtyard & apron
  f.patch(-24.2, 24.2, -48.5, 6.4, p.asphalt)
  f.curb(-23.5, -13.5, 6.2)
  f.curb(12.5, 23.5, 6.2)
  // Three U-shaped single-story motel wings (exact 12-point footprint)
  const stucco = '#c8aa95'
  const brickSkirt = '#b26e4d'
  const roofBrown = '#856b52'
  // East wing (full depth + front office)
  f.wall(18.1, 0, 8.8, 47.6, 3.15, stucco)
  f.part(18.1, 0.55, -23.8, 8.92, 1.1, 47.72, brickSkirt)
  f.frontGable(18.1, 0, 9.4, 48.0, 3.12, 1.65, roofBrown, stucco)
  // Front office front windows & east-side REGENCY INN blue sign (motel past chicken e.png)
  f.glazing(15.8, 1.68, 0, 1.9, 1.45, p.dark, 2)
  f.glazing(20.1, 1.68, 0, 1.9, 1.45, p.dark, 2)
  f.part(18.1, 0.42, 0.65, 8.9, 0.84, 1.25, brickSkirt, true)
  f.part(22.62, 2.15, -7.8, 0.16, 1.15, 3.4, p.blueSign)
  f.sign(22.74, 2.15, -7.8, 3.25, 1.0, 'REGENCY INN', '#eef0ea', p.blueSign, Math.PI / 2)
  // Portico / carport roof extending west from front office (open drive-under!)
  f.gable(5.8, -0.4, 15.8, 6.6, 2.78, 0.85, roofBrown)
  f.part(5.8, 2.76, -3.7, 15.6, 0.16, 6.4, '#d9d3c7')
  for (const px of [-1.6, 5.6]) f.part(px, 1.38, -0.6, 0.14, 2.76, 0.14, '#dcdad2', true)
  f.sign(1.8, 3.05, -0.32, 2.8, 0.72, 'REGENCY INN', '#eef0ea', p.blueSign)
  // Rear (north) wing
  f.wall(0, -39.8, 45.6, 8.0, 3.15, stucco)
  f.part(0, 0.55, -43.8, 45.72, 1.1, 8.12, brickSkirt)
  f.gable(0, -39.8, 46.0, 8.4, 3.12, 1.35, roofBrown, stucco)
  // West wing
  f.wall(-19.0, -10.8, 7.6, 37.0, 3.15, stucco)
  f.part(-19.0, 0.55, -29.3, 7.72, 1.1, 37.12, brickSkirt)
  f.frontGable(-19.0, -10.8, 8.2, 37.4, 3.12, 1.45, roofBrown, stucco)
  // Courtyard room doors & windows
  for (let x = -11.5; x <= 11.5; x += 4.6) {
    f.glazing(x, 1.65, -39.8, 1.75, 1.2, p.dark, 2)
    f.part(x + 1.45, 1.05, -39.75, 0.88, 2.05, 0.08, '#966852')
  }
  for (let z = -15.5; z >= -36.0; z -= 4.8) {
    f.glazingSide(-15.2, 1.65, z, 1.7, 1.2, p.dark, 2, 1)
    f.glazingSide(13.7, 1.65, z, 1.7, 1.2, p.dark, 2, -1)
  }
  // Decorative tan breeze-block privacy wall around front courtyard planter (motel past chicken e 1/2.png)
  f.part(-5.2, 0.72, 0.4, 11.5, 1.44, 0.24, '#9b7c5a', true)
  f.part(-10.85, 0.72, -3.5, 0.24, 1.44, 7.8, '#9b7c5a', true)
  f.part(0.45, 0.72, -3.5, 0.24, 1.44, 7.8, '#9b7c5a', true)
  // Tall twin-pole blue REGENCY INN sign
  for (const px of [-5.2, -3.0]) f.part(px, 2.65, 2.4, 0.16, 5.3, 0.16, '#b7b3a8', true)
  f.part(-4.1, 5.45, 2.4, 3.45, 1.95, 0.44, '#4d4d4c')
  f.signDouble(-4.1, 5.45, 2.4, 3.25, 1.75, 0.44, 'REGENCY INN', '#ecece4', p.blueSign)
}

// 1101 E Central Ave — Ferti-Tex / Cen-Tex Ag west office, warehouse, and elevated silos (South side)
function fertiTexWest(scene: VoxelAssembly) {
  const f = frontage(scene, 1268.4, 19.5, true)
  f.patch(-24.0, 9.5, -33.0, 12.6, p.gravel)
  // Front beige gable office wing (before miguels but after sonic.png)
  f.wall(0.4, 0, 9.4, 11.4, 2.95, '#c6bda8')
  f.frontGable(0.4, 0, 9.9, 11.8, 2.92, 1.15, '#595854', '#c6bda8')
  f.glazing(-1.6, 1.1, 0, 1.1, 2.1, p.dark)
  f.glazing(1.8, 1.45, 0, 0.7, 1.35, p.dark)
  f.glazing(3.1, 1.45, 0, 0.7, 1.35, p.dark)
  // Rear white corrugated metal warehouse
  f.wall(0, -11.4, 10.5, 20.8, 4.25, '#dcdbd2')
  f.frontGable(0, -11.4, 10.9, 21.0, 4.22, 1.25, '#c6c5bc', '#dcdbd2')
  // Tall white vertical "FERTILIZER / SEED / CHEMICALS" pole sign
  f.part(-0.8, 2.85, 6.2, 0.16, 5.7, 0.16, '#2d2f30', true)
  f.part(-0.8, 4.35, 6.2, 1.95, 2.85, 0.24, '#e6e5dd')
  f.signDouble(-0.8, 5.15, 6.2, 1.82, 0.65, 0.24, 'FERTILIZER', '#6a7068', '#e6e5dd')
  f.signDouble(-0.8, 4.35, 6.2, 1.82, 0.65, 0.24, 'SEED', '#6a7068', '#e6e5dd')
  f.signDouble(-0.8, 3.55, 6.2, 1.82, 0.65, 0.24, 'CHEMICALS', '#6a7068', '#e6e5dd')
  // Iconic elevated silver grain/fertilizer hopper silos on steel truss legs (east/left of office!)
  f.silo(-13.8, 2.5, 2.1, 4.4, 3.2)
  f.silo(-13.8, -3.2, 2.1, 4.4, 3.2)
  f.silo(-11.2, -19.5, 1.9, 3.8, 2.8)
  f.silo(-16.2, -19.5, 1.9, 3.8, 2.8)
}

// Ferti-Tex east white metal warehouse & grain silos (South side)
function fertiTexEast(scene: VoxelAssembly) {
  const f = frontage(scene, 1301.6, 32.9, true)
  f.patch(-22.0, 16.0, -20.5, 28.5, p.gravel)
  f.wall(0, 0, 21.2, 19.2, 4.4, '#dcdbd3')
  f.frontGable(0, 0, 21.6, 19.6, 4.38, 1.65, '#c5c5bc', '#dcdbd3')
  // Roll-up warehouse bay doors facing North
  f.rollUpDoor(-4.5, 0, 4.4, 3.6, '#e6e5dd', '#bab9b0')
  f.rollUpDoor(4.8, 0, 4.0, 3.4, '#e6e5dd', '#bab9b0')
  // East cluster of large cylindrical silver grain silos (buildings right after sonic.png)
  f.silo(-14.6, -4.5, 2.4, 5.2, 2.6)
  f.silo(-18.4, -10.8, 2.2, 4.8, 2.2)
}

// 1199 E Central Ave — Small beige metal shop west of Sonic (South side)
function shopPastSonic(scene: VoxelAssembly) {
  const f = frontage(scene, 1345.0, 25.0, true)
  f.patch(-12.5, 14.0, -18.0, 24.0, p.concrete)
  f.wall(0, 0, 8.9, 17.5, 2.95, '#c9bfa8')
  f.slope(0, 0, 9.3, -17.7, 0.35, 3.35, 2.92, '#b6b4ab')
  f.part(0, 2.95, 0.36, 9.35, 0.14, 0.14, p.red)
  f.part(-4.65, 3.14, -8.65, 0.14, 0.14, 18.0, p.red)
  f.part(4.65, 3.14, -8.65, 0.14, 0.14, 18.0, p.red)
  // 3 front windows + yellow/red fascia sign above middle window
  for (const x of [-2.85, 0, 2.85]) f.glazing(x, 1.62, 0, 1.8, 1.15, p.dark, 2)
  f.sign(0, 2.46, 0.08, 4.2, 0.56, 'PRODUCE · MARKET', '#9b2b27', '#e3c75a')
  // East wall doors & windows (visible on right edge of Sonic photo 6599.jpg)
  f.glazingSide(-4.45, 1.12, -3.5, 1.05, 2.1, p.dark, 1, -1)
  f.glazingSide(-4.45, 1.55, -8.5, 3.2, 1.15, p.dark, 3, -1)
}

// 1202 E Central Ave — Sonic Drive-In (preserved from existing east-central-storefronts.ts)
function sonic(scene: VoxelAssembly) {
  const f = frontage(scene, 1377.4, 15.1, true)
  f.patch(-12.0, 10.9, -38, 16, '#898374')
  f.patch(-2.75, 3.25, 3, 15.3, '#777858', 0.08)
  f.curb(-2.75, 3.25, 15.3)
  f.wall(0, -2, 8.2, 31, 3.05, '#5d5a46')
  f.glazing(0, 1.69, -2, 6.9, 2.25, '#828476', 5)
  for (let i = -6; i < 6; i++) {
    const a = i * 0.74
    const b = (i + 1) * 0.74
    const arch = (x: number) => 3.45 + 1.65 * Math.sqrt(Math.max(0, 1 - (x / 4.75) ** 2))
    const panel = new BoxGeometry(Math.hypot(b - a, arch(b) - arch(a)) + 0.045, 0.13, 34.2)
    panel.rotateZ(Math.atan2(arch(b) - arch(a), b - a)).rotateY(f.yaw)
      .translate(...f.at((a + b) / 2, (arch(a) + arch(b)) / 2, -15.8))
    scene.surface(panel, '#7a8778')
  }
  for (const side of [-1, 1]) {
    const u = side * 6.95
    f.part(u, 2.76, -13.4, 4.67, 0.24, 30.8, '#c9c7b4')
    f.part(u, 2.79, 2.03, 4.73, 0.30, 0.17, '#d4ba5d')
    for (const x of [u - 2.27, u + 2.27]) f.part(x, 2.82, 2.11, 0.38, 0.33, 0.15, '#bb4d42')
    for (let i = 0; i < 7; i++) {
      const z = 1.2 - i * 4.33
      f.part(side * 4.92, 1.35, z, 0.13, 2.7, 0.13, '#b8433f', true)
      f.part(side * 5.15, 1.24, z - 0.6, 0.36, 0.79, 0.66, '#343a41')
      f.part(side * 5.345, 1.27, z - 0.6, 0.03, 0.63, 0.52, '#90a9a4')
      f.patch(u - 2.4, u + 2.4, z - 1.81, z - 1.72, p.parkingStripe, 0.083)
    }
  }
  f.part(2.25, 3.37, 12.7, 0.31, 6.74, 0.31, p.dark, true)
  f.part(2.25, 6.8, 12.7, 2.75, 1.32, 0.44, '#39413c')
  f.signDouble(2.25, 6.8, 12.7, 2.62, 0.95, 0.44, 'SONIC', '#a63832', '#d4c575')
  f.sign(0, 5.15, 1.38, 2.55, 0.72, 'SONIC', '#aa352c', '#d9bd5d')
}

// 1204 US-377 — 5-Bay Self-Serve Car Wash east of Sonic (South side, car wash right before sonic.png)
function fiveBayCarWash(scene: VoxelAssembly) {
  const f = frontage(scene, 1433.8, 24.2, true)
  f.patch(-22.5, 22.5, -13.0, 29.2, p.concrete)
  // East 2 tall RV/truck wash bays (negative u = left when looking South)
  for (const x of [-17.1, -11.5, -5.9]) {
    f.wall(x, 0, 0.46, 9.0, 3.15, '#b89f85')
    f.part(x, 3.9, -0.35, 0.18, 1.65, 0.18, '#c6c5be', true)
    f.part(x, 3.9, -8.65, 0.18, 1.65, 0.18, '#c6c5be', true)
  }
  f.part(-11.5, 4.78, -4.5, 11.8, 0.24, 9.3, '#cfc8b8', true)
  f.slope(-11.5, 0, 12.1, -0.35, 0.35, 5.72, 4.62, '#a73c37')
  f.slope(-11.5, -9.0, 12.1, -0.35, 0.35, 4.62, 5.72, '#a73c37')
  f.part(-11.5, 5.72, -4.5, 11.6, 0.14, 8.7, '#99978f')
  // Equipment room (between truck bays and car bays) with signature YELLOW arched awning
  f.wall(-3.6, 0, 4.4, 9.0, 3.35, '#b9aa8e')
  f.part(-3.6, 1.05, 0.06, 0.95, 2.05, 0.08, '#d4cba9')
  f.part(-2.35, 1.48, 0.08, 0.95, 0.65, 0.12, '#7d8180')
  f.slope(-3.6, 0, 3.6, -0.05, 0.72, 2.75, 2.38, '#d9b940')
  // West 3 standard drive-through car bays (positive u = right toward Sonic)
  for (const x of [-1.4, 4.7, 10.9, 17.0]) {
    f.wall(x, 0, 0.48, 9.0, 3.35, '#baa98d')
  }
  f.part(6.7, 3.45, -4.5, 22.8, 0.22, 9.2, '#d2cbb9', true)
  f.slope(6.7, 0, 23.2, -0.35, 0.35, 4.45, 3.35, '#a73c37')
  f.slope(6.7, -9.0, 23.2, -0.35, 0.35, 3.35, 4.45, '#a73c37')
  f.part(6.7, 4.45, -4.5, 22.6, 0.14, 8.6, '#99978f')
  // Coin vacuum posts between bays
  for (const vx of [1.8, 13.8]) f.part(vx, 0.65, 1.6, 0.65, 1.3, 0.55, '#c8b454', true)
}

// Closed bright-red-fascia thrift shop across from Grand Central Grocery (South side, 734276235)
function closedRedRoofShop(scene: VoxelAssembly) {
  const f = frontage(scene, 1483.5, 16.3, true)
  f.patch(-9.5, 34.0, -28.0, 24.5, p.concrete)
  // Main gray cinderblock retail body + west side bump-out
  f.wall(0, 0, 13.6, 27.6, 3.15, '#9d9d94')
  f.wall(9.2, -9.0, 5.2, 8.0, 3.0, '#9d9d94')
  // Bold tall bright-RED corrugated metal parapet/mansard across the front!
  f.part(0, 4.25, -0.25, 13.9, 2.25, 0.55, '#c03128', true)
  for (let x = -6.7; x <= 6.7; x += 0.42) f.part(x, 4.25, 0.05, 0.03, 2.22, 0.03, '#98231c')
  // Thin silver porch awning on slim metal posts
  f.part(0, 3.05, 0.85, 14.3, 0.1, 1.8, '#b6b8b3')
  for (const px of [-6.8, -2.2, 2.2, 6.8]) f.part(px, 1.52, 1.65, 0.08, 3.05, 0.08, '#5f5e59', true)
  // Dark storefront windows + pale boarded center door bay
  f.glazing(-4.2, 1.65, 0, 4.2, 1.85, p.dark, 3)
  f.part(0, 1.35, 0.06, 2.6, 2.7, 0.14, '#c7c8c0')
  f.glazing(4.2, 1.65, 0, 4.2, 1.85, p.dark, 3)
  // Flagpole in front
  f.part(0.6, 4.0, 3.2, 0.07, 8.0, 0.07, '#757774', true)
  // Weathered wooden privacy fence to the west/right
  f.part(16.2, 0.92, -1.8, 11.8, 1.85, 0.18, '#b7b6ad', true)
  // Tall roadside billboard further west/right (out of business thrift shop across from grand central.png)
  f.part(22.8, 2.55, 5.2, 0.42, 5.1, 0.42, '#5e4c3f', true)
  f.part(22.8, 6.1, 5.2, 8.4, 3.0, 0.36, '#484a48')
  f.signDouble(22.8, 6.1, 5.2, 8.0, 2.7, 0.36, 'COMANCHE COUNTY', '#ece7d5', '#4c6d56')
}

// Long white metal storage/garage building east of closed thrift shop (South side, 734276236)
function whiteStorageGarage(scene: VoxelAssembly) {
  const f = frontage(scene, 1499.7, 10.4, true)
  f.patch(-6.5, 7.0, -40.0, 20.0, p.gravel)
  f.wall(0, 0, 8.1, 39.3, 3.25, '#dcdbd2')
  f.frontGable(0, 0, 8.4, 39.6, 3.22, 0.72, '#c5c5bc', '#dcdbd2')
  f.rollUpDoor(-1.95, 0, 3.2, 2.55, '#e5e4dc', '#b7b6ad')
  f.rollUpDoor(1.95, 0, 3.2, 2.55, '#e5e4dc', '#b7b6ad')
}

// House across from Chicken Express (South side, 1107202771)
function houseAcrossChickenE(scene: VoxelAssembly) {
  const f = frontage(scene, 1539.4, 14.4, true)
  // Driveway apron & east garage drive
  f.patch(-12.5, 12.0, 14.5, 26.8, '#aba395', 0.068)
  f.patch(-11.5, -2.5, 0, 15.5, '#a49c8e', 0.072)
  // Main cream-white front-gabled ranch house with dark brick skirt
  f.wall(2.6, 0, 11.4, 13.2, 2.75, '#d5d1c2')
  f.part(2.6, 0.44, 0.05, 11.48, 0.88, 0.12, '#7c5b47')
  f.frontGable(2.6, 0, 11.9, 13.6, 2.72, 1.92, '#7d7366', '#d5d1c2')
  // Small gabled front porch over white door
  f.part(4.0, 1.06, 0.05, 1.02, 2.08, 0.1, '#e6e4dc')
  f.frontGable(4.0, 1.35, 2.8, 1.45, 2.48, 0.72, '#7d7366', '#d5d1c2')
  for (const px of [2.7, 5.3]) f.part(px, 1.24, 1.25, 0.1, 2.48, 0.1, '#d5d1c2')
  f.glazing(-0.2, 1.48, 0, 1.2, 1.15, '#59554e')
  f.glazing(6.6, 1.48, 0, 1.4, 1.15, '#59554e')
  // Dark green foundation bushes
  for (const bx of [-1.4, 0.6, 6.6]) f.part(bx, 0.55, 0.78, 1.65, 1.05, 1.05, '#344c31')
  // Lower attached east/left garage wing
  f.wall(-5.8, -1.2, 5.6, 9.4, 2.55, '#d5d1c2')
  f.frontGable(-5.8, -1.2, 5.9, 9.7, 2.52, 0.98, '#7d7366', '#d5d1c2')
  f.rollUpDoor(-5.8, -1.2, 3.6, 2.15, '#e2e0d7', '#b7b5aa')
  // Parked maroon pickup & white SUV in driveway (house across from chicken e.png)
  f.parkedCar(-6.8, 7.5, true, '#8c2e32', Math.PI + 0.18)
  f.parkedCar(-10.2, 6.2, false, '#dedcd4', Math.PI - 0.1)
  mapTree(scene, 1534.5, 9.0, 1.5, false, 0.86)
  mapTree(scene, 1543.1, 8.6, 1.37, false, 0.27)
  mapTree(scene, 1549.3, 11.2, 1.24, false, 1.58)
}

// Closed Durham's Grocery supermarket across from Chicken Express / east of Jones St (South side, 734276245)
function durhamsGrocery(scene: VoxelAssembly) {
  const f = frontage(scene, 1628.0, 55.1, true)
  // Massive concrete parking lot stretching north toward E Central Ave
  f.patch(-34.0, 34.0, -45.0, 62.0, '#b5ac9a')
  for (let x = -28; x <= 28; x += 3.2) f.patch(x, x + 0.08, 16.0, 22.0, '#d2cab6', 0.072)
  // Main 59.4m x 44.7m supermarket box: ribbed light beige lower wall + warm tan upper parapet
  f.wall(0, 0, 59.4, 44.7, 5.65, '#bdb9ac')
  f.part(0, 4.65, -22.35, 59.65, 2.02, 44.95, '#9d8662')
  for (let x = -29; x <= 29; x += 1.6) f.part(x, 1.85, 0.04, 0.05, 3.6, 0.05, '#a8a599')
  // Projecting taller caramel-tan central entrance tower (exact OSM footprint x=1612.3..1626.3 -> u=+8.7)
  f.wall(8.7, 5.1, 14.2, 5.2, 6.95, '#9b7f56')
  f.part(8.7, 7.02, 2.5, 14.5, 0.22, 5.45, '#7c6443')
  // Dark recessed automatic glass vestibule & entrance columns
  f.part(8.7, 1.55, 5.05, 10.6, 3.1, 0.45, '#25282a')
  f.glazing(8.7, 1.52, 5.15, 9.6, 2.85, '#3b3c3a', 6)
  for (const cx of [2.4, 15.0]) f.part(cx, 1.65, 4.95, 0.85, 3.3, 0.85, '#b59d78', true)
  // Signature "Durham's" oval/panel sign on entrance tower
  f.part(8.7, 5.2, 5.18, 6.4, 2.1, 0.14, '#e6e4dc')
  scene.sign(f.at(8.7, 5.2, 5.28), [6.1, 1.9], f.yaw, (ctx) => {
    ctx.fillStyle = '#e6e4dc'
    ctx.fillRect(0, 0, 512, 128)
    ctx.fillStyle = '#243a5e'
    ctx.font = 'italic bold 66px Georgia'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText("Durham's", 256, 56)
    ctx.fillStyle = '#b4322e'
    ctx.fillRect(148, 92, 216, 16)
    ctx.fillStyle = '#f2eee4'
    ctx.font = 'bold 14px Arial'
    ctx.fillText('MARKET PLACE', 256, 101)
  })
  // 3 tall black parking-lot light poles on yellow bollards (out of business store across from chicken e.png)
  f.lightPole(-15.5, 30.0, 9.5, true)
  f.lightPole(4.5, 34.0, 9.5, true)
  f.lightPole(25.0, 28.0, 9.5, true)
}

export const eastEastCentralModels = new Map<string, (scene: VoxelAssembly) => void>([
  // North side (1100-1300 block)
  ['1107203312', worthAutoShop],
  ['1107203313', worthGrayCottage],
  ['1107202874', liquorStore],
  ['1107202872', housePastGrandCentral],
  ['734276234', grandCentralGrocery],
  ['1107203310', grandCentralCarWash],
  ['734276248', chickenExpress],
  ['734276246', regencyInn],
  // South side (1100-1300 block)
  ['1107202751', fertiTexWest],
  ['734276240', fertiTexEast],
  ['1107202750', shopPastSonic],
  ['1107202749', sonic],
  ['734276237', fiveBayCarWash],
  ['734276235', closedRedRoofShop],
  ['734276236', whiteStorageGarage],
  ['1107202771', houseAcrossChickenE],
  ['734276245', durhamsGrocery],
])
