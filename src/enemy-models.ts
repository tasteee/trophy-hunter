import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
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

export type SoldierBodyType = 'short' | 'standard' | 'tall' | 'heavy'
export type SoldierLoadout = 'musket' | 'katana' | 'grenadier'

export type BodyDimensions = {
  heightScale: number
  widthScale: number
  bellyDepth: number
  hipHeight: number
  headHeight: number
  bodyRadius: number
}

export const BODY_DIMENSIONS: Record<SoldierBodyType, BodyDimensions> = {
  short: {
    heightScale: 0.78,
    widthScale: 0.94,
    bellyDepth: 1.0,
    hipHeight: 0.74,
    headHeight: 1.32,
    bodyRadius: 0.36,
  },
  standard: {
    heightScale: 1.0,
    widthScale: 1.0,
    bellyDepth: 1.0,
    hipHeight: 0.94,
    headHeight: 1.67,
    bodyRadius: 0.39,
  },
  tall: {
    heightScale: 1.24,
    widthScale: 0.92,
    bellyDepth: 0.94,
    hipHeight: 1.16,
    headHeight: 2.06,
    bodyRadius: 0.39,
  },
  heavy: {
    heightScale: 0.98,
    widthScale: 1.42,
    bellyDepth: 1.62,
    hipHeight: 0.91,
    headHeight: 1.64,
    bodyRadius: 0.54,
  },
}

export type SoldierRig = {
  root: Group
  pelvis: Group
  torso: Group
  head: Group
  leftShoulder: Group
  leftElbow: Group
  rightShoulder: Group
  rightElbow: Group
  leftHip: Group
  leftKnee: Group
  rightHip: Group
  rightKnee: Group
  weaponProp: Group
  muzzleLocal: Vector3
  muzzleFlash: Mesh
  slashArc: Mesh
  slashArcMat: MeshBasicMaterial
  bugle: Group
  labelSprite: Sprite
  dims: BodyDimensions
  updateLabel: (
    hpRatio: number,
    engaged: boolean,
    callingBackup: boolean,
    tag?: string,
    alertSymbol?: '!!' | '?' | null,
    suspicion?: number,
  ) => void
  disposeLabel: () => void
}

export type EnemyAssetFactory = {
  createSoldierRig(bodyType: SoldierBodyType, loadout: SoldierLoadout): SoldierRig
  createShockRing(): { mesh: Mesh; material: MeshBasicMaterial }
  createEnemyGrenade(blastRadius: number): {
    mesh: Group
    ledMaterial: MeshBasicMaterial
    warnRing: Mesh
    warnRingMat: MeshBasicMaterial
  }
  dispose(): void
}

