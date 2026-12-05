<script lang="ts">
  import { directions, drawMinimap, formatDistance, headingTicks, mapHeight, mapWidth, streetLabel } from './navigation'
  import type { ViewPosition } from './navigation'
  import type { GamePalette } from './game-palette'
  import type { EnemyMapMarker } from './enemy-system'
  import type { Waypoint, WaypointRoute } from './waypoint-route'

  let { position, palette, lowPerformance, waypoint, waypointRoute, enemies }: {
    position: ViewPosition
    palette: GamePalette
    lowPerformance: boolean
    waypoint?: Waypoint
    waypointRoute?: WaypointRoute
    enemies?: readonly EnemyMapMarker[]
  } = $props()
  let canvas: HTMLCanvasElement | undefined = $state()
  const scale = $derived(lowPerformance ? 1 : Math.min(window.devicePixelRatio || 1, 2))
  const direction = $derived(directions[Math.round(position.bearing / 45) % directions.length])
  const location = $derived(streetLabel(position.x, position.z))
  const waypointInfo = $derived.by(() => {
    if (!waypoint) return undefined
    const dx = waypoint.x - position.x
    const dz = waypoint.z - position.z
    const distance = Math.hypot(dx, dz)
    const bearing = ((Math.atan2(dx, -dz) * 180 / Math.PI) + 360) % 360
    const offset = ((bearing - position.bearing + 540) % 360) - 180
    return {
      distance,
      distanceLabel: formatDistance(distance),
      bearing,
      offset,
      edge: offset < -68 ? 'left' : offset > 68 ? 'right' : 'center',
    }
  })
  const compassLabel = $derived(
    waypointInfo
      ? `Facing ${direction}, ${Math.round(position.bearing) % 360} degrees. Waypoint ${waypointInfo.distanceLabel} away at ${Math.round(waypointInfo.bearing) % 360} degrees.`
      : `Facing ${direction}, ${Math.round(position.bearing) % 360} degrees`,
  )

  $effect(() => {
    const context = canvas?.getContext('2d')
    if (!context) return
    context.setTransform(scale, 0, 0, scale, 0, 0)
    drawMinimap(context, position, palette, waypoint, waypointRoute, enemies)
  })
</script>

