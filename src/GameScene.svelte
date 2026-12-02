<script lang="ts">
  import { T, useLoader, useTask } from '@threlte/core'
  import type Rapier from '@dimforge/rapier3d-compat'
  import { onDestroy, onMount, untrack } from 'svelte'
  import { Group, PerspectiveCamera, Vector3 } from 'three'
  import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
  import motorcycleUrl from './assets/motorcycle.glb?url'
  import Block from './Block.svelte'
  import { findWallImpact, launchRider } from './crash'
  import { BIKE_SPAWN, SPAWN_YAW, ground, levelBarriers, MEMORY, PLAYER_CLEARANCE, PLAYER_SPAWN } from './level'
  import { buildDowntown } from './downtown'
  import { terrainCollider } from './terrain'
  import type { GamePalette } from './game-palette'
  import { createMotorcycle, parkSpeed, stopMotorcycle, updateMotorcycle } from './motorcycle'

  let { active, collected, palette, onReady, onError, onNearMemory, onCollect, onBike, onNavigate }: {
    active: boolean
    collected: boolean
    palette: GamePalette
    onReady: () => void
    onError: () => void
    onNearMemory: (near: boolean) => void
    onCollect: () => void
    onNavigate: (x: number, z: number, bearing: number) => void
    onBike: (mounted: boolean, nearby: boolean, speed: number, drifting: boolean) => void
  } = $props()

  const eyeOffset = 0.8
  const frameStep = 1 / 60
  const moveSpeed = 4.5
  const tapePosition = new Vector3(...MEMORY.position)
  const direction = new Vector3()
  const cockpitOffset = new Vector3()
  const launchVelocity = new Vector3()
  let recovering = false
  const up = new Vector3(0, 1, 0)
  const keys = new Set<string>()
  const controls = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight'])
  let nearMemory = false
  const downtown = untrack(() => buildDowntown(palette))
  downtown.updateVisibility(PLAYER_SPAWN[0], PLAYER_SPAWN[2])
  onDestroy(downtown.dispose)

  const bike = new Vector3(...BIKE_SPAWN)
  // The authored wheelbase is 3 units and the rear tire extends 0.02 below the origin.
  const modelScale = 0.55
  const modelLift = 0.02 * modelScale
  const frontTireRadius = 0.58 * modelScale
  const rearTireRadius = 0.6 * modelScale
  const rearAxleHeight = frontTireRadius + modelLift
  const rearAxleZ = 1.5 * modelScale
  const motorcycleAsset = useLoader(GLTFLoader).load(motorcycleUrl)
  const frontWheel = $derived($motorcycleAsset?.scene.getObjectByName('Motorcycle_WheelFront'))
  const rearWheel = $derived($motorcycleAsset?.scene.getObjectByName('Motorcycle_WheelRear'))
  function parkedBikePose(heading: number) {
    const dx = Math.sin(heading) * rearAxleZ
    const dz = Math.cos(heading) * rearAxleZ
    const rear = downtown.pavementHeight(bike.x + dx, bike.z + dz, bike.y)
    const front = downtown.pavementHeight(bike.x - dx, bike.z - dz, bike.y)
    const angle = Math.atan2(front - rear - modelLift, rearAxleZ * 2)
    const height = rear + Math.sin(angle) * rearAxleZ - Math.cos(angle) * rearAxleHeight + rearTireRadius + 0.003
    return { height, angle }
  }

  const spawnPose = parkedBikePose(SPAWN_YAW)
  let parkedPose = spawnPose
  let wheelTravel = 0
  let bikePitch: Group | undefined = $state()
  let bikeModel: Group | undefined = $state()
  let riding = false
  const motorcycle = createMotorcycle(SPAWN_YAW)
  let lastMapX = Infinity
  let lastMapZ = Infinity
  let lastBearing = -1
  let lastBikeHud: { riding: boolean; nearby: boolean; speed: number; drifting: boolean } | undefined
  let yaw = SPAWN_YAW
  let pitch = 0
  let elapsed = 0
  let accumulator = 0
  let verticalSpeed = 0
  let camera: PerspectiveCamera | undefined = $state()
  let tape: Group | undefined = $state()
  const boundaryHandles = new Set<number>()
  let physics: { world: Rapier.World; player: Rapier.RigidBody; controller: Rapier.KinematicCharacterController; collider: Rapier.Collider } | undefined

  onMount(() => {
    let disposed = false
    void import('@dimforge/rapier3d-compat').then(async ({ default: Rapier }) => {
      await Promise.all([Rapier.init(), motorcycleAsset.promise])
      if (disposed) return
      const world = new Rapier.World({ x: 0, y: -9.81, z: 0 })
      world.timestep = frameStep
      const terrain = terrainCollider()
      world.createCollider(Rapier.ColliderDesc.heightfield(
        terrain.rows, terrain.columns, terrain.heights, terrain.scale, Rapier.HeightFieldFlags.FIX_INTERNAL_EDGES,
      ).setTranslation(terrain.center.x, terrain.center.y, terrain.center.z))
      for (const { position: [x, y, z], size: [width, height, depth] } of levelBarriers) {
        const surface = world.createCollider(
          Rapier.ColliderDesc.cuboid(width / 2, height / 2, depth / 2).setTranslation(x, y, z),
        )
        boundaryHandles.add(surface.handle)
      }
      for (const { vertices, indices } of downtown.collisions) {
        world.createCollider(Rapier.ColliderDesc.trimesh(vertices, indices, Rapier.TriMeshFlags.FIX_INTERNAL_EDGES))
      }
      const [x, y, z] = PLAYER_SPAWN
      const player = world.createRigidBody(Rapier.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z))
      const collider = world.createCollider(Rapier.ColliderDesc.capsule(0.48, 0.31), player)
      const controller = world.createCharacterController(0.02)
      controller.enableSnapToGround(0.4)
      controller.enableAutostep(0.26, 0.45, false)
      world.step()
      physics = { world, player, controller, collider }
      onReady()
    }).catch(() => {
      if (!disposed) onError()
    })
    return () => {
      disposed = true
      if (physics) {
        physics.world.removeCharacterController(physics.controller)
        physics.world.free()
        physics = undefined
      }
    }
  })

  $effect(() => {
    if (!active) {
      keys.clear()
      accumulator = 0
    }
  })

  function keyDown(event: KeyboardEvent) {
    if (!active) return
    if (controls.has(event.code)) {
      event.preventDefault()
      keys.add(event.code)
    }
    if (recovering) return
    if (event.code === 'KeyF' && !event.repeat && physics) {
      const position = physics.player.translation()
      if (riding && Math.abs(motorcycle.speed) < parkSpeed) {
        riding = false
        stopMotorcycle(motorcycle)
        parkedPose = parkedBikePose(motorcycle.yaw)
      } else if (!riding && Math.hypot(position.x - bike.x, position.z - bike.z) <= 5.5) {
        riding = true
        yaw = motorcycle.yaw
        pitch = 0
        verticalSpeed = 0
        physics.player.setTranslation({ x: bike.x, y: bike.y + PLAYER_CLEARANCE, z: bike.z }, true)
      }
    }
    if (event.code === 'KeyE' && !event.repeat && nearMemory && !collected) {
      onCollect()
    }
  }

  function look(event: MouseEvent) {
    if (!active) return
    yaw -= event.movementX * 0.002
    pitch = Math.max(-1.48, Math.min(1.48, pitch - event.movementY * 0.002))
  }

  useTask((delta) => {
    elapsed += delta
    if (tape) {
      tape.position.y = tapePosition.y + Math.sin(elapsed * 2.5) * 0.15
      tape.rotation.y = elapsed * 1.2
    }
    if (!active || !physics || !camera) return

    const { controller, player, collider, world } = physics
    const accelerate = keys.has('KeyW')
    const reverse = keys.has('KeyS')
    const forward = Number(accelerate) - Number(reverse)
    const boost = keys.has('ShiftLeft') || keys.has('ShiftRight')
    const rideInput = {
      throttle: reverse ? -1 : Number(accelerate || boost),
      steer: Number(keys.has('KeyD')) - Number(keys.has('KeyA')),
      braking: keys.has('Space'),
      boost,
    }
    accumulator += Math.min(delta, 0.1)
    while (accumulator >= frameStep) {
      if (riding) {
        yaw += updateMotorcycle(motorcycle, rideInput, frameStep)
        direction.set(0, 0, -motorcycle.speed * frameStep).applyAxisAngle(up, motorcycle.travelYaw)
      } else if (recovering) {
        direction.copy(launchVelocity).multiplyScalar(frameStep)
      } else {
        direction.set(rideInput.steer, 0, -forward).normalize().applyAxisAngle(up, yaw)
        direction.multiplyScalar(moveSpeed * frameStep)
      }
      verticalSpeed = Math.max(-30, verticalSpeed - 9.81 * frameStep)
      controller.computeColliderMovement(collider, { x: direction.x, y: verticalSpeed * frameStep, z: direction.z })
      const grounded = controller.computedGrounded()
      if (grounded) verticalSpeed = 0

      const movement = controller.computedMovement()
      const position = player.translation()
      if (riding) {
        wheelTravel -= Math.sign(motorcycle.speed) * Math.hypot(movement.x, movement.z)
        const impact = findWallImpact(controller, direction)
        const atBoundary = impact?.collider && boundaryHandles.has(impact.collider.handle)
        const wall = atBoundary ? undefined : findWallImpact(controller, direction, 10 * frameStep)
        if (wall) {
          verticalSpeed = launchRider(launchVelocity, direction, wall.normal1, frameStep)
          recovering = true
          riding = false
          bike.set(position.x + movement.x, position.y + movement.y - PLAYER_CLEARANCE, position.z + movement.z)
          stopMotorcycle(motorcycle)
          parkedPose = parkedBikePose(motorcycle.yaw)
        } else if (atBoundary || Math.hypot(movement.x, movement.z) < direction.length() * 0.55) {
          stopMotorcycle(motorcycle)
        }
      } else if (recovering) {
        const wall = findWallImpact(controller, direction)
        if (wall) {
          movement.x = wall.translationDeltaApplied.x
          movement.z = wall.translationDeltaApplied.z
          launchVelocity.set(0, 0, 0)
        } else {
          const speed = launchVelocity.length()
          const drag = grounded ? 23 : 7
          if (speed <= drag * frameStep) launchVelocity.set(0, 0, 0)
          else launchVelocity.multiplyScalar(1 - drag * frameStep / speed)
        }
        recovering = !grounded || launchVelocity.lengthSq() > 0
      }
      player.setNextKinematicTranslation({
        x: position.x + movement.x, y: position.y + movement.y, z: position.z + movement.z,
      })
      world.step()
      accumulator -= frameStep
    }

    const position = player.translation()
    camera.position.set(position.x, position.y + eyeOffset - (riding ? 0.10 : 0), position.z)
    if (riding) {
      cockpitOffset.set(-Math.sin(motorcycle.lean) * 0.26, motorcycle.wheelie * 0.35, 0.58).applyAxisAngle(up, motorcycle.yaw)
      camera.position.add(cockpitOffset)
    }
    camera.rotation.set(pitch + (riding ? motorcycle.wheelie * 0.22 : 0), yaw, riding ? motorcycle.lean * 0.34 : 0, 'YXZ')
    downtown.updateVisibility(position.x, position.z)
    const bearing = ((-yaw * 180 / Math.PI) % 360 + 360) % 360
    if (Math.abs(bearing - lastBearing) >= 0.5 || Math.hypot(position.x - lastMapX, position.z - lastMapZ) >= 0.35) {
      lastMapX = position.x
      lastMapZ = position.z
      lastBearing = bearing
      onNavigate(position.x, position.z, bearing)
    }
    if (riding) bike.set(position.x, position.y - PLAYER_CLEARANCE, position.z)
    if (bikeModel) {
      bikeModel.position.set(bike.x, riding ? bike.y : parkedPose.height, bike.z)
      bikeModel.rotation.set(riding ? 0 : parkedPose.angle, motorcycle.yaw, motorcycle.lean, 'YXZ')
    }
    if (bikePitch) bikePitch.rotation.x = motorcycle.wheelie
    if (frontWheel) frontWheel.rotation.x = wheelTravel / frontTireRadius
    if (rearWheel) rearWheel.rotation.x = wheelTravel / rearTireRadius
    const nearby = !recovering && Math.hypot(position.x - bike.x, position.z - bike.z) <= 5.5
    const { speed, drift } = motorcycle
    const drifting = drift > 0.2
    if (!lastBikeHud || lastBikeHud.riding !== riding || lastBikeHud.nearby !== nearby ||
      lastBikeHud.speed !== speed || lastBikeHud.drifting !== drifting) {
      lastBikeHud = { riding, nearby, speed, drifting }
      onBike(riding, nearby, speed, drifting)
    }

    const inRange = !recovering && !collected && camera.position.distanceToSquared(tapePosition) < 2.25 ** 2
    if (nearMemory !== inRange) {
      nearMemory = inRange
      onNearMemory(inRange)
    }
  }, { autoInvalidate: false })
