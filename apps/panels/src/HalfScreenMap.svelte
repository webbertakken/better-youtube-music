<script lang="ts">
  import ArrowDownUp from '@lucide/svelte/icons/arrow-down-up'
  import ArrowLeftRight from '@lucide/svelte/icons/arrow-left-right'
  import type { Screen, Settings } from '@better-youtube-music/contracts'
  import {
    type MapRect,
    type MapZone,
    halfOf,
    isCurrent,
    mapZones,
    picked,
    standing,
    zoneName,
  } from './lib/half-screen-map.ts'

  type Props = {
    settings: Settings
    /** One screen of the desk: the half stands on it, or can be moved there. */
    screen: Screen
    onPick: (halfScreen: Settings['halfScreen']) => void
  }

  let { settings, screen, onPick }: Props = $props()

  const half = $derived(settings.halfScreen)
  /** Whether the half stands on this screen. */
  const inUse = $derived(half.screen === screen.name)
  const zones = $derived(mapZones(screen))
  const stand = $derived(standing(settings, half, screen))
  const vertical = $derived(half.side === 'left' || half.side === 'right')

  /** The part pointed at or focused: its half is outlined before it is picked. */
  let previewing = $state<MapZone | null>(null)
  const preview = $derived(
    previewing === null ? null : halfOf(standing(settings, picked(half, previewing, screen), screen)),
  )

  const box = ({ left, top, width, height }: MapRect): string =>
    `left: ${left}%; top: ${top}%; width: ${width}%; height: ${height}%`
  const clip = (zone: MapZone): string =>
    `clip-path: polygon(${zone.points
      .map(([x, y]) => `${(x / screen.width) * 100}% ${(y / screen.height) * 100}%`)
      .join(', ')})`
  const swapped = (): Settings['halfScreen'] => ({
    ...half,
    order: half.order === 'player-first' ? 'panel-first' : 'player-first',
  })
</script>

<div class="spots">
  <svg viewBox={`0 0 ${screen.width} ${screen.height}`} preserveAspectRatio="none" aria-hidden="true">
    {#each zones as zone (zone.label)}
      <polygon points={zone.points.map((point) => point.join(',')).join(' ')} vector-effect="non-scaling-stroke" />
    {/each}
  </svg>

  {#each zones as zone (zone.label)}
    <button
      class="zone"
      style={clip(zone)}
      aria-label={zoneName(zone, screen)}
      aria-pressed={isCurrent(half, zone, screen)}
      onpointerenter={() => (previewing = zone)}
      onpointerleave={() => (previewing = null)}
      onfocus={() => (previewing = zone)}
      onblur={() => (previewing = null)}
      onclick={() => onPick(picked(half, zone, screen))}
    ></button>
  {/each}

  {#if preview !== null}
    <div class="preview" style={box(preview)} aria-hidden="true"></div>
  {/if}
  {#if inUse && stand.stream !== null}
    <div class="stream" style={box(stand.stream)} aria-hidden="true">Stream</div>
  {/if}

  {#if inUse}
  <button
    class="half"
    class:vertical
    class:panel-first={half.order === 'panel-first'}
    style={box(halfOf(stand))}
    aria-label="Swap the video and the panel"
    onclick={() => onPick(swapped())}
  >
    <span class="pane video">Video</span>
    <span class="pane">Panel</span>
    <span class="swap">
      {#if vertical}
        <ArrowDownUp size={14} aria-hidden="true" />
      {:else}
        <ArrowLeftRight size={14} aria-hidden="true" />
      {/if}
      <span class="word">Swap</span>
    </span>
  </button>
  {/if}
</div>

<style>
  .spots {
    position: absolute;
    inset: 0;
  }

  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }

  polygon {
    fill: none;
    stroke: var(--line);
    stroke-width: 1;
    stroke-dasharray: 4 5;
  }

  /* Each part is its edge's triangle (or trapezoid), clipped so only it answers the pointer. */
  .zone {
    position: absolute;
    inset: 0;
    transition: background-color 160ms var(--ease-out);
  }

  .zone:hover {
    background: color-mix(in oklab, var(--ink) 8%, transparent);
  }

  .zone:focus-visible {
    outline: none;
    background: color-mix(in oklab, var(--accent) 18%, transparent);
  }

  .preview {
    position: absolute;
    border: 2px dashed var(--ink);
    border-radius: 6px;
    pointer-events: none;
  }

  .stream,
  .half {
    position: absolute;
    border-radius: 6px;
  }

  .stream {
    display: grid;
    place-items: center;
    background: var(--surface-raised);
    color: var(--ink-muted);
    font-size: 0.8125rem;
    font-weight: 600;
    pointer-events: none;
  }

  /* The half in use: the video and the panel where they stand; pressing it swaps them. */
  .half {
    container-type: inline-size;
    display: flex;
    flex-direction: row;
    gap: 2px;
    padding: 2px;
    background: var(--accent);
    transition: box-shadow 160ms var(--ease-out);
  }

  .half.vertical {
    flex-direction: column;
  }

  .half.panel-first {
    flex-direction: row-reverse;
  }

  .half.vertical.panel-first {
    flex-direction: column-reverse;
  }

  .half:hover {
    box-shadow: 0 4px 14px rgb(0 0 0 / 0.45);
  }

  .pane {
    flex: 1;
    display: grid;
    place-items: center;
    border-radius: 4px;
    background: var(--surface-raised);
    color: var(--ink);
    font-size: 0.8125rem;
    font-weight: 600;
  }

  .pane.video {
    background: color-mix(in oklab, var(--accent) 30%, var(--surface-raised));
  }

  .swap {
    position: absolute;
    top: 50%;
    left: 50%;
    display: flex;
    align-items: center;
    gap: var(--space-1);
    padding: 2px var(--space-2);
    border-radius: 10px;
    transform: translate(-50%, -50%);
    background: var(--accent);
    color: var(--accent-ink);
    font-size: 0.8125rem;
    font-weight: 700;
  }

  /* On a small screen of the desk the half is narrow: the mark keeps its arrows only. */
  @container (max-width: 96px) {
    .word {
      display: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .zone,
    .half {
      transition: none;
    }
  }
</style>