<div class="compass" role="img" aria-label={compassLabel}>
  <div class="compass-scale" aria-hidden="true">
    {#each headingTicks as tick (tick)}
      {@const offset = ((tick - position.bearing + 540) % 360) - 180}
      {#if Math.abs(offset) < 100}
        <span class={{ major: tick % 45 === 0 }} style:--offset={`${offset * 2.5}px`}>
          {#if tick % 45 === 0}{directions[tick / 45]}{/if}
        </span>
      {/if}
    {/each}
  </div>
  {#if waypointInfo}
    <div class={['compass-waypoint', { 'off-left': waypointInfo.edge === 'left', 'off-right': waypointInfo.edge === 'right' }]}
      style:--offset={`${waypointInfo.offset * 2.5}px`} aria-hidden="true">
      <span class="waypoint-head">
        {#if waypointInfo.edge === 'left'}<span class="waypoint-arrow">‹</span>{/if}
        <span class="waypoint-diamond"></span>
        {#if waypointInfo.edge === 'right'}<span class="waypoint-arrow">›</span>{/if}
      </span>
      <span class="waypoint-distance">{waypointInfo.distanceLabel}</span>
    </div>
  {/if}
  <i aria-hidden="true"></i>
</div>

<aside class="minimap" aria-label="Navigation">
  <z-card kind="elevated" gap="2">
    <z-text size="xs" weight={600}>{location}</z-text>
    <div class="map-frame" role="img" aria-label="North-up map of nearby Comanche streets and the direction you are facing">
      <canvas bind:this={canvas} width={Math.round(mapWidth * scale)} height={Math.round(mapHeight * scale)}
        aria-hidden="true"></canvas>
      <span class="north" aria-hidden="true">N</span>
    </div>
  </z-card>
</aside>

<style>
  .compass {
    position: absolute;
    z-index: 1;
    inset: 0.95rem auto auto 50%;
    transform: translateX(-50%);
    width: min(43vw, 22rem);
    height: 2.35rem;
    color: var(--text-strong);
    pointer-events: none;
    text-shadow: 0 1px 4px var(--surface-page);
    font: var(--font-weight-semibold) var(--font-size-2xs)/1 var(--font-mono);
  }
  .compass-scale {
    position: absolute;
    inset: 0;
    overflow: hidden;
    mask-image: linear-gradient(to right, transparent, black 20%, black 80%, transparent);
    opacity: 0.77;
  }
  .compass-scale span {
    position: absolute;
    bottom: 0.35rem;
    left: calc(50% + var(--offset));
    transform: translateX(-50%);
    padding-bottom: 0.6rem;
    height: 1.55rem;
  }
  .compass-scale span::after {
    content: '';
    position: absolute;
    left: 50%;
    bottom: 0;
    width: 1px;
    height: 0.25rem;
    background: currentColor;
    opacity: 0.7;
  }
  .compass-scale .major::after { height: 0.4rem; }
  .compass i {
    position: absolute;
    inset: auto auto 0 50%;
    height: 0.34rem;
    width: 1px;
    background: var(--accent-spark-4);
    box-shadow: 0 0 4px var(--surface-page);
  }
  .compass-waypoint {
    position: absolute;
    top: -0.25rem;
    left: clamp(1rem, calc(50% + var(--offset)), calc(100% - 1rem));
    transform: translateX(-50%);
    display: flex;
    flex-direction: column;
    align-items: center;
    color: var(--accent-spark-5);
  }
  .waypoint-head {
    display: inline-flex;
    align-items: center;
    gap: 0.2rem;
  }
  .waypoint-diamond {
    display: block;
    width: 0.56rem;
    height: 0.56rem;
    border: 1.5px solid var(--surface-page);
    background: var(--accent-spark-5);
    transform: rotate(45deg);
    box-shadow: 0 0 8px var(--accent-spark-5), 0 0 2px var(--surface-page);
    @media (prefers-reduced-motion: no-preference) {
      animation: waypoint-pulse 2.4s ease-in-out infinite;
    }
  }
  .waypoint-arrow {
    font-size: 0.85rem;
    line-height: 1;
    color: var(--accent-spark-5);
  }
  .waypoint-distance {
    margin-top: 2.15rem;
    padding: 0.1rem 0.35rem;
    border-radius: var(--radius-xs);
    background: color-mix(in oklch, var(--surface-page) 80%, transparent);
    color: var(--accent-spark-5);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  @keyframes waypoint-pulse {
    0%, 100% { opacity: 0.9; }
    50% { opacity: 1; box-shadow: 0 0 13px var(--accent-spark-5), 0 0 3px var(--surface-page); }
  }
  .minimap {
    position: absolute;
    right: var(--space-4);
    bottom: var(--space-4);
    width: min(248px, 39vw);
    pointer-events: none;
  }
  z-card {
    --z-card-padding: var(--space-2);
    --z-card-bg: color-mix(in oklch, var(--surface-overlay) 94%, transparent);
  }
  z-text { padding-inline: var(--space-1); }
  .map-frame {
    position: relative;
    border: 1px solid var(--border-default);
    border-radius: var(--radius-sm);
    overflow: hidden;
  }
  canvas { display: block; width: 100%; height: auto; }
  .north {
    position: absolute;
    inset: 0.35rem 0.38rem auto auto;
    color: var(--text-primary);
    background: var(--surface-strong);
    padding: var(--space-1) var(--space-1-5);
    border-radius: var(--radius-xs);
    font: var(--font-weight-semibold) var(--font-size-2xs)/1 var(--font-mono);
  }
  @media (max-width: 500px) {
    .compass { left: 0.4rem; transform: none; width: 58vw; }
    .minimap { right: 0.5rem; }
  }
</style>
