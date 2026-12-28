<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { Screen } from '@better-youtube-music/contracts'
  import type { MapRect } from './lib/half-screen-map.ts'
  import { deskLayout } from './lib/desk.ts'
  import { screenName } from './lib/settings-view.ts'

  type Props = {
    screens: readonly Screen[]
    /** What stands on each screen: the parts to press, and what is in use there. */
    screen: Snippet<[Screen]>
  }

  let { screens, screen: content }: Props = $props()

  /** The desk is never taller than this, so it does not crowd Settings. */
  const DESK_MAX_HEIGHT_PX = 200

  const desk = $derived(deskLayout(screens))
  /** A hairline of desk between neighbouring screens. */
  const box = ({ left, top, width, height }: MapRect): string =>
    `left: calc(${left}% + 2px); top: calc(${top}% + 2px); width: calc(${width}% - 4px); height: calc(${height}% - 4px)`
</script>

<!-- Every connected screen, as the screens are arranged: one press on any of them picks a spot there. -->
{#if desk.places.length > 0}
  <div
    class="desk-map"
    role="group"
    aria-label="Screens"
    style={`width: min(100%, ${(DESK_MAX_HEIGHT_PX * desk.width) / desk.height}px)`}
  >
    <div class="desk" style={`aspect-ratio: ${desk.width} / ${desk.height}`}>
      {#each desk.places as place (place.screen.name)}
        <div class="screen" style={box(place.box)}>{@render content(place.screen)}</div>
      {/each}
    </div>
    <div class="names" aria-hidden="true">
      {#each desk.places as place (place.screen.name)}
        <span style={`left: ${place.box.left}%; width: ${place.box.width}%`}>
          {`${screenName(place.screen)}`}
        </span>
      {/each}
    </div>
  </div>
{/if}

<style>
  .desk {
    position: relative;
    width: 100%;
  }

  .screen {
    position: absolute;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--surface);
    overflow: hidden;
  }

  .names {
    position: relative;
    height: 1.25rem;
    margin-top: var(--space-1);
  }

  .names span {
    position: absolute;
    overflow: hidden;
    color: var(--ink-muted);
    font-size: 0.8125rem;
    text-align: center;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
