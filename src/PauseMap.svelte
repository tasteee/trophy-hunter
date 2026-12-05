<script lang="ts">
  import { tick } from 'svelte'
  import map from './downtown.json'
  import type { GamePalette } from './game-palette'
  import type { EnemyMapMarker } from './enemy-system'
  import type { PickupManifest } from './pickup-distribution'
  import { travelStops, type TravelStop } from './level'
  import { drawStreetMap, formatDistance, streetLabel, type ViewPosition } from './navigation'
  import { markerNameLimit, type MapMarker } from './save'
  import type { Waypoint, WaypointRoute } from './waypoint-route'

  let { position, palette, ready, waypoint, waypointRoute, enemies, pickupManifest, markers, markerSaveError,
    onTravel, onWaypoint, onMarkers }: {
    position: ViewPosition
    palette: GamePalette
    ready: boolean
    waypoint?: Waypoint
    waypointRoute?: WaypointRoute
    enemies?: readonly EnemyMapMarker[]
    pickupManifest?: PickupManifest
    markers: readonly MapMarker[]
    markerSaveError: boolean
    onTravel: (stop: TravelStop) => void
    onWaypoint: (waypoint: Waypoint | undefined) => void
    onMarkers: (markers: MapMarker[]) => void
  } = $props()

  const [[west, east], [north, south]] = map.bounds
  const overviewX = (west + east) / 2
  const overviewZ = (north + south) / 2
  const overviewWidth = east - west
  const overviewHeight = south - north

  let surface: HTMLDivElement | undefined = $state()
  let canvas: HTMLCanvasElement | undefined = $state()
  let width = $state(0)
  let height = $state(0)
  let centerX = $state(overviewX)
  let centerZ = $state(overviewZ)
  let zoom = $state(1)
  let selected = $state.raw<TravelStop>()
  let drag = $state<{ pointer: number; startX: number; startY: number; x: number; y: number; moved: boolean }>()
  let actions = $state.raw<{ left: number; top: number; location: Waypoint; marker?: MapMarker }>()
  let actionPanel: HTMLElement | undefined = $state()
  let panelWidth = $state(0)
  let panelHeight = $state(0)
  let editingMarker = $state(false)
  let markerName = $state('')
  let nameInput: HTMLInputElement | undefined = $state()
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const fitScale = $derived(Math.max(0.01, Math.min(width / overviewWidth, height / overviewHeight)))
  const mapScale = $derived(fitScale * zoom)
  const maxZoom = $derived(2.5 / fitScale)
  const scaleDistance = $derived([25, 50, 100, 250, 500, 1000].find((distance) => distance * mapScale >= 54) ?? 1000)
  const waypointLabel = $derived(waypoint ? streetLabel(waypoint.x, waypoint.z) : '')
  const waypointDistance = $derived(waypoint ? Math.hypot(waypoint.x - position.x, waypoint.z - position.z) : 0)
  const pickupColors = { weapon: '#a8d3ff', ammo: '#ffcc71', health: '#ff749c' }

  $effect(() => {
    if (!canvas || !width || !height) return
    const pixelWidth = Math.round(width * dpr)
    const pixelHeight = Math.round(height * dpr)
    // Resizing clears the canvas, so set its dimensions before painting.
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight
    const context = canvas.getContext('2d')
    if (!context) return
    context.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0)
    drawStreetMap(context, { x: centerX, z: centerZ, width, height, mapScale }, position, palette, true, waypoint, waypointRoute, enemies)
    for (const pickup of pickupManifest?.placements ?? []) {
      const x = (pickup.x - centerX) * mapScale + width / 2
      const y = (pickup.z - centerZ) * mapScale + height / 2
      if (x < 0 || x > width || y < 0 || y > height) continue
      context.beginPath()
      context.arc(x, y, pickup.placement === 'fixed' ? 5 : 3, 0, Math.PI * 2)
      context.fillStyle = pickupColors[pickup.kind]
      context.fill()
      context.strokeStyle = '#1c201f'
      context.lineWidth = 1
      context.stroke()
    }
  })

  $effect(() => {
    if (!surface) return
    const map = surface
    map.addEventListener('wheel', wheel, { passive: false })
    return () => map.removeEventListener('wheel', wheel)
  })

  function center(x: number, z: number) {
    centerX = Math.max(west, Math.min(east, x))
    centerZ = Math.max(north, Math.min(south, z))
  }

  function overview() {
    center(overviewX, overviewZ)
    zoom = 1
  }

  function changeZoom(factor: number, offsetX = 0, offsetY = 0) {
    const next = Math.max(0.65, Math.min(maxZoom, zoom * factor))
    const shift = (1 - zoom / next) / mapScale
    center(centerX + offsetX * shift, centerZ + offsetY * shift)
    zoom = next
  }

  function wheel(event: WheelEvent) {
    if (event.target instanceof Node && actionPanel?.contains(event.target)) return
    event.preventDefault()
    const bounds = surface?.getBoundingClientRect()
    if (!bounds) return
    closeActions()
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1)
    const factor = Math.exp(Math.max(-1, Math.min(1, -delta * 0.002)))
    changeZoom(factor, event.clientX - bounds.left - width / 2, event.clientY - bounds.top - height / 2)
  }

  function startPan(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0 ||
      (event.target instanceof Element && event.target.closest('button, a, .map-actions'))) return
    surface?.setPointerCapture(event.pointerId)
    drag = {
      pointer: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      moved: false,
    }
  }

  function pan(event: PointerEvent) {
    if (drag?.pointer !== event.pointerId) return
    const moved = drag.moved || Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) >= 6
    if (moved) {
      center(centerX - (event.clientX - drag.x) / mapScale, centerZ - (event.clientY - drag.y) / mapScale)
    }
    drag = { ...drag, x: event.clientX, y: event.clientY, moved }
  }

  function cancelPan(event: PointerEvent) {
    if (drag?.pointer === event.pointerId) drag = undefined
  }

  async function openActions(left: number, top: number, marker?: MapMarker) {
    const location = marker ? { x: marker.x, z: marker.z } : {
      x: Math.max(west, Math.min(east, centerX + (left - width / 2) / mapScale)),
      z: Math.max(north, Math.min(south, centerZ + (top - height / 2) / mapScale)),
    }
    actions = { left, top, location, marker }
    editingMarker = false
    await tick()
    actionPanel?.querySelector('button')?.focus({ preventScroll: true })
  }

  function mapContextMenu(event: MouseEvent) {
    if (!surface || !(event.target instanceof Element) || event.target.closest('.map-tools, a, input')) return
    event.preventDefault()
    if (actionPanel?.contains(event.target)) return
    const markerId = Number(event.target.closest<HTMLElement>('[data-marker-id]')?.dataset.markerId)
    const bounds = surface.getBoundingClientRect()
    void openActions(event.clientX - bounds.left, event.clientY - bounds.top, markers.find(({ id }) => id === markerId))
  }

  function mapKeyDown(event: KeyboardEvent) {
    if (event.target !== surface || (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10'))) return
    event.preventDefault()
    void openActions(width / 2, height / 2)
  }

  function closeActions(restoreFocus = false) {
    if (!actions) return
    actions = undefined
    if (restoreFocus) surface?.focus({ preventScroll: true })
  }

  function dismissOnPointer(event: PointerEvent) {
    if (event.button === 0 && event.target instanceof Node && !actionPanel?.contains(event.target)) closeActions()
  }

  function dismissOnEscape(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !actions) return
    event.preventDefault()
    closeActions(true)
  }

  function setWaypointFromMenu() {
    if (!actions) return
    onWaypoint(actions.location)
    closeActions(true)
  }

  async function editMarker() {
    markerName = actions?.marker?.name ?? ''
    editingMarker = true
    await tick()
    nameInput?.focus({ preventScroll: true })
    nameInput?.select()
  }

  function saveMarker(event: SubmitEvent) {
    event.preventDefault()
    const name = markerName.trim()
    if (!actions || !name) return
    const { location, marker } = actions
    const id = marker?.id ?? markers.reduce((largest, item) => Math.max(largest, item.id), 0) + 1
    const saved = { ...location, id, name }
    onMarkers(marker ? markers.map((item) => item.id === id ? saved : item) : [...markers, saved])
    closeActions(true)
  }

  function removeMarker() {
    const marker = actions?.marker
    if (!marker) return
    onMarkers(markers.filter(({ id }) => id !== marker.id))
    closeActions(true)
  }

  function selectStop(stop: TravelStop, recenter = false) {
    selected = stop
    if (recenter) center(stop.x, stop.z)
  }
</script>

<svelte:window onpointerdown={dismissOnPointer} onkeydown={dismissOnEscape} />

<div class="map-layout">
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (The map is a focusable spatial control with keyboard access to its context menu.) -->
  <div class={['map-surface', { dragging: drag?.moved }]} bind:this={surface} bind:clientWidth={width} bind:clientHeight={height}
    role="application" aria-label="Pause map" tabindex="0"
    onpointerdown={startPan} onpointermove={pan} onpointerup={cancelPan}
    onpointercancel={cancelPan} onlostpointercapture={cancelPan} oncontextmenu={mapContextMenu} onkeydown={mapKeyDown}>
    <canvas bind:this={canvas}
      aria-label="Street map of Comanche, Texas, with a dashed playable boundary and an arrow at your position"></canvas>
    {#each travelStops as stop (stop.id)}
      {@const left = (stop.x - centerX) * mapScale + width / 2}
      {@const top = (stop.z - centerZ) * mapScale + height / 2}
      {@const atPlayer = Math.hypot(stop.x - position.x, stop.z - position.z) * mapScale < 14}
      {#if left >= 0 && left <= width && top >= 0 && top <= height}
        <button type="button" class={['map-pin', { selected: selected === stop, 'at-player': atPlayer }]}
          style:left="{left}px" style:top="{top}px"
          aria-label={`${stop.name} fast travel marker${atPlayer ? ', near your location' : ''}`}
          aria-pressed={selected === stop}
          onclick={() => selectStop(stop)} ondblclick={() => ready && onTravel(stop)}>
          <span class="pin-symbol" aria-hidden="true"></span>
          <span class="pin-label">{stop.name}</span>
        </button>
      {/if}
    {/each}
    {#if waypoint}
      {@const left = (waypoint.x - centerX) * mapScale + width / 2}
      {@const top = (waypoint.z - centerZ) * mapScale + height / 2}
      {#if left >= 0 && left <= width && top >= 0 && top <= height}
        <button type="button" class="waypoint-pin" style:left="{left}px" style:top="{top}px"
          title="Click to clear waypoint"
          aria-label={`Waypoint at ${waypointLabel}, ${formatDistance(waypointDistance)} away. Select to clear.`}
          onclick={() => onWaypoint(undefined)}>
          <span class="waypoint-symbol" aria-hidden="true"></span>
          <span class="pin-label">Waypoint · {formatDistance(waypointDistance)}</span>
        </button>
      {/if}
    {/if}

    {#each markers as marker (marker.id)}
      {@const left = (marker.x - centerX) * mapScale + width / 2}
      {@const top = (marker.z - centerZ) * mapScale + height / 2}
      {#if left >= 0 && left <= width && top >= 0 && top <= height}
        <span class="custom-marker" data-marker-id={marker.id} style:left="{left}px" style:top="{top}px"
          role="img" aria-label={`Marker: ${marker.name}`} title={marker.name}>
          <span class="custom-marker-symbol" aria-hidden="true"></span>
          <span class="pin-label" aria-hidden="true">{marker.name}</span>
        </span>
      {/if}
    {/each}

    <div class="map-tools" aria-label="Map controls">
      <span class="map-north" aria-label="North is up">↑ N</span>
      <button type="button" aria-label="Zoom in" title="Zoom in" disabled={zoom >= maxZoom} onclick={() => changeZoom(1.4)}>+</button>
      <button type="button" aria-label="Zoom out" title="Zoom out" disabled={zoom <= 0.65} onclick={() => changeZoom(1 / 1.4)}>−</button>
      <button type="button" class="map-reset" onclick={overview}>Overview</button>
      <button type="button" class="map-reset" onclick={() => center(position.x, position.z)}>My location</button>
    </div>
    <div class="map-scale" aria-hidden="true" style:width="{scaleDistance * mapScale}px">{scaleDistance} m</div>
    <div class="map-credit">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a></div>

    {#if actions}
      <section class="map-actions" aria-label="Map actions" bind:this={actionPanel}
        bind:clientWidth={panelWidth} bind:clientHeight={panelHeight}
        style:left="{Math.max(4, Math.min(actions.left, width - panelWidth - 4))}px"
        style:top="{Math.max(4, Math.min(actions.top, height - panelHeight - 4))}px">
        {#if editingMarker}
          <form onsubmit={saveMarker}>
            <label>
              Marker name
              <input type="text" bind:this={nameInput} bind:value={markerName} maxlength={markerNameLimit} required />
            </label>
            <div class="marker-form-actions">
              <button type="button" onclick={() => closeActions(true)}>Cancel</button>
              <button type="submit" class="save-marker" disabled={!markerName.trim()}>{actions.marker ? 'Save name' : 'Add marker'}</button>
            </div>
          </form>
        {:else}
          <button type="button" onclick={setWaypointFromMenu}>Set waypoint</button>
          <button type="button" onclick={editMarker}>{actions.marker ? 'Rename marker' : 'Set marker'}</button>
          {#if actions.marker}
            <button type="button" onclick={removeMarker}>Remove marker</button>
          {/if}
        {/if}
      </section>
    {/if}
  </div>

  <aside class="destinations" aria-label="Fast travel">
    <h2>Fast travel</h2>
    {#if pickupManifest}
      <details>
        <summary>Pickup debug · {pickupManifest.placements.length} locations</summary>
        <p>Seed {pickupManifest.seed} · {pickupManifest.shortages.length} unfilled placements</p>
        <p>Blue weapons · gold ammo · pink health · larger dots mark fixed pickups</p>
        {#if pickupManifest.shortages.length}<p>{pickupManifest.shortages.join(', ')}</p>{/if}
      </details>
    {/if}
    <p>Double-click a marker to travel.</p>
    <div class="stop-list">
      {#each travelStops as stop (stop.id)}
        <button type="button" class="stop" aria-pressed={selected === stop}
          onclick={() => selectStop(stop, true)} ondblclick={() => ready && onTravel(stop)}>
          <span class="stop-symbol" aria-hidden="true"></span>
          <span><strong>{stop.name}</strong><small>{stop.detail}</small></span>
        </button>
      {/each}
    </div>
    {#if selected}
      <button type="button" class="travel-button" disabled={!ready}
        onclick={() => selected && onTravel(selected)}>Travel to {selected.name}</button>
    {/if}
    {#if waypoint}
      <div class="waypoint-card">
        <button type="button" class="waypoint-focus" onclick={() => waypoint && center(waypoint.x, waypoint.z)}>
          <span class="waypoint-symbol" aria-hidden="true"></span>
          <span>
            <strong>Waypoint</strong>
            <small>{waypointLabel} · {formatDistance(waypointRoute?.length || waypointDistance)}</small>
          </span>
        </button>
        <button type="button" class="waypoint-clear" onclick={() => onWaypoint(undefined)}>Clear</button>
      </div>
    {/if}
    {#if markerSaveError}
      <p role="status">Browser storage is unavailable. Marker changes will last until you reload.</p>
    {/if}
    <p class="map-help">Right-click for waypoint or marker · Drag to pan · Scroll to zoom</p>
  </aside>
</div>

<style>
  .map-layout {
    display: grid;
    flex: 1;
    grid-template-columns: minmax(0, 1fr) minmax(13rem, 17rem);
    min-height: 0;
    border-top: 1px solid var(--border-default);
  }

  .map-surface {
    position: relative;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
    background: var(--surface-page);
    cursor: crosshair;
    touch-action: none;
    user-select: none;
  }

  .map-surface.dragging { cursor: grabbing; }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  button { font: inherit; color: inherit; cursor: pointer; }
  button:disabled { cursor: default; opacity: 0.5; }
  button:focus-visible, a:focus-visible, input:focus-visible {
    outline: 2px solid var(--accent-spark-3);
    outline-offset: 3px;
  }
  .map-surface:focus-visible { outline: 2px solid var(--accent-spark-3); outline-offset: -2px; }

  .map-pin {
    position: absolute;
    z-index: 1;
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    padding: 0;
    transform: translate(-50%, -50%);
    border: 1px solid var(--accent-spark-3);
    border-radius: 50%;
    background: var(--surface-overlay);
  }

  .map-pin:hover, .map-pin.selected, .map-pin:focus-visible {
    z-index: 2;
    background: var(--accent-spark-3);
    color: var(--surface-page);
  }

  .map-pin.at-player { box-shadow: 0 0 0 2px var(--surface-page), 0 0 0 4px var(--accent-spark-4); }

  .waypoint-pin {
    position: absolute;
    z-index: 2;
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    padding: 0;
    transform: translate(-50%, -50%);
    border: 1.5px solid var(--accent-spark-5);
    border-radius: 50%;
    background: color-mix(in oklch, var(--surface-overlay) 88%, var(--accent-spark-5));
    box-shadow: 0 0 12px color-mix(in oklch, var(--accent-spark-5) 65%, transparent);
  }

  .waypoint-pin:hover, .waypoint-pin:focus-visible {
    z-index: 3;
    background: var(--accent-spark-5);
    color: var(--surface-page);
  }

  .waypoint-symbol {
    width: 0.58rem;
    height: 0.58rem;
    border: 2px solid var(--accent-spark-5);
    background: var(--accent-spark-5);
    transform: rotate(45deg);
  }

  .waypoint-pin:hover .waypoint-symbol, .waypoint-pin:focus-visible .waypoint-symbol {
    border-color: currentColor;
    background: currentColor;
  }

  .pin-symbol, .stop-symbol {
    width: 0.58rem;
    height: 0.58rem;
    border: 2px solid var(--accent-spark-3);
    transform: rotate(45deg);
  }

  .map-pin:hover .pin-symbol, .map-pin.selected .pin-symbol, .map-pin:focus-visible .pin-symbol {
    border-color: currentColor;
    background: currentColor;
  }

  .pin-label {
    position: absolute;
    top: calc(100% + 0.3rem);
    padding: 0.2rem 0.45rem;
    border-radius: var(--radius-sm);
    background: var(--surface-overlay);
    color: var(--text-primary);
    font-size: var(--font-size-xs);
    white-space: nowrap;
    pointer-events: none;
  }

  .custom-marker {
    position: absolute;
    z-index: 1;
    display: grid;
    place-items: center;
    width: 1.25rem;
    height: 1.25rem;
    transform: translate(-50%, -50%);
    border: 1px solid var(--accent-spark-4);
    border-radius: 50%;
    background: var(--surface-overlay);
    color: var(--accent-spark-4);
    cursor: context-menu;
  }

  .custom-marker-symbol { width: 0.42rem; height: 0.42rem; border-radius: 50%; background: currentColor; }
  .custom-marker .pin-label {
    display: block;
    max-width: min(11rem, 45vw);
    overflow: hidden;
    text-overflow: ellipsis;
    pointer-events: auto;
  }
  .custom-marker:hover { z-index: 3; }

  .map-actions {
    position: absolute;
    z-index: 4;
    display: grid;
    gap: 0.15rem;
    box-sizing: border-box;
    width: min(14rem, calc(100% - 8px));
    max-height: calc(100% - 8px);
    padding: 0.35rem;
    overflow: auto;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-sm);
    background: var(--surface-overlay);
    box-shadow: 0 0.4rem 1rem color-mix(in oklch, var(--surface-page) 70%, transparent);
    cursor: default;
    user-select: auto;
    font-size: var(--font-size-sm);
  }

  .map-actions button {
    min-height: 2rem;
    padding: 0.35rem 0.55rem;
    border: 1px solid transparent;
    border-radius: var(--radius-sm);
    background: transparent;
    text-align: left;
  }

  .map-actions button:hover:not(:disabled) { background: var(--surface-default); border-color: var(--border-default); }
  .map-actions button:focus-visible { outline-offset: -2px; }
  .map-actions form, .map-actions label { display: grid; gap: 0.4rem; }
  .map-actions form { padding: 0.2rem; }
  .map-actions input {
    min-width: 0;
    width: 100%;
    box-sizing: border-box;
    padding: 0.4rem;
    border: 1px solid var(--border-default);
    border-radius: var(--radius-sm);
    background: var(--surface-page);
    color: var(--text-primary);
    font: inherit;
  }
  .marker-form-actions { display: flex; justify-content: flex-end; gap: 0.3rem; }
  .marker-form-actions .save-marker {
    background: var(--accent-spark-3);
    color: var(--surface-page);
  }
  .marker-form-actions .save-marker:hover:not(:disabled) {
    background: var(--accent-spark-3);
    border-color: var(--text-strong);
  }

  .map-tools {
    position: absolute;
    z-index: 3;
    top: var(--space-4);
    left: var(--space-4);
    display: grid;
    justify-items: start;
    gap: 0.35rem;
  }

  .map-tools > * {
    display: grid;
    place-items: center;
    min-width: 2.25rem;
    min-height: 2.25rem;
    padding: 0.25rem 0.55rem;
    border: 1px solid var(--border-default);
    border-radius: var(--radius-sm);
    background: var(--surface-overlay);
  }

  .map-tools .map-north { color: var(--accent-spark-3); font: 600 0.75rem var(--font-mono); }
  .map-tools .map-reset { min-height: 1.85rem; font-size: var(--font-size-xs); }
  .map-tools button:hover:not(:disabled) { border-color: var(--accent-spark-3); }

  .map-scale, .map-credit {
    position: absolute;
    bottom: var(--space-3);
    color: var(--text-secondary);
    font-size: var(--font-size-xs);
  }

  .map-scale {
    left: var(--space-4);
    border-bottom: 1px solid currentColor;
    font-family: var(--font-mono);
    text-shadow: 0 1px 3px var(--surface-page);
    white-space: nowrap;
  }

  .map-credit { right: var(--space-4); background: var(--surface-page); }
  .map-credit a { color: inherit; }

  .destinations {
    display: flex;
    flex-direction: column;
    min-height: 0;
    gap: var(--space-3);
    padding: var(--space-5);
    overflow: auto;
    border-left: 1px solid var(--border-default);
    background: var(--surface-default);
  }

  h2 { margin: 0; color: var(--text-strong); font-size: var(--font-size-lg); }
  p { margin: 0; color: var(--text-secondary); font-size: var(--font-size-xs); }
  .stop-list { display: grid; gap: var(--space-2); }

  .stop {
    display: grid;
    grid-template-columns: 0.65rem 1fr;
    align-items: center;
    gap: var(--space-3);
    width: 100%;
    padding: var(--space-3);
    border: 1px solid var(--border-default);
    border-radius: var(--radius-sm);
    background: transparent;
    text-align: left;
  }

  .stop:hover, .stop[aria-pressed="true"] { border-color: var(--accent-spark-3); background: var(--surface-overlay); }
  .stop strong { display: block; color: var(--text-primary); font-size: var(--font-size-sm); }
  .stop small { display: block; margin-top: 0.2rem; color: var(--text-secondary); font-size: var(--font-size-xs); }
  .travel-button {
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--accent-spark-3);
    border-radius: var(--radius-sm);
    background: var(--accent-spark-3);
    color: var(--surface-page);
    font-size: var(--font-size-sm);
    font-weight: 600;
  }

  .waypoint-card {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-3);
    border: 1px solid color-mix(in oklch, var(--accent-spark-5) 60%, var(--border-default));
    border-radius: var(--radius-sm);
    background: color-mix(in oklch, var(--surface-overlay) 92%, var(--accent-spark-5));
  }

  .waypoint-focus {
    display: grid;
    grid-template-columns: 0.65rem 1fr;
    align-items: center;
    gap: var(--space-3);
    flex: 1;
    min-width: 0;
    padding: 0;
    border: 0;
    background: transparent;
    text-align: left;
  }

  .waypoint-focus strong { display: block; color: var(--text-strong); font-size: var(--font-size-sm); }
  .waypoint-focus small { display: block; margin-top: 0.15rem; color: var(--text-secondary); font-size: var(--font-size-xs); }

  .waypoint-clear {
    padding: 0.25rem 0.55rem;
    border: 1px solid var(--border-default);
    border-radius: var(--radius-sm);
    background: var(--surface-default);
    font-size: var(--font-size-xs);
  }

  .waypoint-clear:hover { border-color: var(--accent-spark-5); color: var(--accent-spark-5); }

  .map-help { margin-top: auto; padding-top: var(--space-2); }

  @media (max-width: 640px) {
    .map-layout { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto; }
    .destinations { border-left: 0; border-top: 1px solid var(--border-default); padding: var(--space-2) var(--space-3); gap: var(--space-2); }
    .stop-list { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .stop { grid-template-columns: 1fr; gap: 0; padding: var(--space-2); }
    .stop-symbol, .stop small, .map-help { display: none; }
    .pin-label { display: none; }
    .map-tools { top: var(--space-2); left: var(--space-2); }
  }
</style>
