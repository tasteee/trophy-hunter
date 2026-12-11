import type Rapier from '@dimforge/rapier3d-compat'
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Line,
  LineBasicMaterial,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Quaternion,
  RingGeometry,
  SphereGeometry,
  Sprite,
  TorusGeometry,
  Vector3,
} from 'three'
import type { PickupPlacement } from './pickup-distribution'
import { loadWeaponProgress, writeWeaponProgress } from './weapon-progress'
import { createWeaponAudio } from './weapon-audio'
import { createWeaponAssetFactory, type WeaponModelParts } from './weapon-models'
import {
  ALL_WEAPONS,
  AMMO_SPECS,
  DUAL_KATANA_JUMP_HEIGHT_MULT,
  DUAL_KATANA_SPEED_MULT,
  FIST_CHARGE_DELAY_S,
  FIST_CHARGE_DURATION_S,
  FIST_CHARGED_BONUS_DAMAGE,
  FIST_KNOCKOUT_CHANCE,
  FIST_KNOCKOUT_DURATION,
  HEALTH_POTION,
  pickupAccentColor,
  pickupDisplayName,
  WEAPON_ORDER,
  WEAPON_SPECS,
  type AmmoType,
  type WeaponHudSnapshot,
  type WeaponId,
} from './weapons'

const GRENADE_GRAVITY = 15.5
const GRENADE_THROW_SPEED = 19.5
const GRENADE_UP_BIAS = 4.2
const GRENADE_FUSE = 2.3
const PICKUP_INTERACT_RANGE = 3.2
const AUTO_PICKUP_RANGE = 2.35
/** Ranged weapons (guns and the crossbow) you can carry at once. Grenades do not count. */
const MAX_RANGED = 2
/** Melee weapons you can carry at once; a second katana is not another weapon, it makes the first one dual-wielded. */
const MAX_MELEE = 1
/** Aim assist: a small pull on shots, and a little slowing of the look, while aiming down sights or through a scope. */
const AIM_ASSIST_CONE = { ads: 0.05, scope: 0.03 }
const AIM_ASSIST_PULL = { ads: 0.5, scope: 0.4 }
const AIM_ASSIST_SLOW = 0.3
const ARC_MAX_POINTS = 64

export type WeaponHitEvent = {
  weaponId: WeaponId
  damage: number
  point: Vector3
  normal: Vector3
  distance: number
}

export type EnemyRayHit = {
  point: Vector3
  normal: Vector3
  distance: number
  crit: boolean
  killed: boolean
  knockedOut?: boolean
}

export type MeleeSweepOptions = {
  knockoutChance?: number
  knockoutDuration?: number
  knockback?: number
}

export type CombatTargetSolver = {
  restorePlayerHealth(amount: number): number
  raycastHit(origin: Vector3, dir: Vector3, maxDist: number, damage: number, weaponId: WeaponId): EnemyRayHit | null
  notifyNearMiss(origin: Vector3, dir: Vector3, maxDist: number): void
  meleeSweep(origin: Vector3, dir: Vector3, range: number, damage: number, options?: MeleeSweepOptions): EnemyRayHit | null
  explosionHit(center: Vector3, radius: number, maxDamage: number): { hitAny: boolean; kills: number }
  /** The living enemy nearest to where `dir` points, if it is within `cone` radians (plus its own width) and `maxDist` metres. */
  aimAssist?(origin: Vector3, dir: Vector3, maxDist: number, cone: number): { point: Vector3; angle: number; limit: number } | null
}

export type WeaponStepResult = {
  fov: number
  sensitivityScale: number
  recoilDeltaPitch: number
  recoilDeltaYaw: number
  shakeOffsetX: number
  shakeOffsetY: number
  hudDirty: boolean
}

type PickupRuntime = {
  def: PickupPlacement
  root: Group
  item: Group
  glow: Sprite
  ring: Mesh
  ringMaterial: MeshBasicMaterial
  baseY: number
  phase: number
  availableAt: number | null
}

type TracerRuntime = {
  line: Line
  positions: Float32Array
  material: LineBasicMaterial
  age: number
  life: number
}

type ImpactRuntime = {
  mesh: Mesh
  material: MeshBasicMaterial
  age: number
  life: number
  baseScale: number
}

type ActiveGrenade = {
  mesh: Group
  ledMaterial: MeshBasicMaterial
  pos: Vector3
  vel: Vector3
  spin: Vector3
  fuse: number
}

type ExplosionRuntime = {
  group: Group
  core: Mesh
  coreMat: MeshBasicMaterial
  ring: Mesh
  ringMat: MeshBasicMaterial
  age: number
  life: number
  radius: number
}

const tempVecA = new Vector3()
const tempVecB = new Vector3()
const tempVecC = new Vector3()
const tempRight = new Vector3()
const tempUp = new Vector3()
const tempForward = new Vector3()
const worldUp = new Vector3(0, 1, 0)
const tempQuat = new Quaternion()

