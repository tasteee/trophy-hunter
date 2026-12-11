<script lang="ts">
  import { Canvas } from '@threlte/core'
  import { ACESFilmicToneMapping, PCFShadowMap } from 'three'
  import { onMount, tick } from 'svelte'
  import { devicePixelRatio } from 'svelte/reactivity/window'
  import type { ZButtonElement } from '@tasteee/zest/z-button'
  import GameScene from './GameScene.svelte'
  import NavigationHud from './NavigationHud.svelte'
  import PauseMap from './PauseMap.svelte'
  import WeaponHud from './WeaponHud.svelte'
  import CombatHud from './CombatHud.svelte'
  import { MEMORIES, PLAYER_SPAWN, SPAWN_YAW } from './level'
  import type { Memory, TravelStop } from './level'
  import { loadSave, writeSave, type MapMarker } from './save'
  import { readGamePalette } from './game-palette'
  import { findRoadRoute, type Waypoint } from './waypoint-route'
  import type { WeaponHudSnapshot } from './weapons'
  import type { CombatHudSnapshot, EnemyMapMarker } from './enemy-system'
  import type { PlayerStance } from './player-audio'
  import type { PickupManifest } from './pickup-distribution'

  const performanceKey = 'reindeer-trophy-hunter:low-performance'
  const renderResolutionKey = 'reindeer-trophy-hunter:render-resolution'
  type RenderResolution = 'auto' | 'native' | '720' | '480'

  let lowPerformance = $state(loadPerformancePreference())
  let renderResolution = $state(loadRenderResolution())
  let viewport: HTMLDivElement | undefined = $state()
  let viewportHeight = $state(0)
  const renderDpr = $derived.by((): number | [number, number] | undefined => {
    if (renderResolution === 'auto') return lowPerformance ? 0.65 : [0, 1.5]
    if (renderResolution === 'native' || viewportHeight === 0) return undefined
    return Math.min(devicePixelRatio.current ?? 1, Number(renderResolution) / viewportHeight)
  })
  let scene: ReturnType<typeof GameScene> | undefined = $state()
  let resumeButton: ZButtonElement | undefined = $state()
  const palette = readGamePalette()
  let save = $state(loadSave())
  const collectedMemories = $derived(MEMORIES.filter(({ id }) => save.memoryIds.includes(id)))
  let ready = $state(false)
  let locked = $state(false)
  let started = $state(false)
  let nearMemory = $state.raw<Memory | undefined>()
  let riding = $state(false)
  let flying = $state(false)
  let stance = $state<PlayerStance>('stand')
  let bikeNearby = $state(false)
  let nearDoor = $state<string | undefined>()
  let bikeCallMessage = $state('')
  let boundaryNotice = $state(false)
  let canPark = $state(false)
  let mapPosition = $state({ x: PLAYER_SPAWN[0], z: PLAYER_SPAWN[2], bearing: -SPAWN_YAW * 180 / Math.PI })
  let routeOrigin = $state.raw({ x: PLAYER_SPAWN[0], z: PLAYER_SPAWN[2] })
  let waypoint = $state.raw<Waypoint | undefined>(undefined)
  let waypointArmedForArrival = false
  const waypointRoute = $derived(waypoint ? findRoadRoute(routeOrigin, waypoint) : undefined)
  let openMemory = $state.raw<Memory | undefined>()
  const cutscene = $derived(openMemory?.shots)
  let memoryLogOpen = $state(false)
  let shotIndex = $state(0)
  let reducedMotion = $state(false)
  let skipButton: HTMLButtonElement | undefined = $state()
  let weaponHud = $state.raw<WeaponHudSnapshot | undefined>(undefined)
  let combatHud = $state.raw<CombatHudSnapshot | undefined>(undefined)
  let enemyMarkers = $state.raw<EnemyMapMarker[]>([])
  const showPickupDebug = import.meta.env.DEV && new URLSearchParams(window.location.search).has('pickupDebug')
  let pickupManifest = $state.raw<PickupManifest>()
  function showPickupManifest(manifest: PickupManifest) {
    pickupManifest = manifest
    console.info('Pickup layout report', manifest)
  }
  let error = $state('')
  let saveError = $state(false)
  let markerSaveError = $state(false)
  let confirmResetOpen = $state(false)

  function setWaypoint(next: Waypoint | undefined) {
    waypoint = next
    routeOrigin = { x: mapPosition.x, z: mapPosition.z }
    waypointArmedForArrival = next ? Math.hypot(next.x - mapPosition.x, next.z - mapPosition.z) > 12 : false
  }

  function updateMarkers(mapMarkers: MapMarker[]) {
    save = { ...save, mapMarkers }
    markerSaveError = !writeSave(save)
  }

  function handleNavigate(x: number, z: number, bearing: number) {
    mapPosition = { x, z, bearing }
    if (!waypoint) return
    const distance = Math.hypot(waypoint.x - x, waypoint.z - z)
    if (!waypointArmedForArrival && distance > 12) {
      waypointArmedForArrival = true
    } else if (waypointArmedForArrival && locked && distance <= 6) {
      waypoint = undefined
      waypointArmedForArrival = false
      return
    }
    if (Math.hypot(x - routeOrigin.x, z - routeOrigin.z) >= 3.5) {
      routeOrigin = { x, z }
    }
  }

  function loadPerformancePreference() {
    try {
      return localStorage.getItem(performanceKey) !== 'off'
    } catch {
      return true
    }
  }

  function changePerformanceMode(event: Event & { currentTarget: HTMLInputElement }) {
    lowPerformance = event.currentTarget.checked
    try {
      localStorage.setItem(performanceKey, lowPerformance ? 'on' : 'off')
    } catch {
      // The setting still applies for this session when storage is unavailable.
    }
  }

  function readRenderResolution(value: string | null): RenderResolution {
    if (value === 'native' || value === '720' || value === '480') return value
    return 'auto'
  }

  function loadRenderResolution(): RenderResolution {
    try {
      return readRenderResolution(localStorage.getItem(renderResolutionKey))
    } catch {
      return 'auto'
    }
  }

  function changeRenderResolution(event: Event & { currentTarget: HTMLSelectElement }) {
    renderResolution = readRenderResolution(event.currentTarget.value)
    try {
      localStorage.setItem(renderResolutionKey, renderResolution)
    } catch {
      // The setting still applies for this session when storage is unavailable.
    }
  }

  function resetSavedData() {
    confirmResetOpen = false
    scene?.prepareForReset()
    try {
      localStorage.clear()
    } catch {
      // Reload anyway if browser storage is unavailable.
    }
    window.location.reload()
  }

  onMount(() => {
    document.addEventListener('pointerlockchange', pointerLockChanged)
    document.addEventListener('pointerlockerror', pointerLockError)
    return () => {
      document.removeEventListener('pointerlockchange', pointerLockChanged)
      document.removeEventListener('pointerlockerror', pointerLockError)
    }
  })

  async function enterGame(stop?: TravelStop) {
    if (!ready || !viewport) return
    if (stop) scene?.travelTo(stop)
    error = ''
    if (!viewport.requestPointerLock) {
      error = 'Mouse look requires a browser with pointer lock.'
      return
    }
    try {
      await viewport.requestPointerLock()
    } catch {
      pointerLockError()
    }
  }

  function pointerLockChanged() {
    locked = document.pointerLockElement === viewport
    if (locked) started = true
  }

  function pointerLockError() {
    error = 'Mouse look could not start. Select the play button to try again.'
  }

  async function showMemory(memory: Memory) {
    shotIndex = 0
    reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    openMemory = memory
    if (locked) document.exitPointerLock()
    if (memory.shots) {
      await tick()
      skipButton?.focus()
    }
  }

  async function closeMemory() {
    openMemory = undefined
    await tick()
    resumeButton?.focus()
  }

  function collect(memory: Memory) {
    if (save.memoryIds.includes(memory.id)) return
    save = { ...save, memoryIds: [...save.memoryIds, memory.id] }
    saveError = !writeSave(save)
    nearMemory = undefined
    showMemory(memory)
  }

  function skipCutscene(event: KeyboardEvent) {
    if (!cutscene || event.code !== 'Escape' || event.repeat) return
    event.preventDefault()
    void closeMemory()
  }
