<script lang="ts">
  import { Canvas } from '@threlte/core'
  import { onMount, tick } from 'svelte'
  import type { ZButtonElement } from '@tasteee/zest/z-button'
  import GameScene from './GameScene.svelte'
  import NavigationHud from './NavigationHud.svelte'
  import { MEMORY, PLAYER_SPAWN, SPAWN_YAW } from './level'
  import { loadSave, writeSave } from './save'
  import { readGamePalette } from './game-palette'
  import { metersPerSecondToMph, parkSpeed } from './motorcycle'

  let viewport: HTMLDivElement | undefined = $state()
  let resumeButton: ZButtonElement | undefined = $state()
  const palette = readGamePalette()
  let save = $state(loadSave())
  let collected = $derived(save.memoryIds.includes(MEMORY.id))
  let ready = $state(false)
  let locked = $state(false)
  let started = $state(false)
  let nearMemory = $state(false)
  let riding = $state(false)
  let bikeNearby = $state(false)
  let milesPerHour = $state(0)
  let reversing = $state(false)
  let drifting = $state(false)
  let canPark = $state(false)
  let mapPosition = $state({ x: PLAYER_SPAWN[0], z: PLAYER_SPAWN[2], bearing: -SPAWN_YAW * 180 / Math.PI })
  let memoryOpen = $state(false)
  let error = $state('')
  let saveError = $state(false)

  onMount(() => {
    document.addEventListener('pointerlockchange', pointerLockChanged)
    document.addEventListener('pointerlockerror', pointerLockError)
    return () => {
      document.removeEventListener('pointerlockchange', pointerLockChanged)
      document.removeEventListener('pointerlockerror', pointerLockError)
    }
  })

  async function enterGame() {
    if (!ready || !viewport) return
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

  function showMemory() {
    memoryOpen = true
    if (locked) document.exitPointerLock()
  }

  async function closeMemory() {
    memoryOpen = false
    await tick()
    resumeButton?.focus()
  }

  function collect() {
    save = { ...save, memoryIds: [...save.memoryIds, MEMORY.id] }
    saveError = !writeSave(save)
    nearMemory = false
    showMemory()
  }
</script>

<main class="game">
  <div class="viewport" bind:this={viewport}>
    <svelte:boundary>
      <Canvas renderMode="always" dpr={Math.min(window.devicePixelRatio || 1, 1.5)}>
        <GameScene active={locked && !memoryOpen} {collected} {palette}
          onReady={() => ready = true}
          onError={() => error = 'The game could not start. Reload to try again.'}
          onNearMemory={(near) => nearMemory = near}
          onCollect={collect}
          onNavigate={(x, z, bearing) => mapPosition = { x, z, bearing }}
          onBike={(mounted, nearby, speed, sliding) => {
            riding = mounted
            bikeNearby = nearby
            milesPerHour = Math.round(Math.abs(speed) * metersPerSecondToMph)
            reversing = speed < 0
            drifting = sliding
            canPark = Math.abs(speed) < parkSpeed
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

  <z-card class="status hud-card" kind="filled" gap="1">
    <z-eyebrow>Memories</z-eyebrow>
    <strong>{collected ? '01' : '00'} / 01</strong>
  </z-card>

  <z-dialog isOpen={memoryOpen} heading={MEMORY.title} description={MEMORY.text} onclose={closeMemory}>
    {#if memoryOpen}
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (Zest renders a native button in its shadow root.) -->
      <z-button slot="footer" tone="primary" onclick={() => memoryOpen = false}>Close memory</z-button>
      {#if saveError}<z-text size="sm" role="status">Browser storage is unavailable. This memory will last until you reload.</z-text>{/if}
    {/if}
  </z-dialog>
  {#if !locked}
    <div class="overlay">
      <z-card class="panel" kind="elevated" gap="4">
        <z-eyebrow>Downtown Comanche, Texas</z-eyebrow>
        <z-display size="md">Reindeer<br />Trophy Hunter</z-display>
        <z-text>You start at Courthouse Square, just north of Central Avenue (US 377).</z-text>
        <div class="actions">
          <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (Zest renders a native button in its shadow root.) -->
          <z-button tone="primary" bind:this={resumeButton} isDisabled={!ready} onclick={enterGame}>
            {ready ? (started ? 'Resume' : 'Explore downtown') : 'Loading scene…'}
          </z-button>
          {#if collected}
            <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (Zest renders a native button in its shadow root.) -->
            <z-button kind="outline" onclick={showMemory}>Replay memory</z-button>
          {/if}
        </div>
        <div class="controls">
          <span><z-kbd size="xs">W A S D</z-kbd> Move</span>
          <span><z-kbd size="xs">Mouse</z-kbd> Look</span>
          <span><z-kbd size="xs">E</z-kbd> Collect</span>
          <span><z-kbd size="xs">F</z-kbd> Mount or park</span>
          <span><z-kbd size="xs">Esc</z-kbd> Pause</span>
        </div>
        {#if error}<z-text size="sm" role="alert">{error}</z-text>{/if}
        <z-text size="xs" color="muted">Map data © <z-link size="sm" href="https://www.openstreetmap.org/copyright" isExternal>OpenStreetMap contributors</z-link></z-text>
      </z-card>
    </div>
  {:else if !memoryOpen}
    <NavigationHud position={mapPosition} {palette} />
    <div class="crosshair" aria-hidden="true"></div>
    {#if nearMemory}
      <z-card class="prompt hud-card" kind="filled"><span><z-kbd size="xs">E</z-kbd> Collect cassette</span></z-card>
    {:else if !riding && bikeNearby}
      <z-card class="prompt hud-card" kind="filled"><span><z-kbd size="xs">F</z-kbd> Ride motorcycle</span></z-card>
    {/if}
    {#if riding}
      <z-card class="ride-hud hud-card" kind="filled" gap="2">
        <div class="speed"><strong>{milesPerHour}</strong> mph {#if reversing}<span>Reverse</span>{:else if drifting}<span>Drifting</span>{/if}</div>
        <div class="controls">
          <span><z-kbd size="xs">W</z-kbd> Accelerate</span>
          <span><z-kbd size="xs">S</z-kbd> Brake / Reverse</span>
          <span><z-kbd size="xs">A D</z-kbd> Steer</span>
          <span><z-kbd size="xs">Space</z-kbd> Brake</span>
          <span><z-kbd size="xs">Shift</z-kbd> Boost</span>
          {#if canPark}<span><z-kbd size="xs">F</z-kbd> Park</span>{/if}
        </div>
      </z-card>
    {/if}
  {/if}
</main>