export function createWeaponSystem(
  onHit?: (hit: WeaponHitEvent) => void,
  targets?: CombatTargetSolver,
  sharedAudio?: ReturnType<typeof createWeaponAudio>,
) {
  const assets = createWeaponAssetFactory()
  const ownsAudio = !sharedAudio
  const audio = sharedAudio ?? createWeaponAudio()

  const pickupsRoot = new Group()
  const viewmodelRoot = new Group()
  const effectsRoot = new Group()

  const progress = loadWeaponProgress()
  const owned = new Set(progress.owned)
  let katanaCount = progress.katanaCount
  const carriedOfKind = (kind: 'gun' | 'melee') => [...owned].filter((id) => id !== 'fists' && WEAPON_SPECS[id].kind === kind)
  // Old saves may carry more than the loadout allows: keep the most recently picked up.
  for (const [kind, max] of [['gun', MAX_RANGED], ['melee', MAX_MELEE]] as const) {
    for (const id of carriedOfKind(kind).slice(0, Math.max(0, carriedOfKind(kind).length - max))) owned.delete(id)
  }
  if (!owned.has('katana')) katanaCount = 0
  let healthPotions = progress.healthPotions
  const { mag, reserve, collected } = progress
  let equipped: WeaponId | null = progress.equipped
  let saveTimer: ReturnType<typeof setTimeout> | undefined
  let savingDisabled = false

  function flushProgress() {
    if (saveTimer !== undefined) clearTimeout(saveTimer)
    saveTimer = undefined
    if (savingDisabled) return
    writeWeaponProgress({
      owned: [...owned],
      katanaCount,
      equipped: equipped ?? 'fists',
      mag,
      reserve,
      healthPotions,
      collected,
    })
  }

  function scheduleProgressSave() {
    if (savingDisabled) return
    saveTimer ??= setTimeout(flushProgress, 400)
  }

  function suspendSaving() {
    savingDisabled = true
    if (saveTimer !== undefined) clearTimeout(saveTimer)
    saveTimer = undefined
  }

  let previousEquipped: WeaponId | null = null
  let leftHeld = false
  let leftJustPressed = false
  let rightHeld = false
  let wasAimingGrenade = false

  let fireCooldown = 0
  let equipProgress = 1
  let adsAmount = 0
  let scoped = false

  let reloading = false
  let reloadTimer = 0
  let reloadDuration = 1

  let recoilRecoverPitch = 0
  let recoilRecoverYaw = 0
  let pendingRecoilPitch = 0
  let pendingRecoilYaw = 0
  let viewKickZ = 0
  let viewKickPitch = 0
  let viewKickRoll = 0
  let slideKick = 0
  let sniperBoltTimer = 0
  let shotgunPumpTimer = 0
  let crossbowReloadDelay = 0
  let bloom = 0
  let stanceSpreadScale = 1
  let hitMarker = 0
  let hitCrit = false
  let ridingState = false
  let hornCooldown = 0

  let slashTimer = 0
  let slashDuration = 0.34
  let slashSide = 1

  // Bare fists charge & punch animation state
  let punchCharging = false
  let punchChargeTime = 0
  let punchCharge = 0
  let punchQueued = false
  let punchTimer = 0
  let punchDuration = 0.22
  let punchPower = 0
  let punchSide = 1

  let throwAnimTimer = 0
  let muzzleFlashTimer = 0
  let walkBobPhase = 0
  let shakeIntensity = 0
  let scopeSwayTime = 0

  let toastId = 0
  let toast: { id: number; text: string; accent: string; remaining: number } | null = null
  let nearPickupPrompt: string | null = null
  let hudDirty = true
  let lastHudPushTime = 0

  const pickups: PickupRuntime[] = []
  function setWorldPickups(placements: readonly PickupPlacement[]) {
    for (const [index, def] of placements.entries()) {
      const availableAt = collected[def.id] === undefined ? 0 : collected[def.id]
      if (availableAt === null) continue
      const visual = assets.createPickupVisual(def)
      const baseY = def.groundY + (def.heightOffset ?? 0.92)
      visual.root.position.set(def.x, baseY, def.z)
      visual.ring.position.y = def.groundY + 0.04 - baseY
      visual.root.visible = Date.now() >= availableAt
      pickupsRoot.add(visual.root)
      pickups.push({ def, ...visual, baseY, phase: index * 1.17, availableAt })
    }
  }

  // Build first-person viewmodel instances (right hand in viewHolder, off-hand in leftViewHolder)
  const viewHolder = new Group()
  const leftViewHolder = new Group()
  viewmodelRoot.add(viewHolder)
  viewmodelRoot.add(leftViewHolder)
  const viewModels: Record<WeaponId, WeaponModelParts> = {
    fists: assets.createWeaponModel('fists'),
    katana: assets.createWeaponModel('katana'),
    pistol: assets.createWeaponModel('pistol'),
    shotgun: assets.createWeaponModel('shotgun'),
    'machine-gun': assets.createWeaponModel('machine-gun'),
    sniper: assets.createWeaponModel('sniper'),
    crossbow: assets.createWeaponModel('crossbow'),
    grenade: assets.createWeaponModel('grenade'),
  }
  const leftFistRoot = assets.createFistModel(-1)
  const leftKatanaRoot = assets.createWeaponModel('katana').root
  leftFistRoot.visible = false
  leftKatanaRoot.visible = false
  leftViewHolder.add(leftFistRoot)
  leftViewHolder.add(leftKatanaRoot)

  const muzzleFlash = assets.createMuzzleFlash()
  viewHolder.add(muzzleFlash)

  // Katana crescent slash visual inside viewmodel space
  const slashArcGeo = new TorusGeometry(0.42, 0.016, 6, 20, Math.PI * 0.72)
  const slashArcMat = new MeshBasicMaterial({
    color: '#9ee6ff',
    transparent: true,
    opacity: 0,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
  })
  const slashArcMesh = new Mesh(slashArcGeo, slashArcMat)
  slashArcMesh.visible = false
  viewmodelRoot.add(slashArcMesh)

  for (const id of ALL_WEAPONS) {
    const part = viewModels[id]
    part.root.visible = id === equipped
    viewHolder.add(part.root)
  }
  leftFistRoot.visible = equipped === 'fists'

  // Grenade lob trajectory preview (line + beads + blast radius ring on ground)
  const arcPositions = new Float32Array(ARC_MAX_POINTS * 3)
  const arcGeo = new BufferGeometry()
  arcGeo.setAttribute('position', new BufferAttribute(arcPositions, 3))
  arcGeo.setDrawRange(0, 0)
  const arcMat = new LineBasicMaterial({
    color: '#9cf56c',
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  })
  const arcLine = new Line(arcGeo, arcMat)
  arcLine.frustumCulled = false
  arcLine.visible = false
  effectsRoot.add(arcLine)

  const arcBeadGeo = new SphereGeometry(0.055, 8, 6)
  const arcBeadMat = new MeshBasicMaterial({
    color: '#d9ff8f',
    transparent: true,
    opacity: 0.9,
    blending: AdditiveBlending,
    depthWrite: false,
  })
  const arcBeads: Mesh[] = Array.from({ length: 14 }, () => {
    const bead = new Mesh(arcBeadGeo, arcBeadMat)
    bead.visible = false
    effectsRoot.add(bead)
    return bead
  })

  const blastRadius = WEAPON_SPECS.grenade.blastRadius
  const landingGroup = new Group()
  landingGroup.visible = false
  const outerRingGeo = new RingGeometry(blastRadius - 0.16, blastRadius, 48)
  const outerRingMat = new MeshBasicMaterial({
    color: '#9cf56c',
    transparent: true,
    opacity: 0.85,
    side: DoubleSide,
    blending: AdditiveBlending,
    depthWrite: false,
  })
  const outerRing = new Mesh(outerRingGeo, outerRingMat)
  landingGroup.add(outerRing)

  const innerFillGeo = new RingGeometry(0.01, blastRadius - 0.16, 40)
  const innerFillMat = new MeshBasicMaterial({
    color: '#90d857',
    transparent: true,
    opacity: 0.16,
    side: DoubleSide,
    blending: AdditiveBlending,
    depthWrite: false,
  })
  const innerFill = new Mesh(innerFillGeo, innerFillMat)
  landingGroup.add(innerFill)

  const centerRingGeo = new RingGeometry(0.16, 0.34, 24)
  const centerRingMat = new MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.92,
    side: DoubleSide,
    blending: AdditiveBlending,
    depthWrite: false,
  })
  const centerRing = new Mesh(centerRingGeo, centerRingMat)
  landingGroup.add(centerRing)
  effectsRoot.add(landingGroup)

  // Pooled tracers & impact flashes
  const tracers: TracerRuntime[] = Array.from({ length: 18 }, () => {
    const positions = new Float32Array(6)
    const geo = new BufferGeometry()
    geo.setAttribute('position', new BufferAttribute(positions, 3))
    const material = new LineBasicMaterial({
      color: '#ffefad',
      transparent: true,
      opacity: 0,
      blending: AdditiveBlending,
      depthWrite: false,
    })
    const line = new Line(geo, material)
    line.frustumCulled = false
    line.visible = false
    effectsRoot.add(line)
    return { line, positions, material, age: 0, life: 0.08 }
  })
  let tracerCursor = 0

  const impactGeo = new SphereGeometry(0.09, 8, 6)
  const impacts: ImpactRuntime[] = Array.from({ length: 24 }, () => {
    const material = new MeshBasicMaterial({
      color: '#ffd27d',
      transparent: true,
      opacity: 0,
      blending: AdditiveBlending,
      depthWrite: false,
    })
    const mesh = new Mesh(impactGeo, material)
    mesh.visible = false
    effectsRoot.add(mesh)
    return { mesh, material, age: 0, life: 0.2, baseScale: 1 }
  })
  let impactCursor = 0

  const activeGrenades: ActiveGrenade[] = []
  const explosionSphereGeo = new SphereGeometry(1, 16, 12)
  const explosionRingGeo = new RingGeometry(0.78, 1, 36)
  const explosions: ExplosionRuntime[] = []

  function pushToast(text: string, accent: string) {
    toastId++
    toast = { id: toastId, text, accent, remaining: 2.6 }
    hudDirty = true
  }

  function showActiveViewModel() {
    for (const id of ALL_WEAPONS) {
      viewModels[id].root.visible = id === equipped
    }
    leftFistRoot.visible = equipped === 'fists'
    leftKatanaRoot.visible = equipped === 'katana' && katanaCount >= 2
  }

  function resetPunchCharge() {
    if (punchCharging || punchCharge > 0) {
      punchCharging = false
      punchChargeTime = 0
      punchCharge = 0
      punchQueued = false
      hudDirty = true
    }
  }

  function cancelReload() {
    if (!reloading) return
    reloading = false
    reloadTimer = 0
    // Reset animated sub-parts
    for (const id of WEAPON_ORDER) {
      const m = viewModels[id]
      if (m.magazine) m.magazine.position.set(0, 0, 0)
      if (m.slide) m.slide.position.set(0, 0, 0)
      if (m.bolt) {
        m.bolt.position.set(id === 'sniper' ? 0.026 : 0, id === 'sniper' ? 0.04 : 0, id === 'sniper' ? 0.035 : 0)
        m.bolt.rotation.set(0, 0, 0)
      }
    }
    hudDirty = true
  }

  function hasGunWithAmmo(): boolean {
    for (const id of WEAPON_ORDER) {
      if (!owned.has(id)) continue
      const s = WEAPON_SPECS[id]
      if (s.kind !== 'gun' || !s.ammoType) continue
      if (mag[id] > 0 || reserve[s.ammoType] > 0) return true
    }
    return false
  }

  function allowedOnBike(id: WeaponId): boolean {
    return WEAPON_SPECS[id].kind !== 'melee'
  }

  function bestBikeWeapon(): WeaponId | null {
    // Prefer a gun that actually has ammo, then grenades with ammo, then any owned gun
    for (const id of WEAPON_ORDER) {
      if (!owned.has(id)) continue
      const s = WEAPON_SPECS[id]
      if (s.kind === 'gun' && s.ammoType && (mag[id] > 0 || reserve[s.ammoType] > 0)) return id
    }
    if (owned.has('grenade') && reserve.grenade > 0) return 'grenade'
    for (const id of WEAPON_ORDER) {
      if (owned.has(id) && allowedOnBike(id)) return id
    }
    return null
  }

  function equip(id: WeaponId, forceRaise = false): boolean {
    if (id !== 'fists' && !owned.has(id)) return false
    if (ridingState && !allowedOnBike(id)) return false
    if (equipped === id && !forceRaise) return true
    cancelReload()
    resetPunchCharge()
    if (equipped !== id) previousEquipped = equipped
    equipped = id
    scheduleProgressSave()
    equipProgress = 0
    adsAmount = 0
    scoped = false
    wasAimingGrenade = false
    sniperBoltTimer = 0
    shotgunPumpTimer = 0
    crossbowReloadDelay = 0
    slashTimer = 0
    punchTimer = 0
    throwAnimTimer = 0
    showActiveViewModel()
    hudDirty = true
    return true
  }

  function cycleWeapon(step: number) {
    const ownedList = WEAPON_ORDER.filter((id) => owned.has(id) && (!ridingState || allowedOnBike(id)))
    if (ownedList.length === 0) {
      if (!ridingState) equip('fists')
      return
    }
    if (!equipped || !ownedList.includes(equipped)) {
      equip(ownedList[0])
      return
    }
    const idx = ownedList.indexOf(equipped)
    const next = ownedList[(idx + step + ownedList.length) % ownedList.length]
    equip(next)
  }

  function quickSwap() {
    if (
      previousEquipped &&
      (previousEquipped === 'fists' || owned.has(previousEquipped)) &&
      previousEquipped !== equipped &&
      (!ridingState || allowedOnBike(previousEquipped))
    ) {
      equip(previousEquipped)
    } else {
      cycleWeapon(1)
    }
  }

  function addAmmo(type: AmmoType, amount: number): number {
    const spec = AMMO_SPECS[type]
    const before = reserve[type]
    reserve[type] = Math.min(spec.maxReserve, before + amount)
    return reserve[type] - before
  }

  function finishPickup(pickup: PickupRuntime, message: string, weapon = false) {
    const { def } = pickup
    pickup.availableAt = def.restockSeconds ? Date.now() + def.restockSeconds * 1000 : null
    collected[def.id] = pickup.availableAt
    pickup.root.visible = false
    pushToast(message, pickupAccentColor(def))
    audio.playPickup(weapon, def.kind === 'weapon' ? def.weaponId : undefined)
    flushProgress()
    return true
  }

  function pickupInSight(pickup: PickupRuntime, position: { x: number; y: number; z: number },
    world?: Rapier.World, playerCollider?: Rapier.Collider, RapierMod?: typeof Rapier) {
    if (!world || !RapierMod) return true
    const origin = { x: position.x, y: position.y + 0.55, z: position.z }
    tempVecA.set(pickup.def.x - origin.x, pickup.baseY - origin.y, pickup.def.z - origin.z)
    const distance = tempVecA.length()
    if (distance <= 0.05) return true
    const ray = new RapierMod.Ray(origin, tempVecA.multiplyScalar(1 / distance))
    return !world.castRay(ray, distance - 0.05, true, RapierMod.QueryFilterFlags.EXCLUDE_SENSORS, undefined, playerCollider)
  }

  /**
   * The weapon you would put down to pick this one up, or null when there is room. You carry two ranged weapons and one
   * melee weapon; grenades are free. The one in your hands goes first, else the one you have carried longest.
   */
  function weaponToSwapFor(id: WeaponId): WeaponId | null {
    const kind = WEAPON_SPECS[id].kind
    if (kind !== 'gun' && kind !== 'melee') return null
    const held = carriedOfKind(kind)
    if (held.length < (kind === 'gun' ? MAX_RANGED : MAX_MELEE)) return null
    return equipped && held.includes(equipped) ? equipped : held[0]
  }

  function collectPickup(pickup: PickupRuntime, silentFull = false): boolean {
    const { def } = pickup
    if (pickup.availableAt === null || pickup.availableAt > Date.now()) return false

    if (def.kind === 'health') {
      if (healthPotions >= HEALTH_POTION.maxCarry) {
        if (!silentFull) pushToast(`Health Potions full (${healthPotions}/${HEALTH_POTION.maxCarry})`, pickupAccentColor(def))
        return false
      }
      healthPotions++
      return finishPickup(pickup, `${HEALTH_POTION.name} (${healthPotions}) · Press H to heal`)
    }

    if (def.kind === 'weapon' && def.weaponId) {
      const spec = WEAPON_SPECS[def.weaponId]
      if (def.weaponId === 'katana') {
        if (katanaCount >= 2) return false
        katanaCount++
        owned.add('katana')
        equip('katana', true)
        return finishPickup(pickup, katanaCount === 2
          ? 'Dual Wield Katanas! · 2× Slash Speed · 1.5× Jump Height'
          : `Picked up ${spec.name}`, true)
      }

      if (owned.has(def.weaponId)) {
        if (!spec.ammoType) return false
        const ammo = AMMO_SPECS[spec.ammoType]
        const amount = def.amount ?? (spec.kind === 'gun' ? Math.ceil(spec.magSize / 2) : ammo.pickupAmount)
        const added = addAmmo(spec.ammoType, amount)
        if (!added) return false
        return finishPickup(pickup, `+${added} ${ammo.name}`)
      }

      const swapped = weaponToSwapFor(def.weaponId)
      if (swapped) {
        owned.delete(swapped)
        if (swapped === 'katana') katanaCount = 0
      }
      owned.add(def.weaponId)
      if (spec.kind === 'gun') mag[def.weaponId] = spec.magSize
      const added = spec.ammoType ? addAmmo(spec.ammoType, def.amount ?? spec.pickupReserve) : 0
      equip(def.weaponId, true)
      const ammoText = added && spec.ammoType ? ` (+${added} ${AMMO_SPECS[spec.ammoType].shortName})` : ''
      const swapText = swapped ? ` · dropped ${WEAPON_SPECS[swapped].name}` : ''
      return finishPickup(pickup, `Picked up ${spec.name}${ammoText}${swapText}`, true)
    }

    if (def.kind === 'ammo' && def.ammoType) {
      const ammo = AMMO_SPECS[def.ammoType]
      const added = addAmmo(def.ammoType, def.amount ?? ammo.pickupAmount)
      if (!added) return false
      if (def.ammoType === 'grenade' && !owned.has('grenade')) {
        owned.add('grenade')
        if (!equipped || equipped === 'fists') equip('grenade')
      }
      return finishPickup(pickup, `+${added} ${ammo.name}`)
    }
    return false
  }

  function useHealthPotion(): boolean {
    if (healthPotions <= 0) {
      pushToast('No Health Potions', HEALTH_POTION.accentColor)
      return false
    }
    if (!targets) return false
    const restored = targets.restorePlayerHealth(HEALTH_POTION.amount)
    if (restored <= 0) {
      pushToast('Health already full', HEALTH_POTION.accentColor)
      return false
    }
    healthPotions--
    audio.playHeal()
    pushToast(`${HEALTH_POTION.name} · +${Math.round(restored)} HP (${healthPotions} left)`, HEALTH_POTION.accentColor)
    scheduleProgressSave()
    hudDirty = true
    return true
  }

  function startReload() {
    if (!equipped || reloading || fireCooldown > 0.15) return
    const spec = WEAPON_SPECS[equipped]
    if (spec.kind !== 'gun' || !spec.ammoType) return
    if (mag[equipped] >= spec.magSize) return
    if (reserve[spec.ammoType] <= 0) return
    reloading = true
    reloadDuration = spec.reloadTime
    reloadTimer = 0
    adsAmount = Math.min(adsAmount, 0.2)
    scoped = false
    audio.playReload(equipped)
    hudDirty = true
  }

  function spawnTracer(from: Vector3, to: Vector3, color: string, life: number) {
    const tracer = tracers[tracerCursor]
    tracerCursor = (tracerCursor + 1) % tracers.length
    tracer.positions[0] = from.x
    tracer.positions[1] = from.y
    tracer.positions[2] = from.z
    tracer.positions[3] = to.x
    tracer.positions[4] = to.y
    tracer.positions[5] = to.z
    ;(tracer.line.geometry.getAttribute('position') as BufferAttribute).needsUpdate = true
    tracer.material.color.set(color)
    tracer.material.opacity = 0.95
    tracer.age = 0
    tracer.life = life
    tracer.line.visible = true
  }

  function spawnImpact(point: Vector3, color: string, scale = 1, life = 0.22) {
    const imp = impacts[impactCursor]
    impactCursor = (impactCursor + 1) % impacts.length
    imp.mesh.position.copy(point)
    imp.mesh.scale.setScalar(scale)
    imp.material.color.set(color)
    imp.material.opacity = 0.95
    imp.age = 0
    imp.life = life
    imp.baseScale = scale
    imp.mesh.visible = true
  }

  function spawnExplosion(point: Vector3, cameraPos: Vector3) {
    const radius = WEAPON_SPECS.grenade.blastRadius
    const group = new Group()
    group.position.copy(point)

    const coreMat = new MeshBasicMaterial({
      color: '#ffae42',
      transparent: true,
      opacity: 0.95,
      blending: AdditiveBlending,
      depthWrite: false,
    })
    const core = new Mesh(explosionSphereGeo, coreMat)
    core.scale.setScalar(0.5)
    group.add(core)

    const ringMat = new MeshBasicMaterial({
      color: '#ffe596',
      transparent: true,
      opacity: 0.9,
      side: DoubleSide,
      blending: AdditiveBlending,
      depthWrite: false,
    })
    const ring = new Mesh(explosionRingGeo, ringMat)
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.12
    ring.scale.setScalar(0.4)
    group.add(ring)

    effectsRoot.add(group)
    explosions.push({ group, core, coreMat, ring, ringMat, age: 0, life: 0.65, radius })

    // Burst sparks around blast center
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2 + Math.random() * 0.4
      const dist = 0.5 + Math.random() * 1.4
      tempVecA.set(
        point.x + Math.cos(angle) * dist,
        point.y + 0.35 + Math.random() * 1.1,
        point.z + Math.sin(angle) * dist,
      )
      spawnImpact(tempVecA, i % 2 === 0 ? '#ff823a' : '#ffe38f', 2.4 + Math.random() * 1.5, 0.38)
    }

    const distance = cameraPos.distanceTo(point)
    audio.playExplosion(distance, point)
    if (distance < 34) {
      shakeIntensity = Math.max(shakeIntensity, MathUtils.clamp((1 - distance / 34) * 0.16, 0.02, 0.16))
    }
    if (targets) {
      const blast = targets.explosionHit(point, radius, WEAPON_SPECS.grenade.damage)
      if (blast.hitAny) {
        hitMarker = 0.24
        hitCrit = blast.kills > 0
        if (blast.kills > 0) audio.playCritHit()
        else audio.playHitConfirm()
        hudDirty = true
      }
    }
    onHit?.({
      weaponId: 'grenade',
      damage: WEAPON_SPECS.grenade.damage,
      point: point.clone(),
      normal: worldUp.clone(),
      distance,
    })
  }

  function computeThrowKinematics(camera: PerspectiveCamera, outOrigin: Vector3, outVelocity: Vector3) {
    tempForward.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize()
    tempRight.set(1, 0, 0).applyQuaternion(camera.quaternion).normalize()
    tempUp.set(0, 1, 0).applyQuaternion(camera.quaternion).normalize()

    outOrigin.copy(camera.position)
      .addScaledVector(tempRight, 0.18)
      .addScaledVector(tempUp, -0.1)
      .addScaledVector(tempForward, 0.45)

    outVelocity.copy(tempForward).multiplyScalar(GRENADE_THROW_SPEED)
    outVelocity.y += GRENADE_UP_BIAS
  }

  function updateGrenadeArcPreview(
    camera: PerspectiveCamera,
    world: Rapier.World,
    playerCollider: Rapier.Collider,
    RapierMod: typeof Rapier,
    elapsed: number,
  ) {
    const shouldShow = equipped === 'grenade' && rightHeld && reserve.grenade > 0 && equipProgress > 0.65
    if (!shouldShow) {
      arcLine.visible = false
      landingGroup.visible = false
      for (const bead of arcBeads) bead.visible = false
      wasAimingGrenade = false
      return
    }

    if (!wasAimingGrenade) {
      wasAimingGrenade = true
      audio.playPinPull()
    }

    const origin = tempVecA
    const vel = tempVecB
    computeThrowKinematics(camera, origin, vel)

    const stepDt = 0.045
    const pos = tempVecC.copy(origin)
    let count = 0
    let hitPoint: Vector3 | null = null
    let hitNormal: Vector3 | null = null

    arcPositions[0] = pos.x
    arcPositions[1] = pos.y
    arcPositions[2] = pos.z
    count = 1

    for (let step = 1; step < ARC_MAX_POINTS; step++) {
      const prevX = pos.x
      const prevY = pos.y
      const prevZ = pos.z
      vel.y -= GRENADE_GRAVITY * stepDt
      const dx = vel.x * stepDt
      const dy = vel.y * stepDt
      const dz = vel.z * stepDt
      const segLen = Math.hypot(dx, dy, dz)

      if (segLen > 1e-4) {
        const ray = new RapierMod.Ray(
          { x: prevX, y: prevY, z: prevZ },
          { x: dx / segLen, y: dy / segLen, z: dz / segLen },
        )
        const hit = world.castRayAndGetNormal(ray, segLen, true, undefined, undefined, playerCollider)
        if (hit) {
          const t = hit.timeOfImpact
          pos.set(prevX + (dx / segLen) * t, prevY + (dy / segLen) * t, prevZ + (dz / segLen) * t)
          hitPoint = pos.clone()
          hitNormal = new Vector3(hit.normal.x, hit.normal.y, hit.normal.z).normalize()
          arcPositions[count * 3] = pos.x
          arcPositions[count * 3 + 1] = pos.y
          arcPositions[count * 3 + 2] = pos.z
          count++
          break
        }
      }

      pos.set(prevX + dx, prevY + dy, prevZ + dz)
      arcPositions[count * 3] = pos.x
      arcPositions[count * 3 + 1] = pos.y
      arcPositions[count * 3 + 2] = pos.z
      count++
    }

    if (!hitPoint || !hitNormal) {
      hitPoint = pos.clone()
      hitNormal = worldUp.clone()
    }

    ;(arcGeo.getAttribute('position') as BufferAttribute).needsUpdate = true
    arcGeo.setDrawRange(0, count)
    arcLine.visible = count >= 2

    // Place glowing beads evenly along the lob curve (marching softly forward!)
    const flowOffset = (elapsed * 1.4) % 1
    for (let i = 0; i < arcBeads.length; i++) {
      const frac = (i + flowOffset) / arcBeads.length
      const fIdx = frac * (count - 1)
      const idx0 = Math.min(count - 1, Math.floor(fIdx))
      const idx1 = Math.min(count - 1, idx0 + 1)
      const t = fIdx - idx0
      const bx = MathUtils.lerp(arcPositions[idx0 * 3], arcPositions[idx1 * 3], t)
      const by = MathUtils.lerp(arcPositions[idx0 * 3 + 1], arcPositions[idx1 * 3 + 1], t)
      const bz = MathUtils.lerp(arcPositions[idx0 * 3 + 2], arcPositions[idx1 * 3 + 2], t)
      arcBeads[i].position.set(bx, by, bz)
      arcBeads[i].visible = count >= 2
    }

    // Orient blast radius ring flush with the landing surface
    landingGroup.visible = true
    landingGroup.position.copy(hitPoint).addScaledVector(hitNormal, 0.06)
    tempQuat.setFromUnitVectors(new Vector3(0, 0, 1), hitNormal)
    landingGroup.quaternion.copy(tempQuat)
    const pulse = 0.96 + 0.04 * Math.sin(elapsed * 6.5)
    outerRing.scale.setScalar(pulse)
    outerRingMat.opacity = 0.72 + 0.2 * Math.sin(elapsed * 6.5)
    innerFillMat.opacity = 0.12 + 0.06 * Math.sin(elapsed * 6.5)
  }

  function firePunch(
    charge: number,
    camera: PerspectiveCamera,
    world: Rapier.World,
    playerCollider: Rapier.Collider,
    RapierMod: typeof Rapier,
  ) {
    const spec = WEAPON_SPECS.fists
    const clampedCharge = MathUtils.clamp(charge, 0, 1)
    const damage = Math.round(spec.damage + clampedCharge * FIST_CHARGED_BONUS_DAMAGE)

    fireCooldown = 1 / spec.fireRate
    punchDuration = clampedCharge >= 0.08 ? 0.28 : 0.21
    punchTimer = punchDuration
    punchPower = clampedCharge
    punchSide = -punchSide
    audio.playPunchSwing(clampedCharge)

    tempForward.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize()
    const enemyMelee = targets?.meleeSweep(
      camera.position,
      tempForward,
      spec.range + 0.45 + clampedCharge * 0.22,
      damage,
      {
        knockoutChance: FIST_KNOCKOUT_CHANCE,
        knockoutDuration: FIST_KNOCKOUT_DURATION,
        knockback: 0.9 + clampedCharge * 3.4,
      },
    ) ?? null

    if (enemyMelee) {
      const ko = Boolean(enemyMelee.knockedOut)
      spawnImpact(
        enemyMelee.point,
        ko ? '#ffe169' : clampedCharge >= 0.4 ? '#ffb86b' : '#ffe3c4',
        ko ? 2.1 : 1.15 + clampedCharge * 0.65,
        ko ? 0.34 : 0.2,
      )
      audio.playPunchImpact(clampedCharge, ko)
      hitMarker = ko ? 0.32 : 0.18
      hitCrit = enemyMelee.crit || ko
      if (ko) {
        shakeIntensity = Math.max(shakeIntensity, 0.065)
        pushToast('KNOCKOUT! Racist out cold for 3s', '#ffe169')
      } else if (clampedCharge >= 0.5) {
        shakeIntensity = Math.max(shakeIntensity, 0.032)
      }
      onHit?.({
        weaponId: 'fists',
        damage,
        point: enemyMelee.point,
        normal: enemyMelee.normal,
        distance: enemyMelee.distance,
      })
    } else {
      const ray = new RapierMod.Ray(
        { x: camera.position.x, y: camera.position.y, z: camera.position.z },
        { x: tempForward.x, y: tempForward.y, z: tempForward.z },
      )
      const hit = world.castRayAndGetNormal(ray, spec.range, true, undefined, undefined, playerCollider)
      if (hit) {
        const hitPoint = new Vector3(
          camera.position.x + tempForward.x * hit.timeOfImpact,
          camera.position.y + tempForward.y * hit.timeOfImpact,
          camera.position.z + tempForward.z * hit.timeOfImpact,
        )
        const hitNormal = new Vector3(hit.normal.x, hit.normal.y, hit.normal.z)
        spawnImpact(hitPoint, '#ffd9ad', 0.95 + clampedCharge * 0.45, 0.16)
        audio.playPunchImpact(clampedCharge * 0.6, false)
        hitMarker = 0.12
        hitCrit = false
        onHit?.({
          weaponId: 'fists',
          damage,
          point: hitPoint,
          normal: hitNormal,
          distance: hit.timeOfImpact,
        })
      }
    }
    hudDirty = true
  }

  let assistSlow = 0
  /**
   * The aim assist for the weapon in hand: where to nudge the shot, and how hard. Only while aiming down sights or scoped,
   * only at an enemy near the crosshair, and only when nothing solid is between you.
   */
  function aimAssistFor(
    camera: PerspectiveCamera, forward: Vector3, world: Rapier.World, playerCollider: Rapier.Collider, RapierMod: typeof Rapier,
  ): { toward: Vector3; pull: number; closeness: number } | null {
    if (!equipped || !targets?.aimAssist || adsAmount < 0.5) return null
    const spec = WEAPON_SPECS[equipped]
    if (spec.kind !== 'gun' || spec.aimMode === 'none') return null
    const mode = scoped ? 'scope' : 'ads'
    const found = targets.aimAssist(camera.position, forward, spec.range, AIM_ASSIST_CONE[mode])
    if (!found) return null
    const toward = found.point.clone().sub(camera.position)
    const dist = toward.length()
    toward.divideScalar(dist || 1)
    const ray = new RapierMod.Ray(
      { x: camera.position.x, y: camera.position.y, z: camera.position.z }, { x: toward.x, y: toward.y, z: toward.z },
    )
    const blocker = world.castRay(ray, dist, true, undefined, undefined, playerCollider)
    if (blocker && blocker.timeOfImpact < dist - 0.7) return null
    // Strongest right on the crosshair, fading to nothing at the edge of the cone.
    const closeness = Math.max(0, 1 - found.angle / found.limit)
    return { toward, pull: AIM_ASSIST_PULL[mode] * adsAmount * (0.35 + 0.65 * closeness), closeness }
  }

  function fireCurrentWeapon(
    camera: PerspectiveCamera,
    world: Rapier.World,
    playerCollider: Rapier.Collider,
    RapierMod: typeof Rapier,
  ) {
    if (!equipped || equipped === 'fists' || reloading || fireCooldown > 0 || equipProgress < 0.72) return
    const spec = WEAPON_SPECS[equipped]

    if (spec.kind === 'melee') {
      const dualKatanas = equipped === 'katana' && katanaCount >= 2
      const effectiveRate = dualKatanas ? spec.fireRate * DUAL_KATANA_SPEED_MULT : spec.fireRate
      fireCooldown = 1 / effectiveRate
      slashDuration = dualKatanas ? 0.19 : 0.34
      slashTimer = slashDuration
      slashSide = -slashSide
      audio.playFire('katana')

      tempForward.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize()
      const enemyMelee = targets?.meleeSweep(camera.position, tempForward, spec.range + 0.55, spec.damage) ?? null
      if (enemyMelee) {
        spawnImpact(enemyMelee.point, enemyMelee.crit ? '#ffe169' : '#8fe2ff', enemyMelee.crit ? 1.85 : 1.5, 0.22)
        if (enemyMelee.crit) audio.playCritHit()
        else audio.playMeleeImpact()
        hitMarker = 0.22
        hitCrit = enemyMelee.crit
        onHit?.({
          weaponId: 'katana',
          damage: spec.damage,
          point: enemyMelee.point,
          normal: enemyMelee.normal,
          distance: enemyMelee.distance,
        })
      } else {
        const ray = new RapierMod.Ray(
          { x: camera.position.x, y: camera.position.y, z: camera.position.z },
          { x: tempForward.x, y: tempForward.y, z: tempForward.z },
        )
        const hit = world.castRayAndGetNormal(ray, spec.range, true, undefined, undefined, playerCollider)
        if (hit) {
          const hitPoint = new Vector3(
            camera.position.x + tempForward.x * hit.timeOfImpact,
            camera.position.y + tempForward.y * hit.timeOfImpact,
            camera.position.z + tempForward.z * hit.timeOfImpact,
          )
          const hitNormal = new Vector3(hit.normal.x, hit.normal.y, hit.normal.z)
          spawnImpact(hitPoint, '#8fe2ff', 1.4, 0.18)
          audio.playMeleeImpact()
          hitMarker = 0.14
          hitCrit = false
          onHit?.({
            weaponId: 'katana',
            damage: spec.damage,
            point: hitPoint,
            normal: hitNormal,
            distance: hit.timeOfImpact,
          })
        }
      }
      hudDirty = true
      return
    }

    if (spec.kind === 'throwable') {
      if (reserve.grenade <= 0) {
        audio.playDryFire('grenade')
        fireCooldown = 0.25
        return
      }
      reserve.grenade--
      scheduleProgressSave()
      fireCooldown = 1 / spec.fireRate
      throwAnimTimer = 0.38
      audio.playFire('grenade')

      const origin = new Vector3()
      const vel = new Vector3()
      computeThrowKinematics(camera, origin, vel)

      const thrown = assets.createThrownGrenade()
      thrown.root.position.copy(origin)
      effectsRoot.add(thrown.root)
      activeGrenades.push({
        mesh: thrown.root,
        ledMaterial: thrown.ledMaterial,
        pos: origin,
        vel,
        spin: new Vector3(6 + Math.random() * 5, 4 + Math.random() * 5, 5 + Math.random() * 4),
        fuse: GRENADE_FUSE,
      })
      hudDirty = true
      return
    }

    // Gun firing
    if (mag[equipped] <= 0) {
      audio.playDryFire(equipped)
      fireCooldown = 0.22
      if (spec.ammoType && reserve[spec.ammoType] > 0) {
        startReload()
      }
      return
    }

    mag[equipped]--
    scheduleProgressSave()
    fireCooldown = 1 / spec.fireRate
    audio.playFire(equipped)
    if (mag[equipped] === 0 && spec.magSize > 1) {
      audio.playEmptyClip()
    }

    // Compute aimed ray(s) with spread (hipfire vs ADS + stance + recoil bloom)
    const baseSpread = MathUtils.lerp(spec.hipSpread, spec.adsSpread, adsAmount) * stanceSpreadScale
    const totalSpread = baseSpread + bloom * (1 - adsAmount * 0.65)
    const pellets = spec.pellets ?? 1

    const baseForward = new Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize()
    const assist = aimAssistFor(camera, baseForward, world, playerCollider, RapierMod)
    if (assist) baseForward.lerp(assist.toward, assist.pull).normalize()
    tempRight.set(1, 0, 0).applyQuaternion(camera.quaternion).normalize()
    tempUp.set(0, 1, 0).applyQuaternion(camera.quaternion).normalize()

    // Tracer origin from actual 3D muzzle (or slightly below eye when scoped)
    const model = viewModels[equipped]
    const muzzleWorld = new Vector3()
    if (model.muzzle && !scoped) {
      muzzleWorld.copy(model.muzzle)
      model.root.localToWorld(muzzleWorld)
      if (!spec.silent) {
        muzzleFlash.position.copy(model.muzzle)
        muzzleFlash.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI)
        muzzleFlash.scale.setScalar(
          equipped === 'shotgun' ? 1.65 : equipped === 'sniper' ? 1.55 : equipped === 'machine-gun' ? 1.15 : 0.85,
        )
        muzzleFlash.visible = true
        muzzleFlashTimer = equipped === 'shotgun' ? 0.06 : 0.045
      }
    } else {
      muzzleWorld.copy(camera.position).addScaledVector(tempUp, -0.06).addScaledVector(baseForward, 0.5)
    }

    const tracerColor = equipped === 'sniper'
      ? '#9bfce6'
      : equipped === 'crossbow'
        ? '#d8c2ff'
        : equipped === 'shotgun'
          ? '#ffb35c'
          : equipped === 'machine-gun'
            ? '#ffd080'
            : '#ffefad'
    const tracerLife = equipped === 'sniper'
      ? 0.16
      : equipped === 'crossbow'
        ? 0.14
        : equipped === 'shotgun'
          ? 0.055
          : 0.065

    let anyEnemyHit = false
    let anyCrit = false
    let nearMissNotified = false

    for (let pelletIdx = 0; pelletIdx < pellets; pelletIdx++) {
      const spreadAngle = pellets > 1
        ? (pelletIdx / pellets) * Math.PI * 2 + (Math.random() - 0.5) * 0.55
        : Math.random() * Math.PI * 2
      const spreadMag = pellets > 1
        ? (pelletIdx === 0 ? Math.random() * 0.35 : 0.28 + 0.72 * Math.sqrt(Math.random())) * totalSpread
        : Math.random() * totalSpread

      tempForward.copy(baseForward)
        .addScaledVector(tempRight, Math.cos(spreadAngle) * spreadMag)
        .addScaledVector(tempUp, Math.sin(spreadAngle) * spreadMag)
        .normalize()

      const ray = new RapierMod.Ray(
        { x: camera.position.x, y: camera.position.y, z: camera.position.z },
        { x: tempForward.x, y: tempForward.y, z: tempForward.z },
      )
      const worldHit = world.castRayAndGetNormal(ray, spec.range, true, undefined, undefined, playerCollider)
      const worldDist = worldHit ? worldHit.timeOfImpact : spec.range
      const enemyHit = targets?.raycastHit(camera.position, tempForward, worldDist, spec.damage, equipped) ?? null

      let dist = worldDist
      let hitPoint: Vector3
      let hitNormal: Vector3 | null = null
      if (enemyHit) {
        dist = enemyHit.distance
        hitPoint = enemyHit.point
        hitNormal = enemyHit.normal
      } else {
        hitPoint = new Vector3(
          camera.position.x + tempForward.x * dist,
          camera.position.y + tempForward.y * dist,
          camera.position.z + tempForward.z * dist,
        )
        if (worldHit) hitNormal = new Vector3(worldHit.normal.x, worldHit.normal.y, worldHit.normal.z)
        if (!spec.silent && !nearMissNotified) {
          nearMissNotified = true
          targets?.notifyNearMiss(camera.position, tempForward, dist)
        }
      }

      spawnTracer(muzzleWorld, hitPoint, tracerColor, tracerLife)

      if (enemyHit) {
        anyEnemyHit = true
        if (enemyHit.crit) anyCrit = true
        spawnImpact(
          hitPoint,
          enemyHit.crit ? '#ffe169' : '#ff6b57',
          enemyHit.crit ? 1.95 : pellets > 1 ? 1.0 : 1.3,
          0.26,
        )
        onHit?.({
          weaponId: equipped,
          damage: enemyHit.crit ? spec.damage * 2 : spec.damage,
          point: hitPoint,
          normal: enemyHit.normal,
          distance: dist,
        })
      } else if (worldHit && hitNormal) {
        spawnImpact(
          hitPoint,
          equipped === 'sniper' ? '#7cf7da' : equipped === 'crossbow' ? '#d8c2ff' : '#ffd27d',
          equipped === 'sniper' ? 1.65 : pellets > 1 ? 0.72 : 0.95,
          0.24,
        )
        if (pelletIdx === 0) {
          onHit?.({
            weaponId: equipped,
            damage: spec.damage,
            point: hitPoint,
            normal: hitNormal,
            distance: dist,
          })
        }
      }
    }

    if (anyEnemyHit) {
      hitMarker = anyCrit ? 0.24 : 0.18
      hitCrit = anyCrit
      if (anyCrit) audio.playCritHit()
      else audio.playHitConfirm()
    }

    // Apply gun-specific recoil (camera kick + viewmodel kick + bloom)
    const adsRecoilDamp = 1 - adsAmount * 0.28
    const kickP = spec.recoilPitch * adsRecoilDamp * (0.9 + Math.random() * 0.22)
    const kickY = (Math.random() * 2 - 1) * spec.recoilYaw * adsRecoilDamp
    pendingRecoilPitch += kickP
    pendingRecoilYaw += kickY
    recoilRecoverPitch += kickP * 0.62
    recoilRecoverYaw += kickY * 0.5

    viewKickZ = Math.min(0.18, viewKickZ + spec.viewKickZ)
    viewKickPitch = Math.min(0.35, viewKickPitch + spec.viewKickPitch)
    viewKickRoll += (Math.random() > 0.5 ? 1 : -1) * (equipped === 'sniper' || equipped === 'shotgun' ? 0.09 : 0.035)
    bloom = Math.min(0.055, bloom + (equipped === 'machine-gun' ? 0.008 : equipped === 'shotgun' ? 0.018 : 0.012))

    if (equipped === 'pistol') slideKick = 1
    if (equipped === 'shotgun') shotgunPumpTimer = 1.0
    if (equipped === 'sniper') sniperBoltTimer = 1.0

    // Auto-reload when magazine runs dry and reserve exists
    if (mag[equipped] === 0 && spec.ammoType && reserve[spec.ammoType] > 0) {
      if (equipped === 'crossbow') {
        crossbowReloadDelay = 0.22
      } else if (equipped !== 'sniper') {
        startReload()
      }
    }

    hudDirty = true
  }

  function updateViewmodel(camera: PerspectiveCamera, dt: number, elapsed: number, moveSpeedRatio: number, active: boolean, riding: boolean, flying: boolean) {
    viewmodelRoot.position.copy(camera.position)
    viewmodelRoot.quaternion.copy(camera.quaternion)

    const shouldRenderView = active && !flying && equipped !== null && !scoped && (!riding || allowedOnBike(equipped))
    viewmodelRoot.visible = shouldRenderView
    if (!shouldRenderView || !equipped) {
      muzzleFlash.visible = false
      slashArcMesh.visible = false
      return
    }

    const spec = WEAPON_SPECS[equipped]
    const model = viewModels[equipped]

    // Smooth walk bob & idle breathing
    walkBobPhase += dt * (2.2 + moveSpeedRatio * 7.8)
    const bobScale = (1 - adsAmount * 0.85) * (0.18 + moveSpeedRatio * 0.82)
    const bobX = Math.cos(walkBobPhase) * 0.009 * bobScale
    const bobY = Math.abs(Math.sin(walkBobPhase)) * -0.011 * bobScale + Math.sin(elapsed * 1.9) * 0.0025 * (1 - adsAmount * 0.7)

    // Base hip vs ADS poses
    let hipX = 0.21
    let hipY = -0.19
    let hipZ = -0.40
    let hipRotX = 0
    let hipRotY = 0
    let hipRotZ = 0

    let adsX = 0
    let adsY = -model.sightY
    let adsZ = -0.31

    if (equipped === 'fists') {
      hipX = 0.24
      hipY = -0.22
      hipZ = -0.36
      hipRotX = 0.12
      hipRotY = -0.18
      hipRotZ = 0.14
      adsX = hipX
      adsY = hipY
      adsZ = hipZ
    } else if (equipped === 'katana') {
      hipX = 0.27
      hipY = -0.22
      hipZ = -0.38
      hipRotX = 0.42
      hipRotY = 0.28
      hipRotZ = 0.22
      adsX = hipX
      adsY = hipY
      adsZ = hipZ
    } else if (equipped === 'pistol') {
      hipX = 0.18
      hipY = -0.175
      hipZ = -0.35
      adsZ = -0.28
    } else if (equipped === 'shotgun') {
      hipX = 0.22
      hipY = -0.20
      hipZ = -0.44
      adsZ = -0.30
    } else if (equipped === 'machine-gun') {
      hipX = 0.215
      hipY = -0.195
      hipZ = -0.42
      adsZ = -0.31
    } else if (equipped === 'sniper') {
      hipX = 0.23
      hipY = -0.205
      hipZ = -0.46
      adsZ = -0.22
    } else if (equipped === 'crossbow') {
      hipX = 0.205
      hipY = -0.185
      hipZ = -0.40
      adsZ = -0.28
    } else if (equipped === 'grenade') {
      hipX = 0.22
      hipY = -0.20
      hipZ = -0.34
      adsX = 0.16
      adsY = -0.14
      adsZ = -0.30
    }

    const smoothAds = adsAmount * adsAmount * (3 - 2 * adsAmount)
    let px = MathUtils.lerp(hipX, adsX, smoothAds) + bobX
    let py = MathUtils.lerp(hipY, adsY, smoothAds) + bobY
    let pz = MathUtils.lerp(hipZ, adsZ, smoothAds) + viewKickZ
    let rx = MathUtils.lerp(hipRotX, 0, smoothAds) + viewKickPitch
    let ry = MathUtils.lerp(hipRotY, 0, smoothAds)
    let rz = MathUtils.lerp(hipRotZ, 0, smoothAds) + viewKickRoll

    // Equip raise transition
    if (equipProgress < 1) {
      const lift = (1 - equipProgress) * (1 - equipProgress)
      py -= lift * 0.24
      rx -= lift * 0.55
    }

    // Unique gun reload animations
    if (reloading) {
      const p = Math.min(1, reloadTimer / reloadDuration)
      if (equipped === 'pistol') {
        const tilt = Math.sin(p * Math.PI)
        rz += tilt * 0.58
        rx += tilt * 0.22
        py -= tilt * 0.04
        if (model.magazine) {
          const drop = p < 0.28 ? p / 0.28 : p < 0.62 ? 1 : p < 0.8 ? 1 - (p - 0.62) / 0.18 : 0
          model.magazine.position.set(0, -drop * 0.18, drop * 0.04)
        }
        if (model.slide) {
          const rack = p > 0.8 && p < 0.96 ? Math.sin(((p - 0.8) / 0.16) * Math.PI) : 0
          model.slide.position.set(0, 0, rack * 0.048)
        }
      } else if (equipped === 'shotgun') {
        const tilt = Math.sin(p * Math.PI)
        rz += tilt * 0.48
        rx += tilt * 0.24
        py -= tilt * 0.03
        if (model.slide) {
          const rack = p > 0.78 && p < 0.96 ? Math.sin(((p - 0.78) / 0.18) * Math.PI) : 0
          model.slide.position.set(0, 0, rack * 0.095)
        }
      } else if (equipped === 'crossbow') {
        const tilt = Math.sin(p * Math.PI)
        rx -= tilt * 0.18
        py -= tilt * 0.045
        if (model.slide) {
          // Draw bowstring smoothly back into locked notch
          const draw = Math.min(1, p / 0.58)
          model.slide.position.set(0, 0, MathUtils.lerp(-0.16, 0, draw))
        }
        if (model.arrow) {
          model.arrow.visible = p > 0.45
          const loadSlide = p > 0.45 ? Math.min(1, (p - 0.45) / 0.42) : 0
          model.arrow.position.set(0, (1 - loadSlide) * 0.04, (1 - loadSlide) * -0.12)
        }
      } else if (equipped === 'machine-gun') {
        const tilt = Math.sin(p * Math.PI)
        rz += tilt * 0.44
        rx += tilt * 0.26
        px -= tilt * 0.04
        if (model.magazine) {
          const drop = p < 0.22 ? p / 0.22 : p < 0.58 ? 1 : p < 0.74 ? 1 - (p - 0.58) / 0.16 : 0
          model.magazine.position.set(0, -drop * 0.22, 0)
        }
        if (model.bolt) {
          const pull = p > 0.76 && p < 0.94 ? Math.sin(((p - 0.76) / 0.18) * Math.PI) : 0
          model.bolt.position.set(0, 0, pull * 0.065)
        }
      } else if (equipped === 'sniper') {
        const tilt = Math.sin(p * Math.PI)
        rz += tilt * 0.36
        rx += tilt * 0.18
        if (model.bolt) {
          const open = p < 0.15 ? p / 0.15 : p < 0.82 ? 1 : 1 - (p - 0.82) / 0.18
          const pull = p > 0.1 && p < 0.82 ? Math.sin(Math.min(1, (p - 0.1) / 0.12) * Math.PI * 0.5) : 0
          model.bolt.rotation.z = open * 1.1
          model.bolt.position.set(0.026, 0.04, 0.035 + pull * 0.085)
        }
        if (model.magazine) {
          const drop = p > 0.22 && p < 0.75 ? Math.sin(((p - 0.22) / 0.53) * Math.PI) : 0
          model.magazine.position.set(0, -drop * 0.19, 0)
        }
      }
    } else {
      // Reset reloadable parts cleanly
      if (model.magazine) model.magazine.position.set(0, 0, 0)
      if (equipped === 'shotgun' && model.slide) {
        if (shotgunPumpTimer > 0) {
          const sp = 1 - shotgunPumpTimer
          const pump = sp > 0.25 && sp < 0.88 ? Math.sin(((sp - 0.25) / 0.63) * Math.PI) : 0
          model.slide.position.set(0, 0, pump * 0.095)
          rz += pump * 0.14
        } else {
          model.slide.position.set(0, 0, 0)
        }
      } else if (equipped === 'crossbow') {
        if (model.slide) {
          model.slide.position.set(0, 0, mag.crossbow > 0 ? 0 : -0.16)
        }
        if (model.arrow) {
          model.arrow.visible = mag.crossbow > 0
          model.arrow.position.set(0, 0, 0)
        }
      } else if (model.slide) {
        model.slide.position.set(0, 0, slideKick * 0.042)
      }
      if (equipped === 'sniper' && model.bolt) {
        if (sniperBoltTimer > 0) {
          const bp = 1 - sniperBoltTimer
          if (bp > 0.28 && bp < 0.88) {
            const cycle = (bp - 0.28) / 0.6
            const lift = Math.sin(cycle * Math.PI)
            const pull = cycle > 0.15 && cycle < 0.85 ? Math.sin(((cycle - 0.15) / 0.7) * Math.PI) : 0
            model.bolt.rotation.z = lift * 1.1
            model.bolt.position.set(0.026, 0.04, 0.035 + pull * 0.075)
            rz += lift * 0.12
          } else {
            model.bolt.rotation.set(0, 0, 0)
            model.bolt.position.set(0.026, 0.04, 0.035)
          }
        } else {
          model.bolt.rotation.set(0, 0, 0)
          model.bolt.position.set(0.026, 0.04, 0.035)
        }
      } else if (model.bolt) {
        model.bolt.position.set(0, 0, 0)
      }
    }

    // Off-hand viewmodel (bare left fist OR dual-wield left katana)
    const showDualKatanas = equipped === 'katana' && katanaCount >= 2
    const showFists = equipped === 'fists'
    leftViewHolder.visible = showFists || showDualKatanas
    leftFistRoot.visible = showFists
    leftKatanaRoot.visible = showDualKatanas

    let lpx = -0.24 - bobX
    let lpy = -0.22 + bobY
    let lpz = -0.38
    let lrx = 0.12
    let lry = 0.18
    let lrz = -0.14

    if (showDualKatanas) {
      lpx = -0.27 - bobX
      lpy = -0.22 + bobY
      lpz = -0.38
      lrx = 0.42
      lry = -0.28
      lrz = -0.22
    }

    if (equipProgress < 1 && leftViewHolder.visible) {
      const lift = (1 - equipProgress) * (1 - equipProgress)
      lpy -= lift * 0.24
      lrx -= lift * 0.55
    }

    // Bare fists boxing guard, charge wind-up, and jab/haymaker animation
    if (showFists) {
      const guardBounce = Math.sin(elapsed * 4.4) * 0.008
      py += guardBounce
      lpy -= guardBounce

      // Next fist to throw winds up while charging
      const chargingRight = -punchSide > 0
      if (punchCharging && punchCharge > 0) {
        const shake = punchCharge > 0.72 ? (Math.sin(elapsed * 58) * 0.007 * (punchCharge - 0.72) / 0.28) : 0
        if (chargingRight) {
          px += punchCharge * 0.07 + shake
          py -= punchCharge * 0.045
          pz += punchCharge * 0.15
          rx += punchCharge * 0.24
          ry -= punchCharge * 0.28
          rz -= punchCharge * 0.22
          // Off-hand tightens guard
          lpx += punchCharge * 0.04
          lpy += punchCharge * 0.025
          lpz -= punchCharge * 0.03
        } else {
          lpx -= punchCharge * 0.07 + shake
          lpy -= punchCharge * 0.045
          lpz += punchCharge * 0.15
          lrx += punchCharge * 0.24
          lry += punchCharge * 0.28
          lrz += punchCharge * 0.22
          // Off-hand tightens guard
          px -= punchCharge * 0.04
          py += punchCharge * 0.025
          pz -= punchCharge * 0.03
        }
      }

      if (punchTimer > 0) {
        const t = 1 - punchTimer / punchDuration
        // Fast punch extension peaking around t = 0.34, then smooth retraction
        const thrust = t < 0.34
          ? Math.sin((t / 0.34) * Math.PI * 0.5)
          : Math.cos(((t - 0.34) / 0.66) * Math.PI * 0.5)
        const boost = 1 + punchPower * 0.42
        if (punchSide > 0) {
          px -= thrust * 0.18 * boost
          py += thrust * 0.065 * boost
          pz -= thrust * 0.32 * boost
          rx -= thrust * 0.22
          ry += thrust * 0.38
          rz += thrust * 0.55
          // Subtle counter-recoil on left guard fist
          lpz += thrust * 0.045
        } else {
          lpx += thrust * 0.18 * boost
          lpy += thrust * 0.065 * boost
          lpz -= thrust * 0.32 * boost
          lrx -= thrust * 0.22
          lry -= thrust * 0.38
          lrz -= thrust * 0.55
          pz += thrust * 0.045
        }
      }
    }

    // Katana alternating diagonal slash animation (single or dual-wield!)
    if (equipped === 'katana' && slashTimer > 0) {
      const t = 1 - slashTimer / slashDuration
      const swing = Math.sin(t * Math.PI)
      const sweep = Math.sin((t - 0.18) * Math.PI * 1.15)
      if (!showDualKatanas || slashSide > 0) {
        px -= (showDualKatanas ? 1 : slashSide) * sweep * 0.34
        py += (0.14 - t * 0.28) * swing
        pz -= swing * 0.18
        rx -= swing * 0.95
        ry += (showDualKatanas ? 1 : slashSide) * sweep * 1.35
        rz += (showDualKatanas ? 1 : slashSide) * swing * 1.1
        if (showDualKatanas) {
          // Off-hand left blade dips smoothly into ready counter-stance
          lpx -= swing * 0.04
          lpy -= swing * 0.04
          lpz += swing * 0.05
        }
      } else {
        // Dual-wield left katana slashes across from left to right!
        lpx += sweep * 0.34
        lpy += (0.14 - t * 0.28) * swing
        lpz -= swing * 0.18
        lrx -= swing * 0.95
        lry -= sweep * 1.35
        lrz -= swing * 1.1
        // Right blade holds ready counter-stance
        px += swing * 0.04
        py -= swing * 0.04
        pz += swing * 0.05
      }

      slashArcMesh.visible = t > 0.12 && t < 0.68
      if (slashArcMesh.visible) {
        const arcPhase = (t - 0.12) / 0.56
        slashArcMesh.position.set(0, -0.02, -0.58)
        slashArcMesh.rotation.set(0.15, 0, slashSide > 0 ? -0.55 + arcPhase * 0.8 : Math.PI + 0.55 - arcPhase * 0.8)
        slashArcMat.opacity = Math.sin(arcPhase * Math.PI) * 0.65
      }
    } else {
      slashArcMesh.visible = false
    }

    // Grenade pin pull & throw animation
    if (equipped === 'grenade') {
      if (model.pin) {
        const pinPulled = rightHeld && reserve.grenade > 0 ? 1 : 0
        model.pin.position.set(0.024 + pinPulled * 0.055, 0.068 + pinPulled * 0.02, 0)
      }
      if (throwAnimTimer > 0) {
        const t = 1 - throwAnimTimer / 0.38
        const arc = Math.sin(t * Math.PI)
        py -= arc * 0.16
        pz -= arc * 0.25
        rx -= arc * 0.8
      }
      // Hide held grenade when out of grenades
      model.root.visible = reserve.grenade > 0
    }

    viewHolder.position.set(px, py, pz)
    viewHolder.rotation.set(rx, ry, rz, 'YXZ')
    leftViewHolder.position.set(lpx, lpy, lpz)
    leftViewHolder.rotation.set(lrx, lry, lrz, 'YXZ')

    if (muzzleFlashTimer > 0) {
      muzzleFlashTimer = Math.max(0, muzzleFlashTimer - dt)
      if (muzzleFlashTimer <= 0) muzzleFlash.visible = false
    }

    // Check sniper / crossbow auto-reload after action settles on empty mag
    if (equipped === 'sniper' && !reloading && mag.sniper === 0 && sniperBoltTimer <= 0 && spec.ammoType && reserve[spec.ammoType] > 0) {
      startReload()
    }
    if (equipped === 'crossbow' && !reloading && mag.crossbow === 0 && crossbowReloadDelay <= 0 && spec.ammoType && reserve[spec.ammoType] > 0) {
      startReload()
    }
  }

  showActiveViewModel()

  return {
    pickupsRoot,
    setWorldPickups,
    flushProgress,
    suspendSaving,
    viewmodelRoot,
    effectsRoot,

    setLeftMouse(down: boolean) {
      if (down && !leftHeld) leftJustPressed = true
      leftHeld = down
    },

    setRightMouse(down: boolean) {
      if (down && !rightHeld && ridingState && !hasGunWithAmmo()) {
        if (hornCooldown <= 0) {
          audio.playHorn()
          hornCooldown = 0.38
        }
        return
      }
      rightHeld = down
    },

    honkHorn() {
      if (hornCooldown <= 0) {
        audio.playHorn()
        hornCooldown = 0.38
      }
    },

    setRiding(nextRiding: boolean) {
      if (ridingState === nextRiding) return
      ridingState = nextRiding
      resetPunchCharge()
      if (nextRiding) {
        if (!equipped || !allowedOnBike(equipped)) {
          const next = bestBikeWeapon()
          cancelReload()
          equipped = next
          equipProgress = 0
          adsAmount = 0
          scoped = false
          wasAimingGrenade = false
          showActiveViewModel()
        }
        if (!hasGunWithAmmo()) {
          rightHeld = false
          adsAmount = 0
          scoped = false
        }
      } else if (!equipped) {
        // Restore unarmed fists (or first owned weapon) when stepping off the bike
        const fallback = owned.size === 0 ? 'fists' : (WEAPON_ORDER.find((id) => owned.has(id)) ?? 'fists')
        equipped = fallback
        equipProgress = 0
        showActiveViewModel()
      }
      hudDirty = true
    },

    audio,

    getJumpMultiplier(): number {
      return equipped === 'katana' && katanaCount >= 2 ? Math.sqrt(DUAL_KATANA_JUMP_HEIGHT_MULT) : 1
    },

    clearInputs() {
      leftHeld = false
      leftJustPressed = false
      rightHeld = false
      wasAimingGrenade = false
      resetPunchCharge()
      adsAmount = 0
      scoped = false
      arcLine.visible = false
      landingGroup.visible = false
      for (const bead of arcBeads) bead.visible = false
      hudDirty = true
    },

    equipSlot(slot: number) {
      if (slot === 0) {
        equip('fists')
        return
      }
      const id = WEAPON_ORDER[slot - 1]
      if (id) equip(id)
    },

    cycleWeapon,
    quickSwap,
    startReload,
    useHealthPotion,

    tryInteractPickup(position: { x: number; y: number; z: number }, world?: Rapier.World,
      playerCollider?: Rapier.Collider, RapierMod?: typeof Rapier): boolean {
      let best: PickupRuntime | null = null
      let bestDistSq = PICKUP_INTERACT_RANGE * PICKUP_INTERACT_RANGE
      for (const p of pickups) {
        if (p.availableAt === null || p.availableAt > Date.now()) continue
        const dx = p.def.x - position.x
        const dz = p.def.z - position.z
        const dy = Math.abs(p.baseY - position.y)
        const dSq = dx * dx + dz * dz
        if (dSq < bestDistSq && dy < 2.6 && pickupInSight(p, position, world, playerCollider, RapierMod)) {
          bestDistSq = dSq
          best = p
        }
      }
      return best ? collectPickup(best) : false
    },

    update(
      dt: number,
      elapsed: number,
      camera: PerspectiveCamera,
      playerPos: { x: number; y: number; z: number },
      moveSpeedRatio: number,
      active: boolean,
      riding: boolean,
      flying: boolean,
      lowPerformance: boolean,
      world?: Rapier.World,
      playerCollider?: Rapier.Collider,
      RapierMod?: typeof Rapier,
      stance: 'stand' | 'crouch' | 'prone' = 'stand',
    ): WeaponStepResult {
      stanceSpreadScale = stance === 'prone' ? 0.58 : stance === 'crouch' ? 0.78 : 1
      // Animate floating, rotating, glowing world pickups (auto-pickup for ammo & health, manual E-key for weapons)
      let nearestPrompt: string | null = null
      let nearestDistSq = PICKUP_INTERACT_RANGE * PICKUP_INTERACT_RANGE
      const autoRangeSq = AUTO_PICKUP_RANGE * AUTO_PICKUP_RANGE
      const cullDistSq = lowPerformance ? 150 * 150 : 320 * 320
      const now = Date.now()

      for (const p of pickups) {
        if (p.availableAt === null || p.availableAt > now) continue

        const dx = p.def.x - playerPos.x
        const dz = p.def.z - playerPos.z
        const horizSq = dx * dx + dz * dz
        const visible = horizSq <= cullDistSq
        p.root.visible = visible
        if (!visible) continue

        // Smooth gentle bob + slow rotation + glowing aura pulse
        const bob = Math.sin(elapsed * 2.15 + p.phase) * 0.14
        p.item.position.y = bob
        p.item.rotation.y = elapsed * 1.15 + p.phase
        p.glow.position.y = bob
        const pulse = 0.88 + 0.14 * Math.sin(elapsed * 3.1 + p.phase)
        p.glow.scale.setScalar((p.def.kind === 'weapon' ? 1.48 : 1.15) * pulse)
        p.ringMaterial.opacity = 0.36 + 0.18 * Math.sin(elapsed * 3.1 + p.phase)

        if (active && !flying && !riding) {
          const dy = Math.abs(p.baseY - playerPos.y)
          if (dy < 2.6) {
            // Auto-pickup ammo & health potions when walking over them
            const topsUpOwnedGun = p.def.kind === 'weapon' && !!p.def.weaponId && p.def.weaponId !== 'katana'
              && owned.has(p.def.weaponId) && !!WEAPON_SPECS[p.def.weaponId].ammoType
            if ((p.def.kind === 'ammo' || p.def.kind === 'health' || topsUpOwnedGun) && horizSq <= autoRangeSq) {
              if (collectPickup(p, true)) continue
            }
            // Show manual E pickup prompt for weapons within interact range
            if (p.def.kind === 'weapon' && horizSq < nearestDistSq && pickupInSight(p, playerPos, world, playerCollider, RapierMod)) {
              nearestDistSq = horizSq
              const name = pickupDisplayName(p.def)
              if (p.def.weaponId) {
                const wSpec = WEAPON_SPECS[p.def.weaponId]
                if (p.def.weaponId === 'katana') {
                  if (katanaCount === 0) nearestPrompt = `Pick up ${name}`
                  else if (katanaCount === 1) nearestPrompt = 'Dual Wield Katana (2× Speed · 1.5× Jump)'
                  else nearestPrompt = 'Dual Katanas equipped'
                } else if (owned.has(p.def.weaponId)) {
                  if (wSpec.ammoType && reserve[wSpec.ammoType] >= AMMO_SPECS[wSpec.ammoType].maxReserve) {
                    nearestPrompt = `${AMMO_SPECS[wSpec.ammoType].shortName} full`
                  } else {
                    nearestPrompt = wSpec.kind === 'gun' ? `Take ammo from ${name}` : `Pick up ${name}`
                  }
                } else {
                  const swap = weaponToSwapFor(p.def.weaponId)
                  nearestPrompt = swap ? `Swap ${WEAPON_SPECS[swap].name} for ${name}` : `Pick up ${name}`
                }
              }
            }
          }
        }
      }

      if (nearestPrompt !== nearPickupPrompt) {
        nearPickupPrompt = nearestPrompt
        hudDirty = true
      }

      // Update toast timeout
      if (toast) {
        toast.remaining -= dt
        if (toast.remaining <= 0) {
          toast = null
          hudDirty = true
        }
      }

      // Decay timers & visual kicks
      fireCooldown = Math.max(0, fireCooldown - dt)
      hornCooldown = Math.max(0, hornCooldown - dt)
      equipProgress = Math.min(1, equipProgress + dt * 4.2)
      viewKickZ *= Math.exp(-15 * dt)
      viewKickPitch *= Math.exp(-13 * dt)
      viewKickRoll *= Math.exp(-12 * dt)
      slideKick *= Math.exp(-24 * dt)
      bloom = Math.max(0, bloom - dt * 0.085)
      if (sniperBoltTimer > 0) sniperBoltTimer = Math.max(0, sniperBoltTimer - dt * 0.95)
      if (shotgunPumpTimer > 0) shotgunPumpTimer = Math.max(0, shotgunPumpTimer - dt * 1.45)
      if (crossbowReloadDelay > 0) crossbowReloadDelay = Math.max(0, crossbowReloadDelay - dt)
      if (slashTimer > 0) slashTimer = Math.max(0, slashTimer - dt)
      if (punchTimer > 0) punchTimer = Math.max(0, punchTimer - dt)
      if (throwAnimTimer > 0) throwAnimTimer = Math.max(0, throwAnimTimer - dt)
      if (hitMarker > 0) {
        hitMarker = Math.max(0, hitMarker - dt)
        if (hitMarker === 0) hudDirty = true
      }
      shakeIntensity *= Math.exp(-7.5 * dt)

      // Update active reload
      if (reloading && equipped) {
        if (flying || (riding && !allowedOnBike(equipped))) {
          cancelReload()
        } else {
          reloadTimer += dt
          hudDirty = true
          if (reloadTimer >= reloadDuration) {
            const spec = WEAPON_SPECS[equipped]
            if (spec.ammoType) {
              const needed = spec.magSize - mag[equipped]
              const taken = Math.min(needed, reserve[spec.ammoType])
              mag[equipped] += taken
              reserve[spec.ammoType] -= taken
              if (taken) scheduleProgressSave()
            }
            cancelReload()
          }
        }
      }

      // Sync riding mode & enforce no melee on motorcycle
      if (riding !== ridingState) {
        ridingState = riding
        resetPunchCharge()
        if (riding && (!equipped || !allowedOnBike(equipped))) {
          cancelReload()
          equipped = bestBikeWeapon()
          equipProgress = 0
          adsAmount = 0
          scoped = false
          wasAimingGrenade = false
          showActiveViewModel()
        } else if (!riding && !equipped) {
          equipped = owned.size === 0 ? 'fists' : (WEAPON_ORDER.find((id) => owned.has(id)) ?? 'fists')
          equipProgress = 0
          showActiveViewModel()
        }
        hudDirty = true
      }

      // ADS & Sniper Scope state (allowed while riding if holding a non-melee weapon & armed!)
      const gunArmed = hasGunWithAmmo()
      const canUseWeapon = active && !flying && equipped !== null && (!riding || allowedOnBike(equipped))
      const spec = equipped ? WEAPON_SPECS[equipped] : null
      const canRightAim = canUseWeapon && (!riding || gunArmed)
      const wantsAds = canRightAim && rightHeld && !reloading && spec !== null && spec.aimMode !== 'none'
      const targetAds = wantsAds ? 1 : 0
      const adsRate = spec ? spec.adsSpeed : 10
      const prevAds = adsAmount
      adsAmount += (targetAds - adsAmount) * (1 - Math.exp(-adsRate * dt))
      if (Math.abs(adsAmount - targetAds) < 0.002) adsAmount = targetAds

      const nextScoped = Boolean(canUseWeapon && spec?.aimMode === 'scope' && adsAmount >= 0.74)
      if (nextScoped !== scoped) {
        scoped = nextScoped
        hudDirty = true
      }
      if (Math.abs(prevAds - adsAmount) > 0.015) hudDirty = true

      // Trigger firing (fists hold-to-charge / tap-to-jab at 3/s, dual katana flurry, or gun/throwable)
      if (canUseWeapon && spec && world && playerCollider && RapierMod) {
        if (equipped === 'fists') {
          if (equipProgress >= 0.65) {
            if (leftJustPressed) {
              if (fireCooldown <= 0) {
                punchCharging = true
                punchChargeTime = 0
                punchCharge = 0
                hudDirty = true
              } else if (fireCooldown <= 0.14) {
                punchQueued = true
              }
            }
            if (punchQueued && fireCooldown <= 0) {
              punchQueued = false
              if (leftHeld) {
                punchCharging = true
                punchChargeTime = 0
                punchCharge = 0
                hudDirty = true
              } else {
                firePunch(0, camera, world, playerCollider, RapierMod)
              }
            }
            if (punchCharging) {
              if (leftHeld) {
                punchChargeTime += dt
                const nextCharge = MathUtils.clamp((punchChargeTime - FIST_CHARGE_DELAY_S) / FIST_CHARGE_DURATION_S, 0, 1)
                if (Math.abs(nextCharge - punchCharge) > 0.015) hudDirty = true
                punchCharge = nextCharge
              } else {
                const releasedCharge = punchCharge
                punchCharging = false
                punchChargeTime = 0
                punchCharge = 0
                firePunch(releasedCharge, camera, world, playerCollider, RapierMod)
              }
            }
          }
        } else {
          resetPunchCharge()
          const allowHold = spec.automatic || (equipped === 'katana' && katanaCount >= 2)
          const trigger = allowHold ? leftHeld : leftJustPressed
          if (trigger) {
            fireCurrentWeapon(camera, world, playerCollider, RapierMod)
          }
        }
      } else {
        resetPunchCharge()
      }
      leftJustPressed = false

      // Smooth recoil camera recovery
      let recoilDeltaPitch = pendingRecoilPitch
      let recoilDeltaYaw = pendingRecoilYaw
      pendingRecoilPitch = 0
      pendingRecoilYaw = 0

      if (Math.abs(recoilRecoverPitch) > 1e-5 || Math.abs(recoilRecoverYaw) > 1e-5) {
        const recoverFactor = 1 - Math.exp(-7.5 * dt)
        const dp = recoilRecoverPitch * recoverFactor
        const dy = recoilRecoverYaw * recoverFactor
        recoilDeltaPitch -= dp
        recoilDeltaYaw -= dy
        recoilRecoverPitch -= dp
        recoilRecoverYaw -= dy
      }

      // Subtle breathing sway while sniper-scoped
      if (scoped) {
        scopeSwayTime += dt
        recoilDeltaPitch += Math.cos(scopeSwayTime * 1.45) * 0.00018
        recoilDeltaYaw += Math.sin(scopeSwayTime * 0.95) * 0.00014
      }

      // Update grenade lob preview arc when aiming a grenade
      if (canUseWeapon && world && playerCollider && RapierMod) {
        updateGrenadeArcPreview(camera, world, playerCollider, RapierMod, elapsed)
      } else {
        arcLine.visible = false
        landingGroup.visible = false
        for (const bead of arcBeads) bead.visible = false
      }

      // Update live thrown grenades (bouncing physics + fuse detonation)
      for (let i = activeGrenades.length - 1; i >= 0; i--) {
        const g = activeGrenades[i]
        g.fuse -= dt
        g.vel.y -= GRENADE_GRAVITY * dt

        const dx = g.vel.x * dt
        const dy = g.vel.y * dt
        const dz = g.vel.z * dt
        const segLen = Math.hypot(dx, dy, dz)

        if (segLen > 1e-4 && world && playerCollider && RapierMod) {
          const ray = new RapierMod.Ray(
            { x: g.pos.x, y: g.pos.y, z: g.pos.z },
            { x: dx / segLen, y: dy / segLen, z: dz / segLen },
          )
          const hit = world.castRayAndGetNormal(ray, segLen + 0.08, true, undefined, undefined, playerCollider)
          if (hit) {
            const normal = tempVecA.set(hit.normal.x, hit.normal.y, hit.normal.z).normalize()
            const hitDist = Math.max(0, hit.timeOfImpact - 0.06)
            g.pos.x += (dx / segLen) * hitDist
            g.pos.y += (dy / segLen) * hitDist
            g.pos.z += (dz / segLen) * hitDist
            const speed = g.vel.length()
            if (speed > 1.2) audio.playBounce(speed, g.pos)
            // Reflect velocity with realistic bounce restitution + ground friction
            const vn = g.vel.dot(normal)
            if (vn < 0) {
              g.vel.addScaledVector(normal, -1.48 * vn)
              g.vel.multiplyScalar(0.68)
              if (Math.abs(normal.y) > 0.6 && g.vel.length() < 0.7) {
                g.vel.set(0, 0, 0)
                g.spin.multiplyScalar(0.2)
              }
            }
          } else {
            g.pos.set(g.pos.x + dx, g.pos.y + dy, g.pos.z + dz)
          }
        } else {
          g.pos.set(g.pos.x + dx, g.pos.y + dy, g.pos.z + dz)
        }

        g.mesh.position.copy(g.pos)
        g.mesh.rotation.x += g.spin.x * dt
        g.mesh.rotation.y += g.spin.y * dt
        g.mesh.rotation.z += g.spin.z * dt
        // Blink red fuse LED faster right before detonation
        const blinkRate = g.fuse < 0.7 ? 24 : 9
        const blinkOn = Math.sin(elapsed * blinkRate) > 0
        g.ledMaterial.color.set(blinkOn ? '#ff3838' : '#3a1111')

        if (g.fuse <= 0) {
          effectsRoot.remove(g.mesh)
          g.ledMaterial.dispose()
          spawnExplosion(g.pos, camera.position)
          activeGrenades.splice(i, 1)
        }
      }

      // Update tracers
      for (const tracer of tracers) {
        if (!tracer.line.visible) continue
        tracer.age += dt
        const fade = 1 - tracer.age / tracer.life
        if (fade <= 0) {
          tracer.line.visible = false
        } else {
          tracer.material.opacity = fade * 0.95
        }
      }

      // Update impacts
      for (const imp of impacts) {
        if (!imp.mesh.visible) continue
        imp.age += dt
        const fade = 1 - imp.age / imp.life
        if (fade <= 0) {
          imp.mesh.visible = false
        } else {
          imp.material.opacity = fade * 0.92
          imp.mesh.scale.setScalar(imp.baseScale * (0.65 + (1 - fade) * 1.15))
        }
      }

      // Update explosions
      for (let i = explosions.length - 1; i >= 0; i--) {
        const exp = explosions[i]
        exp.age += dt
        const t = exp.age / exp.life
        if (t >= 1) {
          effectsRoot.remove(exp.group)
          exp.coreMat.dispose()
          exp.ringMat.dispose()
          explosions.splice(i, 1)
        } else {
          const easeOut = 1 - Math.pow(1 - t, 3)
          exp.core.scale.setScalar(0.5 + easeOut * exp.radius * 0.62)
          exp.coreMat.opacity = Math.pow(1 - t, 1.8) * 0.88
          exp.ring.scale.setScalar(0.5 + easeOut * exp.radius * 1.05)
          exp.ringMat.opacity = (1 - t) * 0.85
        }
      }

      // Update first-person viewmodel transform & animations
      updateViewmodel(camera, dt, elapsed, moveSpeedRatio, active, riding, flying)

      // Compute FOV & sensitivity for ADS / Scope
      const targetFov = spec && spec.aimMode !== 'none'
        ? MathUtils.lerp(68, spec.adsFov, adsAmount)
        : 68
      let sensitivityScale = spec && spec.aimMode !== 'none'
        ? MathUtils.lerp(1, spec.adsSensitivity, adsAmount)
        : 1
      // Aim assist, look slowing: the view eases a little as the crosshair passes over an enemy.
      let slowTarget = 0
      if (active && !riding && !flying && world && playerCollider && RapierMod && adsAmount >= 0.5) {
        tempForward.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize()
        const assist = aimAssistFor(camera, tempForward, world, playerCollider, RapierMod)
        if (assist) slowTarget = assist.closeness
      }
      assistSlow += (slowTarget - assistSlow) * (1 - Math.exp(-10 * dt))
      sensitivityScale *= 1 - AIM_ASSIST_SLOW * assistSlow

      const shakeOffsetX = shakeIntensity > 0.001 ? (Math.random() - 0.5) * shakeIntensity : 0
      const shakeOffsetY = shakeIntensity > 0.001 ? (Math.random() - 0.5) * shakeIntensity : 0

      // Throttle routine HUD updates during continuous animations (e.g. reload bar / punch charge)
      const nowHudDirty = hudDirty && (elapsed - lastHudPushTime >= 0.032 || (!reloading && !punchCharging))
      if (nowHudDirty) {
        hudDirty = false
        lastHudPushTime = elapsed
      }

      return {
        fov: targetFov,
        sensitivityScale,
        recoilDeltaPitch,
        recoilDeltaYaw,
        shakeOffsetX,
        shakeOffsetY,
        hudDirty: nowHudDirty,
      }
    },

    getHudSnapshot(): WeaponHudSnapshot {
      const spec = equipped ? WEAPON_SPECS[equipped] : null
      const spread = spec
        ? MathUtils.lerp(spec.hipSpread, spec.adsSpread, adsAmount) * stanceSpreadScale + bloom
        : 0
      return {
        equipped,
        owned: WEAPON_ORDER.filter((id) => owned.has(id)),
        katanaCount,
        mag: { ...mag },
        reserve: { ...reserve },
        healthPotions,
        healthPotionsMax: HEALTH_POTION.maxCarry,
        reloading,
        reloadProgress: reloading ? Math.min(1, reloadTimer / reloadDuration) : 0,
        punchCharge,
        punchCharging,
        aimMode: spec?.aimMode ?? 'none',
        adsAmount,
        scoped,
        spread,
        hitMarker,
        hitCrit,
        canHonkOnBike: !hasGunWithAmmo(),
        toast: toast ? { id: toast.id, text: toast.text, accent: toast.accent } : null,
        nearPickupPrompt,
      }
    },

    dispose() {
      if (saveTimer !== undefined) flushProgress()
      assets.dispose()
      if (ownsAudio) audio.dispose()
      slashArcGeo.dispose()
      slashArcMat.dispose()
      arcGeo.dispose()
      arcMat.dispose()
      arcBeadGeo.dispose()
      arcBeadMat.dispose()
      outerRingGeo.dispose()
      outerRingMat.dispose()
      innerFillGeo.dispose()
      innerFillMat.dispose()
      centerRingGeo.dispose()
      centerRingMat.dispose()
      impactGeo.dispose()
      explosionSphereGeo.dispose()
      explosionRingGeo.dispose()
      for (const t of tracers) {
        t.line.geometry.dispose()
        t.material.dispose()
      }
      for (const imp of impacts) imp.material.dispose()
      for (const g of activeGrenades) g.ledMaterial.dispose()
      for (const e of explosions) {
        e.coreMat.dispose()
        e.ringMat.dispose()
      }
    },
  }
}
