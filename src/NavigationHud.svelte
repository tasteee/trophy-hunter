<script lang="ts">
  import { directions, drawMinimap, headingTicks, mapHeight, mapWidth, streetLabel } from './navigation'
  import type { ViewPosition } from './navigation'
  import type { GamePalette } from './game-palette'

  let { position, palette }: { position: ViewPosition; palette: GamePalette } = $props()
  let canvas: HTMLCanvasElement | undefined = $state()
  const scale = Math.min(window.devicePixelRatio || 1, 2)
  const direction = $derived(directions[Math.round(position.bearing / 45) % directions.length])
  const location = $derived(streetLabel(position.x, position.z))

  $effect(() => {
    const context = canvas?.getContext('2d')
    if (!context) return
    context.setTransform(scale, 0, 0, scale, 0, 0)
    drawMinimap(context, position, palette)
  })
</script>

<div class="compass" role="img" aria-label={`Facing ${direction}, ${Math.round(position.bearing) % 360} degrees`}>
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
  .compass span {
    position: absolute;
    bottom: 0.35rem;
    left: calc(50% + var(--offset));
    transform: translateX(-50%);
    padding-bottom: 0.6rem;
    height: 1.55rem;
  }
  .compass span::after {
    content: '';
    position: absolute;
    left: 50%;
    bottom: 0;
    width: 1px;
    height: 0.25rem;
    background: currentColor;
    opacity: 0.7;
  }
  .compass .major::after { height: 0.4rem; }
  .compass i {
    position: absolute;
    inset: auto auto 0 50%;
    height: 0.34rem;
    width: 1px;
    background: var(--accent-spark-4);
    box-shadow: 0 0 4px var(--surface-page);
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
