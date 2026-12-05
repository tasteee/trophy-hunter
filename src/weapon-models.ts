import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  DataTexture,
  DoubleSide,
  Group,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OctahedronGeometry,
  RingGeometry,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector3,
} from 'three'
import type { AmmoType, WeaponId, WorldPickupDef } from './weapons'
import { pickupAccentColor } from './weapons'

export type WeaponModelParts = {
  root: Group
  muzzle?: Vector3
  slide?: Group
  magazine?: Group
  bolt?: Group
  pin?: Group
  /** Arrow resting on the crossbow rail (hidden when unloaded). */
  arrow?: Group
  /** Local Y height of the sight line (for centering ADS). */
  sightY: number
}

export type WeaponAssetFactory = {
  createWeaponModel(id: WeaponId): WeaponModelParts
  createFistModel(side: 1 | -1): Group
  createAmmoModel(type: AmmoType): Group
  createPickupVisual(def: WorldPickupDef): {
    root: Group
    item: Group
    glow: Sprite
    ring: Mesh
    ringMaterial: MeshBasicMaterial
  }
  createThrownGrenade(): { root: Group; ledMaterial: MeshBasicMaterial }
  createMuzzleFlash(): Mesh
  dispose(): void
}

function createRadialGlowTexture(size = 64): DataTexture {
  const pixels = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5) * 2 / size - 1
      const ny = (y + 0.5) * 2 / size - 1
      const r = Math.hypot(nx, ny)
      const falloff = Math.max(0, 1 - r)
      const alpha = Math.pow(falloff, 2.2)
      const core = Math.pow(Math.max(0, 1 - r * 2.1), 2.5) * 0.65
      const index = (y * size + x) * 4
      pixels[index] = 255
      pixels[index + 1] = 255
      pixels[index + 2] = 255
      pixels[index + 3] = Math.min(255, Math.round(255 * (alpha * 0.72 + core)))
    }
  }
  const tex = new DataTexture(pixels, size, size)
  tex.needsUpdate = true
  return tex
}