</script>

<svelte:document onkeydown={keyDown} onkeyup={(event) => keys.delete(event.code)} onmousemove={look} />
<svelte:window onblur={() => keys.clear()} />

<T.PerspectiveCamera makeDefault bind:ref={camera} fov={68} near={0.06} far={2850} rotation={[0, SPAWN_YAW, 0]} position={[PLAYER_SPAWN[0], PLAYER_SPAWN[1] + eyeOffset, PLAYER_SPAWN[2]]} />
<T.Color attach="background" args={[palette.sky]} />
<T.Fog attach="fog" args={[palette.sky, 520, 2650]} />
<T.HemisphereLight args={[palette.glow, palette.ground, 2.1]} />
<T.DirectionalLight color={palette.glow} position={[-10, 18, 7]} intensity={1.65} />

<Block {...ground} color={palette.ground} />
<T is={downtown.root} dispose={false} />

<T.Group bind:ref={bikeModel} position={[BIKE_SPAWN[0], spawnPose.height, BIKE_SPAWN[2]]} rotation={[spawnPose.angle, SPAWN_YAW, 0, 'YXZ']}>
  <T.Group bind:ref={bikePitch} position={[0, rearAxleHeight, rearAxleZ]}>
    <T.Group position={[0, -rearAxleHeight, -rearAxleZ]}>
      {#if $motorcycleAsset}
        <T.Group scale={modelScale} position={[0, modelLift, 0]}>
          <T is={$motorcycleAsset.scene} dispose={false} />
        </T.Group>
      {/if}
    </T.Group>
  </T.Group>
</T.Group>

{#if !collected}
  <T.Group bind:ref={tape} position={MEMORY.position}>
    <Block position={[0, 0, 0]} size={[0.64, 0.4, 0.15]} color={palette.cassette} glow />
    <Block position={[0, 0.05, 0.08]} size={[0.49, 0.1, 0.025]} color={palette.rubber} />
    {#each [-0.15, 0.15] as x (x)}
      <Block position={[x, 0.05, 0.101]} size={[0.075, 0.075, 0.02]} color={palette.glow} />
    {/each}
    <T.PointLight color={palette.cassette} intensity={2.5} distance={4} />
  </T.Group>
{/if}