export function createEnemyAssetFactory(): EnemyAssetFactory {
  const geometries: BufferGeometry[] = []
  const materials: Material[] = []

  const trackGeo = <T extends BufferGeometry>(g: T): T => {
    geometries.push(g)
    return g
  }
  const trackMat = <T extends Material>(m: T): T => {
    materials.push(m)
    return m
  }

  // Authentic Confederate-styled uniform palette
  const coatGray = trackMat(new MeshStandardMaterial({ color: '#737980', roughness: 0.85, metalness: 0.06 }))
  const coatDark = trackMat(new MeshStandardMaterial({ color: '#585e66', roughness: 0.88, metalness: 0.05 }))
  const trousersGray = trackMat(new MeshStandardMaterial({ color: '#5f656e', roughness: 0.86, metalness: 0.04 }))
  const goldTrim = trackMat(new MeshStandardMaterial({ color: '#cda542', roughness: 0.55, metalness: 0.35 }))
  const brass = trackMat(new MeshStandardMaterial({ color: '#ddb450', roughness: 0.32, metalness: 0.8 }))
  const leather = trackMat(new MeshStandardMaterial({ color: '#463022', roughness: 0.78, metalness: 0.1 }))
  const bootBlack = trackMat(new MeshStandardMaterial({ color: '#1f1e20', roughness: 0.65, metalness: 0.15 }))
  const skin = trackMat(new MeshStandardMaterial({ color: '#d7a98a', roughness: 0.75, metalness: 0.02 }))
  const beardBrown = trackMat(new MeshStandardMaterial({ color: '#4c3829', roughness: 0.9, metalness: 0.02 }))
  const wood = trackMat(new MeshStandardMaterial({ color: '#6b462b', roughness: 0.76, metalness: 0.08 }))
  const iron = trackMat(new MeshStandardMaterial({ color: '#393f47', roughness: 0.42, metalness: 0.7 }))
  const bayonetSteel = trackMat(new MeshStandardMaterial({ color: '#c4cdd6', roughness: 0.25, metalness: 0.9 }))
  const katanaEdge = trackMat(new MeshStandardMaterial({
    color: '#dff4ff', roughness: 0.15, metalness: 0.92, emissive: '#69c9ff', emissiveIntensity: 0.32,
  }))
  const crimsonWrap = trackMat(new MeshStandardMaterial({ color: '#8a232d', roughness: 0.85, metalness: 0.06 }))
  const grenadeOlive = trackMat(new MeshStandardMaterial({ color: '#4b5e40', roughness: 0.72, metalness: 0.18 }))
  const grenadeBand = trackMat(new MeshStandardMaterial({
    color: '#ff6d4d', roughness: 0.4, metalness: 0.2, emissive: '#ff4838', emissiveIntensity: 0.45,
  }))

  const unitBox = trackGeo(new BoxGeometry(1, 1, 1))
  const unitCyl = trackGeo(new CylinderGeometry(0.5, 0.5, 1, 10))
  const unitSphere = trackGeo(new SphereGeometry(0.5, 12, 10))
  const flashGeo = trackGeo(new OctahedronGeometry(0.11, 0))
  const flashMat = trackMat(new MeshBasicMaterial({
    color: '#ffdf88',
    transparent: true,
    opacity: 0.94,
    blending: AdditiveBlending,
    depthWrite: false,
  }))
  const shockRingGeo = trackGeo(new RingGeometry(0.28, 0.44, 24))
  const slashArcGeo = trackGeo(new TorusGeometry(0.75, 0.04, 6, 20, Math.PI * 0.85))
  const warnRingGeoCache = new Map<number, RingGeometry>()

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

  function createMiniGrenade(parent: Group, pos: [number, number, number], scale = 1) {
    const g = new Group()
    g.position.set(...pos)
    g.scale.setScalar(scale)
    const body = new Mesh(unitSphere, grenadeOlive)
    body.scale.set(0.09, 0.11, 0.09)
    g.add(body)
    cyl(g, 0.048, 0.015, [0, 0.012, 0], grenadeBand)
    cyl(g, 0.018, 0.032, [0, 0.068, 0], iron)
    parent.add(g)
    return g
  }

  function createSoldierRig(bodyType: SoldierBodyType, loadout: SoldierLoadout): SoldierRig {
    const dims = BODY_DIMENSIONS[bodyType]
    const hs = dims.heightScale
    const ws = dims.widthScale
    const bd = dims.bellyDepth
    const isHeavy = bodyType === 'heavy'

    const thighLen = 0.44 * hs
    const shinLen = 0.45 * hs
    const upperArmLen = 0.29 * hs
    const foreArmLen = 0.27 * hs
    const torsoH = 0.48 * hs
    const torsoW = 0.4 * ws
    const torsoD = 0.23 * bd
    const limbW = 0.115 * (isHeavy ? 1.24 : ws * 0.96)
    const legW = 0.145 * (isHeavy ? 1.28 : ws)

    const root = new Group()

    // Center-of-mass pelvis pivot at standing hip height (uniform 1,1,1 scale so rolls/cartwheels never shear!)
    const pelvis = new Group()
    pelvis.position.set(0, dims.hipHeight, 0)
    root.add(pelvis)

    // Pelvis + waist belt + brass buckle + frock coat tails
    box(pelvis, [0.34 * ws, 0.16 * hs, 0.21 * bd], [0, 0, 0], coatGray)
    box(pelvis, [0.37 * ws, 0.065 * hs, 0.235 * bd], [0, 0.055 * hs, 0], leather)
    box(pelvis, [0.09 * ws, 0.072 * hs, 0.03], [0, 0.055 * hs, 0.125 * bd], brass)
    box(pelvis, [0.08 * ws, 0.11 * hs, 0.1], [-0.21 * ws, 0.01, -0.02], leather)
    box(pelvis, [0.35 * ws, 0.24 * hs, 0.04], [0, -0.14 * hs, -0.105 * bd], coatGray, [0.1, 0, 0])
    box(pelvis, [0.15 * ws, 0.2 * hs, 0.04], [0.1 * ws, -0.12 * hs, 0.105 * bd], coatGray, [-0.08, 0, 0])
    box(pelvis, [0.15 * ws, 0.2 * hs, 0.04], [-0.1 * ws, -0.12 * hs, 0.105 * bd], coatGray, [-0.08, 0, 0])

    // Torso pivoted at waist
    const torso = new Group()
    torso.position.set(0, 0.07 * hs, 0)
    pelvis.add(torso)

    // Double-breasted Confederate gray coat torso
    box(torso, [torsoW, torsoH, torsoD], [0, torsoH / 2, 0], coatGray)
    // Prominent rounded belly for heavy ("fatter") soldiers!
    if (isHeavy) {
      const belly = new Mesh(unitSphere, coatGray)
      belly.scale.set(torsoW * 0.98, torsoH * 0.88, torsoD * 0.96)
      belly.position.set(0, torsoH * 0.34, 0.085)
      torso.add(belly)
      // Belt wraps prominently across the lower belly
      const bellyBelt = new Mesh(unitSphere, leather)
      bellyBelt.scale.set(torsoW * 1.03, 0.085, torsoD * 1.02)
      bellyBelt.position.set(0, 0.04, 0.07)
      torso.add(bellyBelt)
    }

    // Collar & gold epaulettes
    box(torso, [0.22 * Math.min(1.2, ws), 0.085 * hs, 0.19 * Math.min(1.2, bd)], [0, torsoH + 0.01, 0], goldTrim)
    box(torso, [0.12 * ws, 0.035, 0.12], [torsoW * 0.5, torsoH - 0.01, 0], goldTrim)
    box(torso, [0.12 * ws, 0.035, 0.12], [-torsoW * 0.5, torsoH - 0.01, 0], goldTrim)
    // Leather cross-strap
    box(torso, [0.06, torsoH * 1.15, torsoD + 0.03], [0, torsoH * 0.5, 0], leather, [0, 0, -0.58])
    // Brass buttons
    const frontZ = isHeavy ? torsoD * 0.5 + 0.065 : torsoD * 0.5 + 0.008
    for (let i = 0; i < 4; i++) {
      const y = torsoH * (0.2 + i * 0.2)
      box(torso, [0.024, 0.024, 0.022], [0.075 * ws, y, frontZ], brass)
      box(torso, [0.024, 0.024, 0.022], [-0.075 * ws, y, frontZ], brass)
    }
    // Grenadiers wear visible frag grenades strapped to their chest bandolier!
    if (loadout === 'grenadier') {
      createMiniGrenade(torso, [0.12 * ws, torsoH * 0.55, frontZ + 0.035], 0.95)
      createMiniGrenade(torso, [-0.1 * ws, torsoH * 0.34, frontZ + 0.035], 0.95)
    }

    // Head + beard + Confederate gray kepi cap
    const headScale = isHeavy ? 1.1 : Math.max(0.86, Math.min(1.12, hs))
    const head = new Group()
    head.position.set(0, torsoH + 0.05 * hs, 0)
    torso.add(head)

    cyl(head, 0.062 * headScale, 0.09 * hs, [0, 0.03 * headScale, 0], skin)
    box(head, [0.21 * headScale, 0.23 * headScale, 0.21 * headScale], [0, 0.16 * headScale, 0.005], skin)
    box(head, [0.16 * headScale, 0.075 * headScale, 0.07 * headScale], [0, 0.085 * headScale, 0.095 * headScale], beardBrown)
    box(head, [0.11 * headScale, 0.065 * headScale, 0.055 * headScale], [0, 0.04 * headScale, 0.092 * headScale], beardBrown)
    box(head, [0.18 * headScale, 0.028 * headScale, 0.03], [0, 0.195 * headScale, 0.105 * headScale], beardBrown)
    box(head, [0.03 * headScale, 0.024 * headScale, 0.02], [0.045 * headScale, 0.172 * headScale, 0.108 * headScale], bootBlack)
    box(head, [0.03 * headScale, 0.024 * headScale, 0.02], [-0.045 * headScale, 0.172 * headScale, 0.108 * headScale], bootBlack)

    // Confederate gray kepi cap
    box(head, [0.225 * headScale, 0.055 * headScale, 0.23 * headScale], [0, 0.275 * headScale, 0.005], coatDark)
    box(head, [0.2 * headScale, 0.095 * headScale, 0.2 * headScale], [0, 0.335 * headScale, 0.022 * headScale], coatGray, [0.22, 0, 0])
    box(head, [0.206 * headScale, 0.022 * headScale, 0.206 * headScale], [0, 0.29 * headScale, 0.01], goldTrim)
    box(head, [0.21 * headScale, 0.018 * headScale, 0.125 * headScale], [0, 0.258 * headScale, 0.155 * headScale], bootBlack, [0.24, 0, 0])
    box(head, [0.02, 0.02, 0.02], [0.112 * headScale, 0.268 * headScale, 0.07 * headScale], brass)
    box(head, [0.02, 0.02, 0.02], [-0.112 * headScale, 0.268 * headScale, 0.07 * headScale], brass)

    // Left Arm
    const shoulderX = torsoW * 0.5 + limbW * 0.52
    const leftShoulder = new Group()
    leftShoulder.position.set(shoulderX, torsoH - 0.05 * hs, 0)
    torso.add(leftShoulder)
    const lCap = new Mesh(unitSphere, coatGray)
    lCap.scale.setScalar(limbW * 1.12)
    leftShoulder.add(lCap)
    box(leftShoulder, [limbW, upperArmLen, limbW], [0, -upperArmLen / 2, 0], coatGray)

    const leftElbow = new Group()
    leftElbow.position.set(0, -upperArmLen, 0)
    leftShoulder.add(leftElbow)
    box(leftElbow, [limbW * 0.9, foreArmLen, limbW * 0.9], [0, -foreArmLen / 2, 0], coatGray)
    box(leftElbow, [limbW * 0.96, 0.045, limbW * 0.96], [0, -foreArmLen * 0.85, 0], goldTrim)
    box(leftElbow, [limbW * 0.8, 0.095, limbW * 0.8], [0, -foreArmLen - 0.03, 0], skin)

    // Grenadier holds a visible live frag grenade in left hand!
    if (loadout === 'grenadier') {
      createMiniGrenade(leftElbow, [0, -foreArmLen - 0.055, 0.04], 1.25)
    }

    // Right Arm
    const rightShoulder = new Group()
    rightShoulder.position.set(-shoulderX, torsoH - 0.05 * hs, 0)
    torso.add(rightShoulder)
    const rCap = new Mesh(unitSphere, coatGray)
    rCap.scale.setScalar(limbW * 1.12)
    rightShoulder.add(rCap)
    box(rightShoulder, [limbW, upperArmLen, limbW], [0, -upperArmLen / 2, 0], coatGray)

    const rightElbow = new Group()
    rightElbow.position.set(0, -upperArmLen, 0)
    rightShoulder.add(rightElbow)
    box(rightElbow, [limbW * 0.9, foreArmLen, limbW * 0.9], [0, -foreArmLen / 2, 0], coatGray)
    box(rightElbow, [limbW * 0.96, 0.045, limbW * 0.96], [0, -foreArmLen * 0.85, 0], goldTrim)
    box(rightElbow, [limbW * 0.8, 0.095, limbW * 0.8], [0, -foreArmLen - 0.03, 0], skin)

    // Loadout-specific weapon prop in right hand!
    const weaponProp = new Group()
    weaponProp.position.set(0, -foreArmLen - 0.04, 0.04)
    weaponProp.rotation.set(Math.PI / 2, 0, 0)
    rightElbow.add(weaponProp)

    const muzzleLocal = new Vector3(0, 0.032, 0.88)
    const muzzleFlash = new Mesh(flashGeo, flashMat)
    muzzleFlash.visible = false

    if (loadout === 'katana') {
      // Gleaming Confederate-wielded Katana!
      box(weaponProp, [0.034, 0.042, 0.24], [0, 0, -0.06], bootBlack)
      for (let i = 0; i < 4; i++) {
        box(weaponProp, [0.038, 0.046, 0.022], [0, 0, -0.14 + i * 0.05], crimsonWrap)
      }
      cyl(weaponProp, 0.055, 0.015, [0, 0, 0.075], brass, [Math.PI / 2, 0, 0])
      // Long bright steel katana blade extending straight forward (+Z)
      for (let i = 0; i < 5; i++) {
        const z = 0.17 + i * 0.165
        const curveY = i * i * 0.004
        box(weaponProp, [0.012, 0.03, 0.17], [0, curveY + 0.006, z], bayonetSteel, [-i * 0.022, 0, 0])
        box(weaponProp, [0.007, 0.016, 0.17], [0, curveY - 0.012, z], katanaEdge, [-i * 0.022, 0, 0])
      }
      muzzleLocal.set(0, 0, 0.95)
    } else if (loadout === 'grenadier') {
      // Compact Confederate cavalry carbine / sidearm
      box(weaponProp, [0.042, 0.088, 0.18], [0, -0.02, -0.1], wood)
      box(weaponProp, [0.04, 0.052, 0.4], [0, 0, 0.16], wood)
      cyl(weaponProp, 0.016, 0.52, [0, 0.03, 0.28], iron, [Math.PI / 2, 0, 0])
      box(weaponProp, [0.046, 0.058, 0.024], [0, 0.01, 0.24], brass)
      muzzleLocal.set(0, 0.03, 0.56)
    } else {
      // Full-length percussion rifle-musket + steel bayonet
      box(weaponProp, [0.044, 0.095, 0.24], [0, -0.02, -0.18], wood)
      box(weaponProp, [0.042, 0.056, 0.68], [0, 0.0, 0.24], wood)
      cyl(weaponProp, 0.015, 0.84, [0, 0.032, 0.44], iron, [Math.PI / 2, 0, 0])
      box(weaponProp, [0.048, 0.064, 0.026], [0, 0.01, 0.18], brass)
      box(weaponProp, [0.048, 0.064, 0.026], [0, 0.01, 0.46], brass)
      box(weaponProp, [0.012, 0.022, 0.34], [0, -0.012, 0.96], bayonetSteel)
      muzzleLocal.set(0, 0.032, 0.88)
    }
    muzzleFlash.position.copy(muzzleLocal)
    weaponProp.add(muzzleFlash)

    // Glowing katana slash crescent attached to torso for enemy katana lunges/slashes
    const slashArcMat = new MeshBasicMaterial({
      color: '#8ee6ff',
      transparent: true,
      opacity: 0,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    })
    const slashArc = new Mesh(slashArcGeo, slashArcMat)
    slashArc.visible = false
    torso.add(slashArc)

    // Brass cavalry bugle
    const bugle = new Group()
    bugle.position.set(0, -foreArmLen - 0.03, 0.08)
    bugle.visible = false
    cyl(bugle, 0.016, 0.22, [0, 0, 0.11], brass, [Math.PI / 2, 0, 0])
    cyl(bugle, 0.058, 0.08, [0, 0, 0.24], brass, [Math.PI / 2, 0, 0])
    leftElbow.add(bugle)

    // Left Leg
    const hipX = 0.115 * (isHeavy ? 1.32 : ws)
    const leftHip = new Group()
    leftHip.position.set(hipX, -0.05 * hs, 0)
    pelvis.add(leftHip)
    box(leftHip, [legW, thighLen, legW * 1.04], [0, -thighLen / 2, 0], trousersGray)

    const leftKnee = new Group()
    leftKnee.position.set(0, -thighLen, 0)
    leftHip.add(leftKnee)
    box(leftKnee, [legW * 0.9, shinLen * 0.5, legW * 0.95], [0, -shinLen * 0.25, 0], trousersGray)
    box(leftKnee, [legW * 0.95, shinLen * 0.52, legW * 1.05], [0, -shinLen * 0.72, 0], bootBlack)
    box(leftKnee, [legW * 0.98, 0.075 * hs, 0.23 * Math.max(0.85, hs)], [0, -shinLen + 0.035 * hs, 0.04], bootBlack)

    // Right Leg
    const rightHip = new Group()
    rightHip.position.set(-hipX, -0.05 * hs, 0)
    pelvis.add(rightHip)
    box(rightHip, [legW, thighLen, legW * 1.04], [0, -thighLen / 2, 0], trousersGray)

    const rightKnee = new Group()
    rightKnee.position.set(0, -thighLen, 0)
    rightHip.add(rightKnee)
    box(rightKnee, [legW * 0.9, shinLen * 0.5, legW * 0.95], [0, -shinLen * 0.25, 0], trousersGray)
    box(rightKnee, [legW * 0.95, shinLen * 0.52, legW * 1.05], [0, -shinLen * 0.72, 0], bootBlack)
    box(rightKnee, [legW * 0.98, 0.075 * hs, 0.23 * Math.max(0.85, hs)], [0, -shinLen + 0.035 * hs, 0.04], bootBlack)

    // Floating overhead "RACIST" nameplate + health bar + stealth alert marker ("!!" / "?")
    const labelCanvas = document.createElement('canvas')
    labelCanvas.width = 280
    labelCanvas.height = 128
    const labelCtx = labelCanvas.getContext('2d')!
    const labelTex = new CanvasTexture(labelCanvas)
    const labelMat = new SpriteMaterial({
      map: labelTex,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    })
    const labelSprite = new Sprite(labelMat)
    labelSprite.scale.set(1.56, 0.71, 1)
    labelSprite.position.set(0, dims.headHeight + 0.68, 0)
    labelSprite.renderOrder = 20
    root.add(labelSprite)

    const loadoutLabel = loadout === 'katana' ? 'KATANA' : loadout === 'grenadier' ? 'GRENADIER' : ''
    let lastDrawnKey = ''
    function updateLabel(
      hpRatio: number,
      engaged: boolean,
      callingBackup: boolean,
      tag = '',
      alertSymbol: '!!' | '?' | null = null,
      suspicion = 0,
    ) {
      const clamped = Math.max(0, Math.min(1, hpRatio))
      const bucket = Math.round(clamped * 40)
      const suspBucket = Math.round(Math.max(0, Math.min(1, suspicion)) * 20)
      const displayTag = callingBackup ? 'HELP!' : tag || (engaged ? loadoutLabel : '')
      const sym = alertSymbol ?? ''
      const key = `${bucket}|${engaged ? 1 : 0}|${callingBackup ? 1 : 0}|${displayTag}|${sym}|${suspBucket}`
      if (key === lastDrawnKey) return
      lastDrawnKey = key

      labelCtx.clearRect(0, 0, 280, 128)

      // Prominent overhead "!!" (1s reaction) or "?" (alerted searching) symbol
      if (alertSymbol) {
        labelCtx.save()
        labelCtx.font = '900 38px system-ui, -apple-system, sans-serif'
        labelCtx.textAlign = 'center'
        labelCtx.textBaseline = 'middle'
        labelCtx.lineWidth = 6
        labelCtx.strokeStyle = 'rgba(12, 10, 14, 0.92)'
        const fillColor = alertSymbol === '!!'
          ? '#ffbe3b'
          : suspicion > 0.6
            ? '#ff5a45'
            : '#ffd452'
        labelCtx.strokeText(alertSymbol, 140, 26)
        labelCtx.fillStyle = fillColor
        labelCtx.fillText(alertSymbol, 140, 26)
        // Thin suspicion meter under "?" when partially exposed
        if (alertSymbol === '?' && suspicion > 0.02) {
          const mw = 84
          const mx = 140 - mw / 2
          const my = 47
          labelCtx.fillStyle = 'rgba(12, 14, 18, 0.78)'
          labelCtx.beginPath()
          labelCtx.roundRect(mx, my, mw, 6, 3)
          labelCtx.fill()
          labelCtx.fillStyle = suspicion > 0.65 ? '#ff4d42' : '#ffbe4a'
          labelCtx.beginPath()
          labelCtx.roundRect(mx, my, Math.max(4, mw * Math.min(1, suspicion)), 6, 3)
          labelCtx.fill()
        }
        labelCtx.restore()
      }

      const yOff = 56
      const padX = 16
      const boxW = 280 - padX * 2
      labelCtx.fillStyle = callingBackup
        ? 'rgba(130, 26, 20, 0.88)'
        : engaged
          ? 'rgba(22, 18, 22, 0.84)'
          : alertSymbol
            ? 'rgba(42, 30, 14, 0.86)'
            : 'rgba(18, 22, 28, 0.72)'
      labelCtx.beginPath()
      labelCtx.roundRect(padX, yOff + 4, boxW, 60, 10)
      labelCtx.fill()

      labelCtx.strokeStyle = callingBackup
        ? '#ffbe4a'
        : engaged
          ? '#ff5a4d'
          : alertSymbol
            ? '#ffd452'
            : 'rgba(210, 220, 232, 0.45)'
      labelCtx.lineWidth = 2.5
      labelCtx.stroke()

      labelCtx.font = '800 21px system-ui, -apple-system, sans-serif'
      labelCtx.textAlign = 'center'
      labelCtx.textBaseline = 'middle'
      labelCtx.fillStyle = callingBackup
        ? '#ffe27a'
        : engaged
          ? '#ff8b7d'
          : alertSymbol
            ? '#ffe27a'
            : '#eef3f8'
      const title = displayTag ? `RACIST · ${displayTag}` : 'RACIST'
      labelCtx.fillText(title, 140, yOff + 25)

      const barX = padX + 16
      const barW = boxW - 32
      const barY = yOff + 44
      const barH = 10
      labelCtx.fillStyle = 'rgba(255, 255, 255, 0.16)'
      labelCtx.beginPath()
      labelCtx.roundRect(barX, barY, barW, barH, 5)
      labelCtx.fill()

      if (clamped > 0) {
        labelCtx.fillStyle = clamped > 0.5 ? '#ef5347' : clamped > 0.25 ? '#f59e42' : '#ff3838'
        labelCtx.beginPath()
        labelCtx.roundRect(barX, barY, Math.max(6, barW * clamped), barH, 5)
        labelCtx.fill()
      }

      labelTex.needsUpdate = true
    }

    updateLabel(1, false, false)

    return {
      root,
      pelvis,
      torso,
      head,
      leftShoulder,
      leftElbow,
      rightShoulder,
      rightElbow,
      leftHip,
      leftKnee,
      rightHip,
      rightKnee,
      weaponProp,
      muzzleLocal,
      muzzleFlash,
      slashArc,
      slashArcMat,
      bugle,
      labelSprite,
      dims,
      updateLabel,
      disposeLabel() {
        labelTex.dispose()
        labelMat.dispose()
        slashArcMat.dispose()
      },
    }
  }

  function createShockRing() {
    const material = new MeshBasicMaterial({
      color: '#a8e8ff',
      transparent: true,
      opacity: 0,
      side: DoubleSide,
      blending: AdditiveBlending,
      depthWrite: false,
    })
    const mesh = new Mesh(shockRingGeo, material)
    mesh.visible = false
    return { mesh, material }
  }

  function createEnemyGrenade(blastRadius: number) {
    const mesh = new Group()
    const body = new Mesh(unitSphere, grenadeOlive)
    body.scale.set(0.11, 0.135, 0.11)
    mesh.add(body)
    cyl(mesh, 0.06, 0.018, [0, 0.012, 0], grenadeBand)
    cyl(mesh, 0.022, 0.04, [0, 0.082, 0], iron)
    const ledMaterial = new MeshBasicMaterial({ color: '#ff3b3b' })
    const led = new Mesh(unitSphere, ledMaterial)
    led.scale.setScalar(0.042)
    led.position.set(0, 0.11, 0)
    mesh.add(led)

    let warnGeo = warnRingGeoCache.get(blastRadius)
    if (!warnGeo) {
      warnGeo = trackGeo(new RingGeometry(blastRadius - 0.16, blastRadius, 36))
      warnRingGeoCache.set(blastRadius, warnGeo)
    }
    const warnRingMat = new MeshBasicMaterial({
      color: '#ff483b',
      transparent: true,
      opacity: 0.72,
      side: DoubleSide,
      blending: AdditiveBlending,
      depthWrite: false,
    })
    const warnRing = new Mesh(warnGeo, warnRingMat)
    warnRing.rotation.x = -Math.PI / 2

    return { mesh, ledMaterial, warnRing, warnRingMat }
  }

  return {
    createSoldierRig,
    createShockRing,
    createEnemyGrenade,
    dispose() {
      for (const g of geometries) g.dispose()
      for (const m of materials) m.dispose()
    },
  }
}