</script>

<svelte:window onkeydown={skipCutscene} />

<main class="game">
  <div class="viewport" bind:this={viewport} bind:clientHeight={viewportHeight}>
    <svelte:boundary>
      <Canvas renderMode={lowPerformance ? 'on-demand' : 'always'} dpr={renderDpr} shadows={PCFShadowMap} toneMapping={ACESFilmicToneMapping}>
        <GameScene bind:this={scene} active={locked && !openMemory && !confirmResetOpen} collectedMemoryIds={save.memoryIds} {palette} {lowPerformance}
          {waypoint} {waypointRoute}
          {cutscene} {reducedMotion}
          onCutsceneShot={(index) => shotIndex = index}
          onCutsceneEnd={closeMemory}
          onReady={() => ready = true}
          onError={() => error = 'The game could not start. Reload to try again.'}
          onNearMemory={(near) => nearMemory = near}
          onNearDoor={(label) => nearDoor = label}
          onCollect={collect}
          onFly={(enabled) => flying = enabled}
          onStance={(next) => stance = next}
          onBikeCall={(message) => bikeCallMessage = message}
          onBoundary={(visible) => boundaryNotice = visible}
          onNavigate={handleNavigate}
          onWeaponHud={(hud) => weaponHud = hud}
          onCombatHud={(hud) => combatHud = hud}
          onEnemyMarkers={(markers) => enemyMarkers = markers}
          onPickupManifest={showPickupDebug ? showPickupManifest : undefined}
          onBike={(mounted, nearby, canDismount) => {
            riding = mounted
            bikeNearby = nearby
            canPark = canDismount
          }}
        />
      </Canvas>
      {#snippet failed()}
        <z-card class="render-error hud-card" kind="filled">
          <z-text size="sm" role="alert">The 3D scene could not start. Try a browser with WebGL 2 and hardware acceleration.</z-text>
        </z-card>
      {/snippet}
    </svelte:boundary>
  </div>

  <z-dialog isOpen={!!openMemory && !cutscene} heading={openMemory?.title ?? ''} description={openMemory?.text ?? ''} onclose={closeMemory}>
    {#if openMemory && !cutscene}
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (Zest renders a native button in its shadow root.) -->
      <z-button slot="footer" tone="primary" onclick={closeMemory}>Close memory</z-button>
      {#if saveError}<z-text size="sm" role="status">Browser storage is unavailable. This memory will last until you reload.</z-text>{/if}
    {/if}
  </z-dialog>
  <z-alert-dialog
    isOpen={confirmResetOpen}
    tone="danger"
    heading="Reset all saved data?"
    description="This clears local storage—including memories, map markers, weapons, hunt progress, and settings—and reloads the game."
    confirmLabel="Reset & reload"
    cancelLabel="Cancel"
    onconfirm={resetSavedData}
    oncancel={() => confirmResetOpen = false}
  ></z-alert-dialog>
  {#if openMemory && cutscene}
    <section class="memory-cutscene" aria-label={openMemory.title}>
      <header class="memory-cutscene-header">
        <h1>{openMemory.title}</h1>
        <button type="button" bind:this={skipButton} onclick={closeMemory}>Skip cutscene</button>
      </header>
      <div class="memory-subtitles" aria-live="polite" aria-atomic="true">
        <p>{cutscene[shotIndex]?.subtitle}</p>
        {#if saveError}<small>Browser storage is unavailable. This memory will last until you reload.</small>{/if}
      </div>
    </section>
  {:else if !locked}
    <section class="pause-menu" aria-label={started ? 'Pause menu' : 'Main menu'}>
      <header class="pause-header">
        <div class="pause-title">
          <z-eyebrow>Reindeer Trophy Hunter</z-eyebrow>
          <h1>Comanche, Texas</h1>
        </div>
        <div class="actions">
          <details class="pause-settings">
            <summary>Settings</summary>
            <div class="settings-content">
              <label class="performance-setting">
                <input type="checkbox" checked={lowPerformance} onchange={changePerformanceMode} />
                Low performance mode
              </label>
              <label class="resolution-setting">
                Render resolution
                <select value={renderResolution} onchange={changeRenderResolution}>
                  <option value="auto">Automatic</option>
                  <option value="native">Native</option>
                  <option value="720">720p</option>
                  <option value="480">480p</option>
                </select>
              </label>
              <div class="settings-reset">
                <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (Zest renders a native button in its shadow root.) -->
                <z-button kind="outline" tone="danger" size="sm" isFullWidth onclick={() => confirmResetOpen = true}>
                  Reset save &amp; reload
                </z-button>
              </div>
              <h2>Controls</h2>
              <div class="controls">
                <span><z-kbd size="xs">W A S D</z-kbd> Move</span>
                <span><z-kbd size="xs">Mouse</z-kbd> Look</span>
                <span><z-kbd size="xs">Shift</z-kbd> Sprint on foot</span>
                <span><z-kbd size="xs">C</z-kbd> Squat · Hold <z-kbd size="xs">C</z-kbd> Prone</span>
                <span><z-kbd size="xs">Space</z-kbd> Jump or double-jump</span>
                <span><z-kbd size="xs">Space</z-kbd> Hold 1 second to fly</span>
                <span><z-kbd size="xs">W S</z-kbd> Fly along your view</span>
                <span><z-kbd size="xs">Space</z-kbd> Double-tap to land</span>
                <span><z-kbd size="xs">E</z-kbd> Interact: doors, motorcycle (mount or park), cassettes, weapons. Ammo &amp; potions are picked up on touch</span>
                <span><z-kbd size="xs">H</z-kbd> Use Health Potion</span>
                <span><z-kbd size="xs">LMB</z-kbd> Attack / Fire / Hold to charge punch</span>
                <span><z-kbd size="xs">RMB</z-kbd> Aim / Scope / Arc (or Bike Horn)</span>
                <span><z-kbd size="xs">R</z-kbd> Reload</span>
                <span><z-kbd size="xs">0</z-kbd> Fists · <z-kbd size="xs">1–7</z-kbd> / <z-kbd size="xs">Scroll</z-kbd> Switch weapon</span>
                <span><z-kbd size="xs">M</z-kbd> Call motorcycle</span>
                <span><z-kbd size="xs">L</z-kbd> Toggle headlight</span>
                <span><z-kbd size="xs">Esc</z-kbd> Open map</span>
              </div>
            </div>
          </details>
          {#if collectedMemories.length}
            <details class="pause-settings" bind:open={memoryLogOpen}>
              <summary>Memories</summary>
              <div class="settings-content">
                {#each collectedMemories as memory (memory.id)}
                  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (Zest renders a native button in its shadow root.) -->
                  <z-button kind="outline" onclick={() => showMemory(memory)}>Replay {memory.title}</z-button>
                {/each}
              </div>
            </details>
          {/if}
          {#if started && !riding && !flying}
            <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (Zest renders a native button in its shadow root.) -->
            <z-button kind="outline" onclick={() => {
              scene?.callMotorcycle()
              void enterGame()
            }}>Call motorcycle</z-button>
          {/if}
          <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (Zest renders a native button in its shadow root.) -->
          <z-button tone="primary" bind:this={resumeButton} isDisabled={!ready} onclick={() => enterGame()}>
            {ready ? (started ? 'Resume' : 'Explore Comanche') : 'Loading scene…'}
          </z-button>
        </div>
      </header>
      {#if error}<z-text class="pause-error" size="sm" role="alert">{error}</z-text>{/if}
      <PauseMap position={mapPosition} {palette} {ready} {waypoint} {waypointRoute} enemies={enemyMarkers} {pickupManifest}
        markers={save.mapMarkers} {markerSaveError} onTravel={enterGame} onWaypoint={setWaypoint} onMarkers={updateMarkers} />
    </section>
  {:else if !openMemory}
    <z-card class="status hud-card" kind="filled" gap="1">
      <z-eyebrow>Memories</z-eyebrow>
      <strong>{String(collectedMemories.length).padStart(2, '0')} / {String(MEMORIES.length).padStart(2, '0')}</strong>
      {#if combatHud && combatHud.kills > 0}
        <z-eyebrow>Racists KO</z-eyebrow>
        <strong>{String(combatHud.kills).padStart(2, '0')}</strong>
      {/if}
    </z-card>
    <NavigationHud position={mapPosition} {palette} {lowPerformance} {waypoint} {waypointRoute} enemies={enemyMarkers} />
    {#if weaponHud}
      <WeaponHud hud={weaponHud} {riding} {flying} />
    {:else}
      <div class="crosshair" aria-hidden="true"></div>
    {/if}
    {#if combatHud}
      <CombatHud hud={combatHud} healthPotions={weaponHud?.healthPotions ?? 0} {stance} />
    {/if}
    {#if boundaryNotice}
      <z-card class="prompt hud-card" kind="filled"><span role="status">Can’t leave yet. Gotta kill that rat bastard.</span></z-card>
    {:else if nearMemory}
      <z-card class="prompt hud-card" kind="filled"><span><z-kbd size="xs">E</z-kbd> Collect cassette</span></z-card>
    {:else if flying}
      <z-card class="flight-hud hud-card" kind="filled"><span>Flying · Double-tap <z-kbd size="xs">Space</z-kbd> to land</span></z-card>
    {:else if !riding && weaponHud?.nearPickupPrompt}
      <z-card class="prompt hud-card" kind="filled"><span><z-kbd size="xs">E</z-kbd> {weaponHud.nearPickupPrompt}</span></z-card>
    {:else if !riding && nearDoor}
      <z-card class="prompt hud-card" kind="filled"><span><z-kbd size="xs">E</z-kbd> {nearDoor}</span></z-card>
    {:else if !riding && bikeNearby}
      <z-card class="prompt hud-card" kind="filled"><span><z-kbd size="xs">E</z-kbd> Ride motorcycle</span></z-card>
    {/if}
    {#if !riding && !flying}
      <z-card class="motorcycle-call hud-card" kind="filled">
        <span role="status">
          {#if bikeCallMessage}
            {bikeCallMessage}
          {:else}
            <z-kbd size="xs">M</z-kbd> Call motorcycle
          {/if}
        </span>
      </z-card>
    {/if}
    {#if riding}
      <z-card class="ride-hud hud-card" kind="filled" gap="2">
        <div class="controls">
          <span><z-kbd size="xs">W</z-kbd> Accelerate</span>
          <span><z-kbd size="xs">S</z-kbd> Brake / Reverse</span>
          <span><z-kbd size="xs">A D</z-kbd> Steer</span>
          <span><z-kbd size="xs">Space</z-kbd> Brake</span>
          <span><z-kbd size="xs">Shift</z-kbd> Boost</span>
          <span><z-kbd size="xs">L</z-kbd> Headlight</span>
          {#if weaponHud?.canHonkOnBike}
            <span><z-kbd size="xs">RMB</z-kbd> Horn</span>
          {:else}
            <span><z-kbd size="xs">LMB</z-kbd> Shoot</span>
            <span><z-kbd size="xs">RMB</z-kbd> Aim</span>
          {/if}
          {#if canPark}<span><z-kbd size="xs">E</z-kbd> Park</span>{/if}
        </div>
      </z-card>
    {/if}
  {/if}
</main>
