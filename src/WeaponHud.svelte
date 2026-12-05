<script lang="ts">
  import { AMMO_SPECS, FIST_CHARGED_BONUS_DAMAGE, WEAPON_ORDER, WEAPON_SPECS, type WeaponHudSnapshot } from './weapons'

  let { hud, riding, flying }: {
    hud: WeaponHudSnapshot
    riding: boolean
    flying: boolean
  } = $props()

  const activeSpec = $derived(hud.equipped ? WEAPON_SPECS[hud.equipped] : null)
  const isFists = $derived(hud.equipped === 'fists')
  const isDualKatanas = $derived(hud.equipped === 'katana' && hud.katanaCount >= 2)
  const canUseWeapon = $derived(
    !flying && activeSpec !== null && (!riding || activeSpec.kind !== 'melee'),
  )
  const showWeaponHud = $derived(
    !flying && (hud.owned.length > 0 || canUseWeapon),
  )
  const scoped = $derived(canUseWeapon && hud.scoped)
  const showDynamicCrosshair = $derived(canUseWeapon && !scoped)
  const reticleGap = $derived(Math.round(6 + Math.min(28, hud.spread * 480)))
  const crosshairOpacity = $derived(
    activeSpec && activeSpec.aimMode === 'ads'
      ? Math.max(0.08, 1 - hud.adsAmount * 0.92)
      : 0.92,
  )
  const currentMag = $derived(hud.equipped ? hud.mag[hud.equipped] : 0)
  const currentReserve = $derived(
    activeSpec?.ammoType ? hud.reserve[activeSpec.ammoType] : 0,
  )
  const ammoShortLabel = $derived(
    activeSpec?.ammoType ? AMMO_SPECS[activeSpec.ammoType].shortName : '',
  )
  const lowAmmo = $derived(
    activeSpec?.kind === 'gun'
      ? currentMag <= Math.max(1, Math.floor(activeSpec.magSize * 0.25))
      : activeSpec?.kind === 'throwable'
        ? currentReserve === 0
        : false,
  )
</script>