export function createWeaponAssetFactory(): WeaponAssetFactory {
  const geometries: BufferGeometry[] = []
  const materials: Material[] = []
  const glowTexture = createRadialGlowTexture(64)

  const trackGeo = <T extends BufferGeometry>(g: T): T => {
    geometries.push(g)
    return g
  }
  const trackMat = <T extends Material>(m: T): T => {
    materials.push(m)
    return m
  }

  // Shared PBR materials matching the stylized voxel/tactical look
  const gunmetal = trackMat(new MeshStandardMaterial({ color: '#333840', roughness: 0.45, metalness: 0.65 }))
  const darkSteel = trackMat(new MeshStandardMaterial({ color: '#1f2329', roughness: 0.52, metalness: 0.55 }))
  const brushedSteel = trackMat(new MeshStandardMaterial({ color: '#9ca5b0', roughness: 0.25, metalness: 0.85 }))
  const katanaEdge = trackMat(new MeshStandardMaterial({
    color: '#dff4ff', roughness: 0.14, metalness: 0.92, emissive: '#69c9ff', emissiveIntensity: 0.28,
  }))
  const polymer = trackMat(new MeshStandardMaterial({ color: '#26292d', roughness: 0.82, metalness: 0.08 }))
  const olive = trackMat(new MeshStandardMaterial({ color: '#4d5d43', roughness: 0.74, metalness: 0.15 }))
  const oliveDark = trackMat(new MeshStandardMaterial({ color: '#384631', roughness: 0.78, metalness: 0.18 }))
  const brass = trackMat(new MeshStandardMaterial({ color: '#d4a64a', roughness: 0.34, metalness: 0.78 }))
  const crimsonWrap = trackMat(new MeshStandardMaterial({ color: '#7b222c', roughness: 0.88, metalness: 0.05 }))
  const woodStock = trackMat(new MeshStandardMaterial({ color: '#5c412d', roughness: 0.78, metalness: 0.08 }))
  const skinTone = trackMat(new MeshStandardMaterial({ color: '#d8a07a', roughness: 0.76, metalness: 0.04 }))
  const handWrap = trackMat(new MeshStandardMaterial({ color: '#ece5d8', roughness: 0.9, metalness: 0.02 }))
  const jacketSleeve = trackMat(new MeshStandardMaterial({ color: '#2b2d34', roughness: 0.84, metalness: 0.06 }))
  const scopeLens = trackMat(new MeshStandardMaterial({
    color: '#1f5f6d', roughness: 0.1, metalness: 0.4, emissive: '#2da5b8', emissiveIntensity: 0.45,
  }))
  const sightGreen = trackMat(new MeshBasicMaterial({ color: '#7dffb3' }))
  const sightRed = trackMat(new MeshBasicMaterial({ color: '#ff4b4b' }))
  const sightAmber = trackMat(new MeshBasicMaterial({ color: '#ffbe4a' }))

  const accentMaterials = new Map<string, MeshStandardMaterial>()
  function accentMat(hex: string) {
    let m = accentMaterials.get(hex)
    if (!m) {
      m = trackMat(new MeshStandardMaterial({
        color: hex, roughness: 0.4, metalness: 0.25, emissive: hex, emissiveIntensity: 0.45,
      }))
      accentMaterials.set(hex, m)
    }
    return m
  }

  // Shared primitive geometries (scaled per mesh)
  const unitBox = trackGeo(new BoxGeometry(1, 1, 1))
  const unitCyl = trackGeo(new CylinderGeometry(0.5, 0.5, 1, 12))
  const unitSphere = trackGeo(new SphereGeometry(0.5, 12, 10))
  const potionBody = trackGeo(new SphereGeometry(0.5, 8, 6))
  const pinRingGeo = trackGeo(new TorusGeometry(0.016, 0.0032, 8, 16))
  const pickupRingGeo = trackGeo(new RingGeometry(0.36, 0.48, 28))
  const flashGeo = trackGeo(new OctahedronGeometry(0.07, 0))
  const flashMat = trackMat(new MeshBasicMaterial({
    color: '#ffe89c', transparent: true, opacity: 0.92, blending: AdditiveBlending, depthWrite: false,
  }))

  function box(
    parent: Group,
    size: [number, number, number],
    pos: [number, number, number],
    mat: Material,
    rot?: [number, number, number],
  ) {
    const mesh = new Mesh(unitBox, mat)
    mesh.scale.set(...size)
    mesh.position.set(...pos)
    if (rot) mesh.rotation.set(...rot)
    parent.add(mesh)
    return mesh
  }

  function cyl(
    parent: Group,
    radius: number,
    length: number,
    pos: [number, number, number],
    mat: Material,
    rot?: [number, number, number],
  ) {
    const mesh = new Mesh(unitCyl, mat)
    mesh.scale.set(radius * 2, length, radius * 2)
    mesh.position.set(...pos)
    if (rot) mesh.rotation.set(...rot)
    parent.add(mesh)
    return mesh
  }

  function createFistModel(side: 1 | -1): Group {
    const root = new Group()
    // Jacket forearm extending back toward the camera (+Z)
    box(root, [0.086, 0.082, 0.24], [0, -0.028, 0.21], jacketSleeve, [0.14, 0, 0])
    // Wrist tape wrap
    box(root, [0.078, 0.072, 0.072], [0, -0.008, 0.068], handWrap, [0.08, 0, 0])
    box(root, [0.081, 0.016, 0.076], [0, 0.002, 0.068], crimsonWrap, [0.08, 0, 0])
    // Main clenched fist / metacarpals
    box(root, [0.092, 0.082, 0.092], [0, 0.006, -0.008], skinTone)
    // Knuckle wrap strip across the front of the hand
    box(root, [0.096, 0.052, 0.042], [0, 0.014, -0.024], handWrap)
    // Four curled fingers along the front face
    for (let i = 0; i < 4; i++) {
      const fx = (-0.032 + i * 0.0215) * side
      box(root, [0.018, 0.056, 0.034], [fx, -0.008, -0.054], skinTone, [0.18, 0, 0])
    }
    // Thumb tucked across the inner side of the fist
    box(root, [0.032, 0.036, 0.058], [-0.046 * side, -0.016, -0.026], skinTone, [0.1, 0.22 * side, -0.25 * side])
    return root
  }

  function buildKatana(): WeaponModelParts {
    const root = new Group()
    // Hilt (tsuka) along +Z -> 0, blade extending forward along -Z
    box(root, [0.026, 0.036, 0.24], [0, 0, 0.14], polymer)
    // Diamond wrap bands
    for (let i = 0; i < 6; i++) {
      box(root, [0.03, 0.04, 0.016], [0, 0, 0.05 + i * 0.034], crimsonWrap)
    }
    // Pommel cap (kashira)
    box(root, [0.032, 0.042, 0.022], [0, 0, 0.268], brass)
    // Handguard (tsuba)
    cyl(root, 0.044, 0.012, [0, 0, 0.018], brass, [Math.PI / 2, 0, 0])
    // Collar (habaki)
    box(root, [0.018, 0.032, 0.03], [0, 0.002, -0.004], brass)
    // Gently curved segmented blade (back spine + bright edge)
    const segments = 5
    const segLen = 0.15
    for (let i = 0; i < segments; i++) {
      const z = -0.09 - i * segLen
      const curveY = i * i * 0.0024
      const pitch = i * 0.018
      const taper = 1 - i * 0.08
      box(root, [0.009, 0.024 * taper, segLen + 0.006], [0, curveY + 0.004, z], brushedSteel, [pitch, 0, 0])
      box(root, [0.005, 0.012 * taper, segLen + 0.006], [0, curveY - 0.01 * taper, z], katanaEdge, [pitch, 0, 0])
    }
    // Kissaki (tip)
    box(root, [0.006, 0.018, 0.07], [0, 0.055, -0.84], katanaEdge, [0.16, 0, 0])

    return { root, sightY: 0 }
  }

  function buildPistol(): WeaponModelParts {
    const root = new Group()
    // Grip & lower receiver
    box(root, [0.034, 0.105, 0.052], [0, -0.038, 0.022], polymer, [0.22, 0, 0])
    box(root, [0.036, 0.028, 0.195], [0, 0.012, -0.055], polymer)
    // Trigger guard & trigger
    box(root, [0.014, 0.006, 0.056], [0, -0.028, -0.048], darkSteel)
    box(root, [0.014, 0.028, 0.006], [0, -0.012, -0.074], darkSteel)
    box(root, [0.006, 0.02, 0.007], [0, -0.01, -0.042], brushedSteel, [-0.28, 0, 0])

    // Removable magazine inside grip
    const magazine = new Group()
    box(magazine, [0.025, 0.095, 0.038], [0, -0.046, 0.024], darkSteel, [0.22, 0, 0])
    box(magazine, [0.032, 0.012, 0.048], [0, -0.094, 0.034], gunmetal, [0.22, 0, 0])
    root.add(magazine)

    // Barrel
    cyl(root, 0.009, 0.21, [0, 0.039, -0.08], brushedSteel, [Math.PI / 2, 0, 0])

    // Reciprocating top slide + glowing iron sights
    const slide = new Group()
    box(slide, [0.039, 0.036, 0.235], [0, 0.04, -0.068], gunmetal)
    // Ejection port cutout accent
    box(slide, [0.041, 0.016, 0.045], [0, 0.048, -0.045], darkSteel)
    // Rear sight notch (two posts with glowing green dots)
    box(slide, [0.009, 0.014, 0.012], [-0.012, 0.064, 0.034], darkSteel)
    box(slide, [0.009, 0.014, 0.012], [0.012, 0.064, 0.034], darkSteel)
    box(slide, [0.0045, 0.0045, 0.003], [-0.012, 0.065, 0.041], sightGreen)
    box(slide, [0.0045, 0.0045, 0.003], [0.012, 0.065, 0.041], sightGreen)
    // Front sight post with bright amber dot
    box(slide, [0.006, 0.015, 0.012], [0, 0.065, -0.172], darkSteel)
    box(slide, [0.0045, 0.0055, 0.003], [0, 0.067, -0.165], sightAmber)
    root.add(slide)

    return {
      root,
      slide,
      magazine,
      muzzle: new Vector3(0, 0.04, -0.2),
      sightY: 0.066,
    }
  }

  function buildShotgun(): WeaponModelParts {
    const root = new Group()
    // Classic wood stock + rubber buttpad
    box(root, [0.044, 0.088, 0.24], [0, -0.022, 0.23], woodStock, [0.1, 0, 0])
    box(root, [0.047, 0.096, 0.024], [0, -0.032, 0.35], polymer, [0.1, 0, 0])
    // Steel receiver + ejection port
    box(root, [0.052, 0.068, 0.22], [0, 0.016, 0.02], gunmetal)
    box(root, [0.054, 0.024, 0.068], [0.002, 0.028, 0.0], darkSteel)
    // Trigger guard
    box(root, [0.014, 0.008, 0.062], [0, -0.032, 0.052], darkSteel)
    // Heavy 12-gauge top barrel + under-barrel magazine tube
    cyl(root, 0.016, 0.56, [0, 0.036, -0.35], gunmetal, [Math.PI / 2, 0, 0])
    cyl(root, 0.014, 0.48, [0, 0.004, -0.31], darkSteel, [Math.PI / 2, 0, 0])
    // Barrel clamp
    box(root, [0.038, 0.052, 0.024], [0, 0.02, -0.49], darkSteel)
    // Side saddle holding 4 red-and-brass 12ga shells on the left side of receiver
    box(root, [0.012, 0.036, 0.12], [-0.031, 0.016, 0.01], polymer)
    for (let i = 0; i < 4; i++) {
      const sz = -0.034 + i * 0.024
      cyl(root, 0.008, 0.036, [-0.038, 0.02, sz], crimsonWrap)
      cyl(root, 0.0082, 0.012, [-0.038, 0.04, sz], brass)
    }
    // Ghost-ring rear sight & brass bead front sight
    box(root, [0.026, 0.022, 0.012], [0, 0.06, 0.09], darkSteel)
    box(root, [0.006, 0.012, 0.012], [0, 0.058, -0.6], brass)
    box(root, [0.005, 0.005, 0.004], [0, 0.065, -0.598], sightAmber)

    // Reciprocating wooden pump forend (uses slide group for pump animation!)
    const slide = new Group()
    box(slide, [0.052, 0.052, 0.21], [0, 0.0, -0.25], woodStock)
    for (let i = 0; i < 5; i++) {
      box(slide, [0.055, 0.048, 0.01], [0, 0.0, -0.32 + i * 0.034], polymer)
    }
    root.add(slide)

    return {
      root,
      slide,
      muzzle: new Vector3(0, 0.036, -0.64),
      sightY: 0.064,
    }
  }

  function buildCrossbow(): WeaponModelParts {
    const root = new Group()
    // Tactical skeletonized stock & main flight rail
    box(root, [0.04, 0.075, 0.22], [0, -0.018, 0.2], polymer)
    box(root, [0.044, 0.088, 0.022], [0, -0.02, 0.31], darkSteel)
    box(root, [0.034, 0.092, 0.046], [0, -0.058, 0.065], polymer, [0.22, 0, 0])
    box(root, [0.044, 0.044, 0.56], [0, 0.016, -0.15], darkSteel)
    // Flight groove accent strips along the rail
    box(root, [0.048, 0.012, 0.44], [0, 0.038, -0.19], gunmetal)
    box(root, [0.05, 0.008, 0.16], [0, 0.022, -0.14], accentMat('#b388ff'))
    // Front stirrup
    box(root, [0.09, 0.012, 0.012], [0, 0.012, -0.49], darkSteel)
    box(root, [0.012, 0.012, 0.07], [-0.042, 0.012, -0.455], darkSteel)
    box(root, [0.012, 0.012, 0.07], [0.042, 0.012, -0.455], darkSteel)
    // Curved bow limbs (left and right prod swept back cleanly)
    box(root, [0.25, 0.026, 0.038], [-0.135, 0.026, -0.39], woodStock, [0, 0.36, 0.04])
    box(root, [0.25, 0.026, 0.038], [0.135, 0.026, -0.39], woodStock, [0, -0.36, -0.04])
    box(root, [0.16, 0.02, 0.028], [-0.305, 0.028, -0.31], polymer, [0, 0.58, 0.05])
    box(root, [0.16, 0.02, 0.028], [0.305, 0.028, -0.31], polymer, [0, -0.58, -0.05])
    // Limb tip cams
    cyl(root, 0.02, 0.028, [-0.375, 0.03, -0.265], gunmetal)
    cyl(root, 0.02, 0.028, [0.375, 0.03, -0.265], gunmetal)

    // Bowstring (uses slide group so it snaps forward when fired and pulls back on reload!)
    const slide = new Group()
    box(slide, [0.38, 0.004, 0.004], [-0.185, 0.034, -0.17], handWrap, [0, 0.44, 0])
    box(slide, [0.38, 0.004, 0.004], [0.185, 0.034, -0.17], handWrap, [0, -0.44, 0])
    root.add(slide)

    // Loaded crossbow bolt/arrow resting on the rail
    const arrow = new Group()
    cyl(arrow, 0.0055, 0.44, [0, 0.048, -0.24], brushedSteel, [Math.PI / 2, 0, 0])
    // Broadhead steel tip
    box(arrow, [0.022, 0.006, 0.055], [0, 0.048, -0.47], katanaEdge)
    box(arrow, [0.006, 0.022, 0.055], [0, 0.048, -0.47], katanaEdge)
    // Violet fletching vanes
    box(arrow, [0.026, 0.003, 0.06], [0, 0.048, -0.06], accentMat('#b388ff'))
    box(arrow, [0.003, 0.024, 0.06], [0, 0.055, -0.06], accentMat('#b388ff'))
    root.add(arrow)

    // Open fiber-optic sight rail
    box(root, [0.034, 0.012, 0.09], [0, 0.056, 0.01], darkSteel)
    box(root, [0.006, 0.036, 0.024], [-0.016, 0.078, 0.01], darkSteel)
    box(root, [0.006, 0.036, 0.024], [0.016, 0.078, 0.01], darkSteel)
    box(root, [0.038, 0.006, 0.024], [0, 0.096, 0.01], darkSteel)
    box(root, [0.0045, 0.0045, 0.004], [0, 0.079, 0.01], sightGreen)

    return {
      root,
      slide,
      arrow,
      muzzle: new Vector3(0, 0.048, -0.49),
      sightY: 0.079,
    }
  }

  function buildMachineGun(): WeaponModelParts {
    const root = new Group()
    // Stock
    box(root, [0.044, 0.088, 0.19], [0, -0.008, 0.215], polymer)
    box(root, [0.048, 0.102, 0.025], [0, -0.012, 0.308], darkSteel)
    // Main receiver
    box(root, [0.056, 0.072, 0.31], [0, 0.018, -0.02], gunmetal)
    // Top Picatinny rail
    box(root, [0.032, 0.012, 0.34], [0, 0.058, -0.05], darkSteel)
    // Pistol grip & angled foregrip
    box(root, [0.036, 0.105, 0.05], [0, -0.055, 0.065], polymer, [0.24, 0, 0])
    box(root, [0.034, 0.085, 0.042], [0, -0.048, -0.255], polymer, [-0.12, 0, 0])
    // Ventilated handguard / shroud
    box(root, [0.052, 0.062, 0.26], [0, 0.022, -0.28], darkSteel)
    for (let i = 0; i < 4; i++) {
      box(root, [0.055, 0.014, 0.032], [0, 0.024, -0.19 - i * 0.058], olive)
    }
    // Heavy barrel + muzzle compensator
    cyl(root, 0.014, 0.26, [0, 0.028, -0.46], gunmetal, [Math.PI / 2, 0, 0])
    cyl(root, 0.02, 0.065, [0, 0.028, -0.585], darkSteel, [Math.PI / 2, 0, 0])

    // Open reflex sight (holo frame + glowing red dot at y = 0.095)
    box(root, [0.042, 0.014, 0.062], [0, 0.069, -0.03], darkSteel)
    box(root, [0.007, 0.042, 0.034], [-0.019, 0.094, -0.03], darkSteel)
    box(root, [0.007, 0.042, 0.034], [0.019, 0.094, -0.03], darkSteel)
    box(root, [0.045, 0.007, 0.034], [0, 0.115, -0.03], darkSteel)
    box(root, [0.0045, 0.0045, 0.004], [0, 0.095, -0.03], sightRed)

    // Charging bolt handle
    const bolt = new Group()
    box(bolt, [0.032, 0.012, 0.024], [0.034, 0.038, -0.075], brushedSteel)
    root.add(bolt)

    // Curved 30-round box magazine
    const magazine = new Group()
    box(magazine, [0.034, 0.115, 0.064], [0, -0.062, -0.105], darkSteel, [-0.1, 0, 0])
    box(magazine, [0.033, 0.09, 0.06], [0, -0.148, -0.12], darkSteel, [-0.28, 0, 0])
    box(magazine, [0.037, 0.012, 0.064], [0, -0.115, -0.112], accentMat('#eb6c44'), [-0.18, 0, 0])
    root.add(magazine)

    return {
      root,
      magazine,
      bolt,
      muzzle: new Vector3(0, 0.028, -0.63),
      sightY: 0.095,
    }
  }

  function buildSniper(): WeaponModelParts {
    const root = new Group()
    // Precision stock + cheek rest
    box(root, [0.046, 0.09, 0.25], [0, -0.014, 0.22], olive)
    box(root, [0.042, 0.028, 0.12], [0, 0.038, 0.205], polymer)
    box(root, [0.048, 0.096, 0.024], [0, -0.014, 0.345], darkSteel)
    // Grip
    box(root, [0.036, 0.098, 0.048], [0, -0.056, 0.08], polymer, [0.22, 0, 0])
    // Long chassis & receiver
    box(root, [0.052, 0.064, 0.36], [0, 0.014, -0.04], olive)
    box(root, [0.048, 0.046, 0.24], [0, 0.036, -0.03], gunmetal)
    // Long free-float barrel + heavy muzzle brake
    cyl(root, 0.013, 0.56, [0, 0.036, -0.49], gunmetal, [Math.PI / 2, 0, 0])
    box(root, [0.034, 0.03, 0.072], [0, 0.036, -0.785], darkSteel)
    // Folded bipod legs
    cyl(root, 0.008, 0.18, [-0.026, -0.01, -0.34], darkSteel, [Math.PI / 2 - 0.1, 0, 0])
    cyl(root, 0.008, 0.18, [0.026, -0.01, -0.34], darkSteel, [Math.PI / 2 - 0.1, 0, 0])

    // Telescopic scope + dual mount rings
    box(root, [0.032, 0.036, 0.024], [0, 0.072, -0.09], darkSteel)
    box(root, [0.032, 0.036, 0.024], [0, 0.072, 0.04], darkSteel)
    cyl(root, 0.019, 0.26, [0, 0.102, -0.03], darkSteel, [Math.PI / 2, 0, 0])
    // Front objective bell & rear eyepiece
    cyl(root, 0.028, 0.095, [0, 0.102, -0.19], darkSteel, [Math.PI / 2, 0, 0])
    cyl(root, 0.024, 0.065, [0, 0.102, 0.115], darkSteel, [Math.PI / 2, 0, 0])
    // Glass lens caps
    cyl(root, 0.024, 0.006, [0, 0.102, -0.236], scopeLens, [Math.PI / 2, 0, 0])
    cyl(root, 0.02, 0.006, [0, 0.102, 0.146], scopeLens, [Math.PI / 2, 0, 0])
    // Elevation turret
    cyl(root, 0.011, 0.022, [0, 0.124, -0.03], accentMat('#3ec7a6'))

    // Animated bolt-action handle
    const bolt = new Group()
    bolt.position.set(0.026, 0.04, 0.035)
    cyl(bolt, 0.006, 0.045, [0.018, -0.006, 0], brushedSteel, [0, 0, Math.PI / 2 + 0.35])
    const knob = new Mesh(unitSphere, darkSteel)
    knob.scale.setScalar(0.019)
    knob.position.set(0.04, -0.014, 0)
    bolt.add(knob)
    root.add(bolt)

    // Short 5-round box magazine
    const magazine = new Group()
    box(magazine, [0.034, 0.078, 0.078], [0, -0.045, -0.08], darkSteel)
    box(magazine, [0.037, 0.01, 0.08], [0, -0.084, -0.08], accentMat('#3ec7a6'))
    root.add(magazine)

    return {
      root,
      bolt,
      magazine,
      muzzle: new Vector3(0, 0.036, -0.83),
      sightY: 0.102,
    }
  }

  function buildGrenadeMesh(): WeaponModelParts {
    const root = new Group()
    // Segmented frag body
    const body = new Mesh(unitSphere, olive)
    body.scale.set(0.076, 0.095, 0.076)
    root.add(body)
    // Horizontal fragmentation bands
    for (const y of [-0.022, 0, 0.022]) {
      cyl(root, 0.041, 0.007, [0, y, 0], oliveDark)
    }
    // Bright tactical stripe
    cyl(root, 0.0415, 0.011, [0, 0.011, 0], accentMat('#90d857'))
    // Fuse neck & cap
    cyl(root, 0.016, 0.026, [0, 0.056, 0], gunmetal)
    box(root, [0.026, 0.016, 0.026], [0, 0.072, 0], brushedSteel)
    // Spoon lever curving down the side
    box(root, [0.014, 0.012, 0.042], [0, 0.076, 0.015], oliveDark)
    box(root, [0.014, 0.074, 0.008], [0, 0.036, 0.042], oliveDark, [-0.14, 0, 0])
    // Pull pin ring
    const pin = new Group()
    pin.position.set(0.024, 0.068, 0)
    const ring = new Mesh(pinRingGeo, brass)
    pin.add(ring)
    root.add(pin)

    return { root, pin, sightY: 0 }
  }

  function createAmmoModel(type: AmmoType): Group {
    const root = new Group()
    if (type === 'pistol') {
      box(root, [0.24, 0.14, 0.16], [0, 0, 0], darkSteel)
      box(root, [0.246, 0.034, 0.166], [0, 0.01, 0], accentMat('#f0b650'))
      // Visible brass cartridges peeking along top tray
      for (let i = -2; i <= 2; i++) {
        cyl(root, 0.012, 0.045, [i * 0.038, 0.088, 0], brass)
      }
    } else if (type === 'shotgun') {
      // Box of 12-gauge shells with red/brass shells poking out the top
      box(root, [0.28, 0.15, 0.18], [0, 0, 0], darkSteel)
      box(root, [0.288, 0.038, 0.188], [0, 0.008, 0], accentMat('#e8833a'))
      for (let i = -2; i <= 2; i++) {
        cyl(root, 0.015, 0.052, [i * 0.044, 0.092, -0.032], crimsonWrap)
        cyl(root, 0.0154, 0.016, [i * 0.044, 0.116, -0.032], brass)
        cyl(root, 0.015, 0.052, [i * 0.044, 0.092, 0.032], crimsonWrap)
        cyl(root, 0.0154, 0.016, [i * 0.044, 0.116, 0.032], brass)
      }
    } else if (type === 'arrow') {
      // Leather quiver bundle packed with crossbow arrows
      cyl(root, 0.08, 0.24, [0, -0.03, 0], woodStock, [0.22, 0, 0.18])
      cyl(root, 0.084, 0.038, [0, -0.02, 0], accentMat('#b388ff'), [0.22, 0, 0.18])
      for (const [ax, az] of [[-0.028, -0.02], [0.028, -0.018], [0, 0.026], [-0.018, 0.018], [0.02, 0.02]]) {
        cyl(root, 0.007, 0.24, [ax, 0.11, az], brushedSteel, [0.22, 0, 0.18])
        box(root, [0.028, 0.045, 0.006], [ax, 0.21, az], accentMat('#b388ff'), [0.22, 0, 0.18])
      }
    } else if (type === 'rifle') {
      box(root, [0.34, 0.18, 0.2], [0, 0, 0], oliveDark)
      box(root, [0.35, 0.028, 0.21], [0, 0.086, 0], olive)
      box(root, [0.346, 0.036, 0.206], [0, 0.0, 0], accentMat('#eb6c44'))
      // Handle & latches
      box(root, [0.12, 0.018, 0.024], [0, 0.11, 0], darkSteel)
      box(root, [0.032, 0.06, 0.018], [-0.1, 0.04, 0.104], gunmetal)
      box(root, [0.032, 0.06, 0.018], [0.1, 0.04, 0.104], gunmetal)
    } else if (type === 'sniper') {
      box(root, [0.38, 0.11, 0.22], [0, 0, 0], gunmetal)
      box(root, [0.388, 0.024, 0.228], [0, 0.018, 0], accentMat('#3ec7a6'))
      // Three large brass .308 rounds displayed on lid
      for (const z of [-0.045, 0, 0.045]) {
        cyl(root, 0.012, 0.16, [0, 0.068, z], brass, [0, 0, Math.PI / 2])
      }
    } else {
      // Grenade pack (two frags sitting in a carrier tray)
      box(root, [0.28, 0.075, 0.18], [0, -0.055, 0], woodStock)
      box(root, [0.286, 0.022, 0.186], [0, -0.055, 0], accentMat('#90d857'))
      for (const x of [-0.068, 0.068]) {
        const mini = buildGrenadeMesh().root
        mini.position.set(x, 0.03, 0)
        mini.scale.setScalar(1.15)
        root.add(mini)
      }
    }
    return root
  }

  function createWeaponModel(id: WeaponId): WeaponModelParts {
    switch (id) {
      case 'fists':
        return { root: createFistModel(1), sightY: 0 }
      case 'katana':
        return buildKatana()
      case 'pistol':
        return buildPistol()
      case 'shotgun':
        return buildShotgun()
      case 'machine-gun':
        return buildMachineGun()
      case 'sniper':
        return buildSniper()
      case 'crossbow':
        return buildCrossbow()
      case 'grenade':
        return buildGrenadeMesh()
    }
  }

  function createPickupVisual(def: WorldPickupDef) {
    const root = new Group()
    const accent = pickupAccentColor(def)

    const item = new Group()
    if (def.kind === 'weapon' && def.weaponId) {
      const built = createWeaponModel(def.weaponId)
      const visual = built.root
      // Scale & center silhouettes so every floating world pickup is immediately readable
      if (def.weaponId === 'katana') {
        visual.scale.setScalar(1.15)
        visual.position.set(0, 0, 0.34)
        visual.rotation.set(-0.22, 0, 0.35)
      } else if (def.weaponId === 'pistol') {
        visual.scale.setScalar(1.9)
        visual.position.set(0, -0.02, 0.1)
        visual.rotation.set(0.08, 0, 0.14)
      } else if (def.weaponId === 'shotgun') {
        visual.scale.setScalar(1.25)
        visual.position.set(0, 0, 0.18)
        visual.rotation.set(0.08, 0, 0.16)
      } else if (def.weaponId === 'machine-gun') {
        visual.scale.setScalar(1.3)
        visual.position.set(0, 0, 0.2)
        visual.rotation.set(0.08, 0, 0.16)
      } else if (def.weaponId === 'sniper') {
        visual.scale.setScalar(1.18)
        visual.position.set(0, 0, 0.24)
        visual.rotation.set(0.08, 0, 0.14)
      } else if (def.weaponId === 'crossbow') {
        visual.scale.setScalar(1.25)
        visual.position.set(0, 0, 0.14)
        visual.rotation.set(0.16, 0, 0.12)
      } else if (def.weaponId === 'grenade') {
        visual.scale.setScalar(2.4)
        visual.rotation.set(0.14, 0, 0.2)
      }
      item.add(visual)
    } else if (def.kind === 'health') {
      const flask = new Mesh(potionBody, accentMat(accent))
      flask.scale.set(0.36, 0.4, 0.26)
      flask.position.y = -0.065
      item.add(flask)
      cyl(item, 0.083, 0.14, [0, 0.142, 0], accentMat(accent))
      cyl(item, 0.092, 0.075, [0, 0.224, 0], woodStock)
      for (const sign of [-1, 1]) {
        box(item, [0.14, 0.04, 0.016], [0, -0.052, sign * 0.126], handWrap)
        box(item, [0.04, 0.14, 0.016], [0, -0.052, sign * 0.126], handWrap)
      }
    } else if (def.ammoType) {
      const boxModel = createAmmoModel(def.ammoType)
      boxModel.scale.setScalar(1.32)
      boxModel.rotation.set(0.12, 0, 0.08)
      item.add(boxModel)
    }
    root.add(item)

    // Glowing halo aura behind the floating item
    const glowMat = trackMat(new SpriteMaterial({
      map: glowTexture,
      color: accent,
      transparent: true,
      opacity: 0.72,
      blending: AdditiveBlending,
      depthWrite: false,
    }))
    const glow = new Sprite(glowMat)
    glow.scale.setScalar(def.kind === 'weapon' ? 1.48 : 1.15)
    root.add(glow)

    // Ground glow ring right beneath the pickup
    const ringMaterial = trackMat(new MeshBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0.5,
      side: DoubleSide,
      blending: AdditiveBlending,
      depthWrite: false,
    }))
    const ring = new Mesh(pickupRingGeo, ringMaterial)
    ring.rotation.x = -Math.PI / 2
    ring.position.y = -0.82
    root.add(ring)

    return { root, item, glow, ring, ringMaterial }
  }

  function createThrownGrenade() {
    const built = buildGrenadeMesh()
    built.root.scale.setScalar(1.45)
    const ledMaterial = new MeshBasicMaterial({ color: '#ff3b3b' })
    const led = new Mesh(unitSphere, ledMaterial)
    led.scale.setScalar(0.022)
    led.position.set(0, 0.082, 0)
    built.root.add(led)
    return { root: built.root, ledMaterial }
  }

  function createMuzzleFlash() {
    const mesh = new Mesh(flashGeo, flashMat)
    mesh.visible = false
    return mesh
  }

  return {
    createWeaponModel,
    createFistModel,
    createAmmoModel,
    createPickupVisual,
    createThrownGrenade,
    createMuzzleFlash,
    dispose() {
      glowTexture.dispose()
      for (const g of geometries) g.dispose()
      for (const m of materials) m.dispose()
    },
  }
}
