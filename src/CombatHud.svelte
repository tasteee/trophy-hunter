<script lang="ts">
  import type { CombatHudSnapshot } from './enemy-system'
  import type { PlayerStance } from './player-audio'

  let { hud, healthPotions = 0, stance = 'stand' }: {
    hud: CombatHudSnapshot
    healthPotions?: number
    stance?: PlayerStance
  } = $props()

  const evadePercent = $derived(
    hud.evadeRequired > 0
      ? Math.max(0, Math.min(100, (hud.evadeRemaining / hud.evadeRequired) * 100))
      : 0,
  )
  const suspicionPercent = $derived(Math.max(0, Math.min(100, hud.maxSuspicion * 100)))
  const hpPercent = $derived(Math.max(0, Math.min(100, (hud.playerHp / hud.playerMaxHp) * 100)))
  const showHealth = $derived(
    hud.inCombat || hud.playerHp < hud.playerMaxHp || healthPotions > 0 || stance !== 'stand',
  )
  const canHeal = $derived(healthPotions > 0 && hud.playerHp < hud.playerMaxHp)
</script>

{#if hud.damageFlash > 0.01}
  <div class="damage-vignette" style:opacity={Math.min(0.75, hud.damageFlash * 0.75)} aria-hidden="true"></div>
{/if}

{#if hud.reinforcementsInbound}
  <section class="compass-alert inbound" aria-live="assertive" role="status">
    <span class="alert-dot" aria-hidden="true"></span>
    <strong>MORE RACISTS INBOUND</strong>
  </section>
{:else if hud.inCombat && hud.evading}
  <section class="combat-countdown evading" aria-live="polite" aria-label="Out of sight cooldown">
    <div class="countdown-top">
      <span class="countdown-label">
        OUT OF SIGHT · {hud.activeEnemies} CHASING
      </span>
      <strong class="countdown-time">{hud.evadeRemaining.toFixed(1)}s</strong>
    </div>
    <div class="countdown-sub">Stay hidden to lose pursuit &amp; disengage</div>
    <div class="countdown-bar">
      <div class="countdown-fill" style:width={`${evadePercent}%`}></div>
    </div>
  </section>
{:else if !hud.inCombat && hud.alertedCount > 0}
  <section class="combat-countdown searching" aria-live="polite" aria-label="Stealth awareness">
    <div class="countdown-top">
      <span class="countdown-label">
        {hud.alertedCount === 1 ? '1 RACIST LOOKING FOR YOU' : `${hud.alertedCount} RACISTS LOOKING FOR YOU`}
      </span>
      <strong class="countdown-time">{suspicionPercent >= 1 ? `${Math.round(suspicionPercent)}%` : 'HIDDEN'}</strong>
    </div>
    <div class="countdown-bar">
      <div class="countdown-fill" style:width={`${suspicionPercent}%`}></div>
    </div>
  </section>
{/if}

{#if hud.banner}
  <div class={['combat-banner', `tone-${hud.banner.tone}`]} role="status">
    {hud.banner.text}
  </div>
{/if}

{#if showHealth}
  <aside class="health-hud" aria-label="Player health and status">
    {#if stance !== 'stand'}
      <div class="stance-pill" role="status">
        {stance === 'prone' ? 'PRONE · CRAWLING' : 'SQUATTING'}
      </div>
    {/if}
    <z-card class="health-card hud-card" kind="filled" gap="1">
      <div class="health-row">
        <z-eyebrow>Health</z-eyebrow>
        <strong class={{ low: hud.playerHp <= 30 }}>{hud.playerHp} / {hud.playerMaxHp}</strong>
      </div>
      <div class="health-track">
        <div class={['health-fill', { low: hud.playerHp <= 30 }]} style:width={`${hpPercent}%`}></div>
      </div>
      {#if healthPotions > 0}
        <div class={['potion-row', { ready: canHeal }]}>
          <span class="potion-dot" aria-hidden="true"></span>
          <span>Potions ×{healthPotions}</span>
          <span class="potion-key"><z-kbd size="xs">H</z-kbd> Heal</span>
        </div>
      {/if}
    </z-card>
  </aside>
{/if}

<style>
  .damage-vignette {
    position: absolute;
    inset: 0;
    z-index: 2;
    pointer-events: none;
    background: radial-gradient(circle at center, transparent 48%, rgba(220, 32, 28, 0.72) 100%);
  }

  .compass-alert {
    position: absolute;
    z-index: 2;
    top: 3.65rem;
    left: 50%;
    transform: translateX(-50%);
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.45rem 1rem;
    border-radius: var(--radius-sm);
    background: rgba(74, 14, 14, 0.92);
    border: 1px solid #ff4b4b;
    box-shadow: 0 0 22px rgba(255, 59, 59, 0.42);
    color: #ffe2dc;
    font: 800 var(--font-size-xs)/1.1 var(--font-mono);
    letter-spacing: 0.08em;
    white-space: nowrap;
    pointer-events: none;
    @media (prefers-reduced-motion: no-preference) {
      animation: inbound-pulse 1.1s ease-in-out infinite;
    }
  }

  .alert-dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: #ff4b4b;
    box-shadow: 0 0 8px #ff4b4b;
  }

  @keyframes inbound-pulse {
    0%, 100% {
      border-color: #ff4b4b;
      box-shadow: 0 0 14px rgba(255, 59, 59, 0.35);
    }
    50% {
      border-color: #ffbe4a;
      box-shadow: 0 0 24px rgba(255, 110, 64, 0.55);
    }
  }

  .combat-countdown {
    position: absolute;
    z-index: 2;
    top: 3.65rem;
    left: 50%;
    transform: translateX(-50%);
    min-width: min(21rem, calc(100vw - 2rem));
    padding: 0.5rem 0.85rem;
    border-radius: var(--radius-sm);
    background: rgba(18, 12, 14, 0.86);
    border: 1px solid rgba(255, 110, 84, 0.55);
    box-shadow: 0 6px 24px rgba(0, 0, 0, 0.35);
    pointer-events: none;
    color: #fff4ef;
  }

  .combat-countdown.evading {
    border-color: #56c8ff;
    background: rgba(10, 26, 38, 0.88);
    box-shadow: 0 0 22px rgba(86, 200, 255, 0.32);
    @media (prefers-reduced-motion: no-preference) {
      animation: evade-pulse 1.5s ease-in-out infinite;
    }
  }

  .combat-countdown.searching {
    border-color: rgba(255, 212, 82, 0.65);
    background: rgba(34, 26, 12, 0.86);
    box-shadow: 0 4px 18px rgba(0, 0, 0, 0.35);
  }

  @keyframes evade-pulse {
    0%, 100% {
      border-color: #56c8ff;
      box-shadow: 0 0 14px rgba(86, 200, 255, 0.25);
    }
    50% {
      border-color: #ff6b6b;
      box-shadow: 0 0 20px rgba(255, 107, 107, 0.35);
    }
  }

  .countdown-top {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 1rem;
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
  }

  .countdown-label {
    font-size: var(--font-size-xs);
    font-weight: 700;
    letter-spacing: 0.06em;
    color: #ff9c87;
  }

  .combat-countdown.evading .countdown-label {
    color: #8be0ff;
  }

  .combat-countdown.searching .countdown-label {
    color: #ffe27a;
  }

  .countdown-time {
    font-size: 1rem;
    line-height: 1;
    color: #ffffff;
  }

  .combat-countdown.evading .countdown-time {
    color: #8be0ff;
  }

  .combat-countdown.searching .countdown-time {
    color: #ffd452;
    font-size: var(--font-size-xs);
  }

  .countdown-sub {
    margin: 0.16rem 0 0.38rem;
    font-size: var(--font-size-2xs);
    color: rgba(255, 232, 224, 0.78);
    letter-spacing: 0.02em;
  }

  .countdown-bar {
    margin-top: 0.35rem;
    width: 100%;
    height: 5px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.14);
    overflow: hidden;
  }

  .countdown-fill {
    height: 100%;
    border-radius: 999px;
    background: linear-gradient(90deg, #ff4b3e, #ffae42);
  }

  .combat-countdown.evading .countdown-fill {
    background: linear-gradient(90deg, #3ba8f5, #8ef0ff);
  }

  .combat-countdown.searching .countdown-fill {
    background: linear-gradient(90deg, #ffd452, #ff5442);
  }

  .combat-banner {
    position: absolute;
    z-index: 2;
    top: 7.4rem;
    left: 50%;
    transform: translateX(-50%);
    padding: 0.35rem 0.85rem;
    border-radius: var(--radius-sm);
    font: 700 var(--font-size-xs)/1.2 var(--font-mono);
    letter-spacing: 0.05em;
    white-space: nowrap;
    pointer-events: none;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.35);
  }

  .combat-banner.tone-alert {
    background: rgba(42, 24, 12, 0.9);
    border: 1px solid #f0b650;
    color: #ffe29e;
  }

  .combat-banner.tone-danger {
    background: rgba(74, 14, 14, 0.92);
    border: 1px solid #ff4b4b;
    color: #ffd6d6;
  }

  .combat-banner.tone-clear {
    background: rgba(14, 48, 36, 0.9);
    border: 1px solid #49d69c;
    color: #c8ffea;
  }

  .health-hud {
    position: absolute;
    z-index: 1;
    left: 50%;
    bottom: var(--space-4);
    transform: translateX(-50%);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.35rem;
    pointer-events: none;
  }

  .stance-pill {
    padding: 0.18rem 0.6rem;
    border-radius: 999px;
    background: color-mix(in oklch, var(--surface-overlay) 90%, transparent);
    border: 1px solid rgba(179, 136, 255, 0.5);
    color: #d8c2ff;
    font: 700 var(--font-size-2xs)/1.1 var(--font-mono);
    letter-spacing: 0.06em;
  }

  .health-card {
    min-width: 12.2rem;
  }

  .health-row {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.75rem;
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    font-size: var(--font-size-xs);
  }

  .health-row strong.low {
    color: #ff6b6b;
  }

  .health-track {
    width: 100%;
    height: 6px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.14);
    overflow: hidden;
  }

  .health-fill {
    height: 100%;
    border-radius: 999px;
    background: #48d68d;
  }

  .health-fill.low {
    background: #ff4747;
  }

  .potion-row {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin-top: 0.18rem;
    font: 600 var(--font-size-2xs)/1 var(--font-mono);
    color: var(--text-secondary);
  }

  .potion-row.ready {
    color: #ff8fb0;
  }

  .potion-dot {
    width: 7px;
    height: 7px;
    border-radius: 999px;
    background: #ff527d;
    box-shadow: 0 0 7px rgba(255, 82, 125, 0.7);
    flex-shrink: 0;
  }

  .potion-key {
    margin-left: auto;
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
  }

  @media (max-width: 640px) {
    .health-hud {
      bottom: 4.5rem;
    }
  }
</style>