{#if scoped}
  <div class="sniper-scope" aria-hidden="true">
    <svg viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice" class="scope-svg">
      <defs>
        <mask id="scope-aperture">
          <rect width="1000" height="1000" fill="white" />
          <circle cx="500" cy="500" r="345" fill="black" />
        </mask>
        <radialGradient id="scope-lens-edge" cx="50%" cy="50%" r="50%">
          <stop offset="82%" stop-color="rgba(0,0,0,0)" />
          <stop offset="96%" stop-color="rgba(4,12,14,0.45)" />
          <stop offset="100%" stop-color="rgba(0,0,0,0.92)" />
        </radialGradient>
      </defs>

      <rect width="1000" height="1000" fill="#050809" mask="url(#scope-aperture)" />
      <circle cx="500" cy="500" r="345" fill="url(#scope-lens-edge)" />
      <circle cx="500" cy="500" r="345" fill="none" stroke="rgba(62, 199, 166, 0.35)" stroke-width="2.5" />

      <!-- Fine crosshair hairlines -->
      <line x1="155" y1="500" x2="845" y2="500" stroke="rgba(220, 255, 245, 0.85)" stroke-width="1.2" />
      <line x1="500" y1="155" x2="500" y2="845" stroke="rgba(220, 255, 245, 0.85)" stroke-width="1.2" />

      <!-- Outer heavy stadia posts -->
      <line x1="155" y1="500" x2="315" y2="500" stroke="#0b1113" stroke-width="5" />
      <line x1="685" y1="500" x2="845" y2="500" stroke="#0b1113" stroke-width="5" />
      <line x1="500" y1="685" x2="500" y2="845" stroke="#0b1113" stroke-width="5" />

      <!-- Mil-dot elevation & windage ticks -->
      {#each [-150, -100, -50, 50, 100, 150] as offset (offset)}
        <line x1={500 + offset} y1="491" x2={500 + offset} y2="509" stroke="rgba(220, 255, 245, 0.8)" stroke-width="1.4" />
        <line x1="491" y1={500 + offset} x2="509" y2={500 + offset} stroke="rgba(220, 255, 245, 0.8)" stroke-width="1.4" />
      {/each}

      <!-- Glowing center dot -->
      <circle cx="500" cy="500" r="2.6" fill="#3ec7a6" />
    </svg>
    <div class="scope-readout">
      <span>4.0× OPTIC</span>
      <span>{currentMag} / {currentReserve}</span>
    </div>
  </div>
{:else if showDynamicCrosshair && activeSpec}
  <div
    class={['reticle', `reticle-${activeSpec.kind}`]}
    style:--gap={`${reticleGap}px`}
    style:--reticle-opacity={crosshairOpacity}
    style:--accent={activeSpec.accentColor}
    aria-hidden="true"
  >
    {#if activeSpec.kind === 'gun'}
      {#if activeSpec.pellets && activeSpec.pellets > 1}
        <span class="shotgun-ring" style:--ring-size={`${Math.round(24 + Math.min(40, hud.spread * 380))}px`}></span>
        <span class="center-dot"></span>
      {:else}
        <span class="prong top"></span>
        <span class="prong bottom"></span>
        <span class="prong left"></span>
        <span class="prong right"></span>
        <span class="center-dot"></span>
      {/if}
    {:else if activeSpec.kind === 'melee'}
      {#if isFists}
        <span class={['fist-reticle', { charging: hud.punchCharge > 0 }]}></span>
      {:else}
        <span class={['katana-diamond', { dual: isDualKatanas }]}></span>
      {/if}
    {:else if activeSpec.kind === 'throwable'}
      <span class="grenade-ring"></span>
      <span class="center-dot"></span>
    {/if}
    {#if isFists && hud.punchCharge > 0}
      <svg class="reload-ring charge-ring" viewBox="0 0 44 44">
        <circle cx="22" cy="22" r="18" class="reload-track" />
        <circle
          cx="22"
          cy="22"
          r="18"
          class="reload-fill charge-fill"
          style:stroke-dashoffset={`${113.1 * (1 - hud.punchCharge)}`}
        />
      </svg>
    {/if}
    {#if hud.hitMarker > 0}
      <span class={['hit-marker', { crit: hud.hitCrit }]}></span>
    {/if}
    {#if hud.reloading}
      <svg class="reload-ring" viewBox="0 0 44 44">
        <circle cx="22" cy="22" r="18" class="reload-track" />
        <circle
          cx="22"
          cy="22"
          r="18"
          class="reload-fill"
          style:stroke-dashoffset={`${113.1 * (1 - hud.reloadProgress)}`}
        />
      </svg>
    {/if}
  </div>
{:else}
  <div class="crosshair" aria-hidden="true"></div>
{/if}

{#if hud.toast}
  <z-card class="pickup-toast hud-card" kind="filled" style:--toast-accent={hud.toast.accent}>
    <span class="toast-dot" aria-hidden="true"></span>
    <span role="status">{hud.toast.text}</span>
  </z-card>
{/if}

{#if showWeaponHud}
  <aside class="weapon-hud" aria-label="Weapons and ammo">
    {#if activeSpec && canUseWeapon}
      <z-card class="weapon-card hud-card" kind="filled" gap="1" style:--weapon-accent={activeSpec.accentColor}>
        <div class="weapon-header">
          <span class="weapon-badge" aria-hidden="true"></span>
          <z-eyebrow>{isDualKatanas ? 'Dual Katanas' : activeSpec.name}</z-eyebrow>
          <span class="weapon-dmg">
            {#if isFists}
              {activeSpec.damage}–{activeSpec.damage + FIST_CHARGED_BONUS_DAMAGE} DMG
            {:else if activeSpec.pellets && activeSpec.pellets > 1}
              {activeSpec.damage}×{activeSpec.pellets} DMG
            {:else}
              {activeSpec.damage} DMG
            {/if}
          </span>
        </div>

        {#if activeSpec.kind === 'gun'}
          <div class={['ammo-readout', { low: lowAmmo }]}>
            <strong class="mag-count">{String(currentMag).padStart(2, '0')}</strong>
            <span class="ammo-divider">/</span>
            <span class="reserve-count">{currentReserve}</span>
            <span class="ammo-caliber">{ammoShortLabel}</span>
          </div>
          {#if hud.reloading}
            <div class="reload-bar" role="status" aria-label="Reloading">
              <div class="reload-bar-fill" style:width={`${Math.round(hud.reloadProgress * 100)}%`}></div>
            </div>
            <span class="weapon-hint">Reloading…</span>
          {:else if currentMag === 0 && currentReserve === 0}
            <span class="weapon-hint warn">
              {#if riding && hud.canHonkOnBike}
                Out of ammo · <z-kbd size="xs">RMB</z-kbd> Horn
              {:else}
                Out of ammo — find {ammoShortLabel} or swap gun
              {/if}
            </span>
          {:else if currentMag < activeSpec.magSize && currentReserve > 0}
            <span class="weapon-hint">
              {#if activeSpec.silent}SILENT · {/if}<z-kbd size="xs">R</z-kbd> Reload · <z-kbd size="xs">RMB</z-kbd> {activeSpec.aimMode === 'scope' ? 'Scope' : 'Aim'}
            </span>
          {:else}
            <span class="weapon-hint">
              {#if activeSpec.silent}SILENT · {/if}<z-kbd size="xs">RMB</z-kbd> {activeSpec.aimMode === 'scope' ? 'Scope' : 'Aim sights'}
            </span>
          {/if}
        {:else if isFists}
          <div class="ammo-readout">
            <strong class="mag-count">{hud.punchCharge > 0 ? `${Math.round(hud.punchCharge * 100)}%` : 'FISTS'}</strong>
            <span class="ammo-caliber">5% KO (3s)</span>
          </div>
          {#if hud.punchCharge > 0}
            <div class="reload-bar" role="status" aria-label="Punch charge">
              <div class="reload-bar-fill" style:width={`${Math.round(hud.punchCharge * 100)}%`}></div>
            </div>
          {/if}
          <span class="weapon-hint"><z-kbd size="xs">LMB</z-kbd> Tap jab · Hold charge</span>
        {:else if activeSpec.kind === 'melee'}
          <div class="ammo-readout">
            <strong class="mag-count">{isDualKatanas ? 'DUAL' : 'MELEE'}</strong>
            <span class="ammo-caliber">{isDualKatanas ? '2× SPD · 1.5× JMP' : 'NO SIGHTS'}</span>
          </div>
          <span class="weapon-hint">
            <z-kbd size="xs">LMB</z-kbd> {isDualKatanas ? 'Dual flurry (hold or tap)' : 'Slash'}
          </span>
        {:else}
          <div class={['ammo-readout', { low: lowAmmo }]}>
            <strong class="mag-count">×{currentReserve}</strong>
            <span class="ammo-caliber">FRAG</span>
          </div>
          <span class="weapon-hint">
            {#if currentReserve > 0}
              <z-kbd size="xs">RMB</z-kbd> Lob line · <z-kbd size="xs">LMB</z-kbd> Throw
            {:else}
              Find grenade packs
            {/if}
          </span>
        {/if}
      </z-card>
    {/if}

    {#if hud.owned.length > 0}
      <div class="weapon-hotbar" role="list" aria-label="Weapon slots">
        {#each WEAPON_ORDER as id (id)}
          {@const spec = WEAPON_SPECS[id]}
          {@const isOwned = hud.owned.includes(id)}
          {@const isActive = hud.equipped === id}
          {@const bikeLocked = riding && spec.kind === 'melee'}
          <div
            class={['slot-pill', { owned: isOwned && !bikeLocked, active: isActive, locked: bikeLocked }]}
            style:--slot-accent={spec.accentColor}
            role="listitem"
          >
            <span class="slot-num">{spec.slot}</span>
            <span class="slot-name">{id === 'katana' && hud.katanaCount >= 2 ? 'Katana ×2' : spec.shortName}</span>
          </div>
        {/each}
      </div>
    {/if}
  </aside>
{/if}

<style>
  .sniper-scope {
    position: absolute;
    inset: 0;
    z-index: 2;
    pointer-events: none;
  }

  .scope-svg {
    width: 100%;
    height: 100%;
    display: block;
  }

  .scope-readout {
    position: absolute;
    left: 50%;
    bottom: 13%;
    transform: translateX(-50%);
    display: flex;
    gap: 1.25rem;
    padding: 0.25rem 0.7rem;
    border-radius: var(--radius-sm);
    background: rgba(5, 12, 14, 0.72);
    border: 1px solid rgba(62, 199, 166, 0.4);
    color: #9bfce6;
    font: var(--font-weight-semibold) var(--font-size-xs)/1 var(--font-mono);
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.06em;
  }

  .reticle {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 0;
    height: 0;
    pointer-events: none;
    z-index: 1;
    opacity: var(--reticle-opacity, 0.92);
  }

  .center-dot {
    position: absolute;
    left: -2px;
    top: -2px;
    width: 4px;
    height: 4px;
    border-radius: 999px;
    background: var(--text-strong);
    box-shadow: 0 0 3px var(--surface-page);
  }

  .prong {
    position: absolute;
    background: var(--text-strong);
    box-shadow: 0 0 3px var(--surface-page);
    border-radius: 1px;
  }

  .prong.top {
    left: -1px;
    bottom: var(--gap);
    width: 2px;
    height: 9px;
  }

  .prong.bottom {
    left: -1px;
    top: var(--gap);
    width: 2px;
    height: 9px;
  }

  .prong.left {
    top: -1px;
    right: var(--gap);
    width: 9px;
    height: 2px;
  }

  .prong.right {
    top: -1px;
    left: var(--gap);
    width: 9px;
    height: 2px;
  }

  .shotgun-ring {
    position: absolute;
    left: calc(var(--ring-size, 32px) / -2);
    top: calc(var(--ring-size, 32px) / -2);
    width: var(--ring-size, 32px);
    height: var(--ring-size, 32px);
    border-radius: 999px;
    border: 1.5px solid var(--text-strong);
    box-shadow: 0 0 4px var(--surface-page);
  }

  .katana-diamond {
    position: absolute;
    left: -6px;
    top: -6px;
    width: 12px;
    height: 12px;
    border: 1.5px solid var(--accent);
    transform: rotate(45deg);
    box-shadow: 0 0 6px color-mix(in srgb, var(--accent) 55%, transparent);
  }

  .katana-diamond.dual {
    left: -8px;
    top: -8px;
    width: 16px;
    height: 16px;
    border-width: 2px;
    box-shadow: 0 0 10px color-mix(in srgb, var(--accent) 85%, transparent);
  }

  .fist-reticle {
    position: absolute;
    left: -5px;
    top: -5px;
    width: 10px;
    height: 10px;
    border-radius: 999px;
    border: 1.5px solid var(--accent);
    box-shadow: 0 0 5px color-mix(in srgb, var(--accent) 45%, transparent);
  }

  .fist-reticle.charging {
    background: color-mix(in srgb, var(--accent) 40%, transparent);
    box-shadow: 0 0 10px var(--accent);
  }

  .charge-fill {
    stroke: #ffe169;
  }

  .grenade-ring {
    position: absolute;
    left: -11px;
    top: -11px;
    width: 22px;
    height: 22px;
    border-radius: 999px;
    border: 1.5px dashed var(--accent);
    box-shadow: 0 0 6px color-mix(in srgb, var(--accent) 45%, transparent);
  }

  .hit-marker {
    position: absolute;
    left: -8px;
    top: -8px;
    width: 16px;
    height: 16px;
  }

  .hit-marker::before,
  .hit-marker::after {
    content: '';
    position: absolute;
    left: 50%;
    top: 50%;
    width: 16px;
    height: 2px;
    background: var(--accent);
    box-shadow: 0 0 4px rgba(0, 0, 0, 0.8);
  }

  .hit-marker::before {
    transform: translate(-50%, -50%) rotate(45deg);
  }

  .hit-marker::after {
    transform: translate(-50%, -50%) rotate(-45deg);
  }

  .hit-marker.crit::before,
  .hit-marker.crit::after {
    width: 22px;
    height: 2.5px;
    background: #ffe169;
    box-shadow: 0 0 8px rgba(255, 225, 105, 0.9);
  }

  .reload-ring {
    position: absolute;
    left: -22px;
    top: -22px;
    width: 44px;
    height: 44px;
    transform: rotate(-90deg);
  }

  .reload-track {
    fill: none;
    stroke: rgba(255, 255, 255, 0.2);
    stroke-width: 2.5;
  }

  .reload-fill {
    fill: none;
    stroke: var(--accent);
    stroke-width: 2.5;
    stroke-dasharray: 113.1;
    stroke-linecap: round;
  }

  .pickup-toast {
    position: absolute;
    z-index: 2;
    left: 50%;
    top: calc(50% + 4.2rem);
    transform: translateX(-50%);
    display: flex;
    align-items: center;
    gap: 0.45rem;
    font-size: var(--font-size-xs);
    white-space: nowrap;
    pointer-events: none;
    border-left: 3px solid var(--toast-accent);
  }

  .toast-dot {
    width: 7px;
    height: 7px;
    border-radius: 999px;
    background: var(--toast-accent);
    box-shadow: 0 0 8px var(--toast-accent);
    flex-shrink: 0;
  }

  .weapon-hud {
    position: absolute;
    z-index: 1;
    top: var(--space-4);
    left: var(--space-4);
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-2);
    pointer-events: none;
  }

  .weapon-card {
    min-width: 13.5rem;
    border-left: 3px solid var(--weapon-accent);
  }

  .weapon-header {
    display: flex;
    align-items: center;
    gap: 0.45rem;
  }

  .weapon-badge {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: var(--weapon-accent);
    box-shadow: 0 0 8px var(--weapon-accent);
    flex-shrink: 0;
  }

  .weapon-dmg {
    margin-left: auto;
    font: var(--font-weight-semibold) var(--font-size-2xs)/1 var(--font-mono);
    color: var(--text-secondary);
    opacity: 0.85;
  }

  .ammo-readout {
    display: flex;
    align-items: baseline;
    gap: 0.3rem;
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    color: var(--text-strong);
  }

  .ammo-readout.low .mag-count {
    color: #ff6b6b;
  }

  .mag-count {
    font-size: 1.45rem;
    line-height: 1.05;
    font-weight: 700;
  }

  .ammo-divider {
    opacity: 0.45;
    font-size: 0.95rem;
  }

  .reserve-count {
    font-size: 0.95rem;
    color: var(--text-secondary);
  }

  .ammo-caliber {
    margin-left: auto;
    font-size: var(--font-size-2xs);
    letter-spacing: 0.05em;
    color: var(--text-secondary);
  }

  .reload-bar {
    width: 100%;
    height: 4px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.14);
    overflow: hidden;
  }

  .reload-bar-fill {
    height: 100%;
    background: var(--weapon-accent);
    border-radius: 999px;
  }

  .weapon-hint {
    font-size: var(--font-size-2xs);
    color: var(--text-secondary);
  }

  .weapon-hint.warn {
    color: #ff8a6b;
  }

  .weapon-hotbar {
    display: flex;
    flex-wrap: wrap;
    max-width: min(30rem, calc(100vw - 2rem));
    gap: 0.3rem;
  }

  .slot-pill {
    display: flex;
    align-items: center;
    gap: 0.28rem;
    padding: 0.24rem 0.46rem;
    border-radius: var(--radius-sm);
    background: color-mix(in oklch, var(--surface-overlay) 78%, transparent);
    border: 1px solid rgba(255, 255, 255, 0.1);
    color: var(--text-secondary);
    font: var(--font-weight-semibold) var(--font-size-2xs)/1 var(--font-mono);
    opacity: 0.42;
  }

  .slot-pill.owned {
    opacity: 0.85;
    color: var(--text-primary);
    border-color: color-mix(in srgb, var(--slot-accent) 45%, transparent);
  }

  .slot-pill.active {
    opacity: 1;
    color: var(--text-strong);
    border-color: var(--slot-accent);
    background: color-mix(in srgb, var(--slot-accent) 22%, var(--surface-overlay));
    box-shadow: 0 0 10px color-mix(in srgb, var(--slot-accent) 30%, transparent);
  }

  .slot-pill.locked {
    opacity: 0.24;
    text-decoration: line-through;
  }

  .slot-num {
    opacity: 0.7;
  }

  @media (max-height: 520px), (max-width: 640px) {
    .weapon-hud {
      top: var(--space-2);
      left: var(--space-2);
    }

    .weapon-card {
      min-width: 11rem;
    }

    .slot-name {
      display: none;
    }
  }
</style>
