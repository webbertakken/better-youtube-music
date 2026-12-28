<script lang="ts">
  import Disc3 from '@lucide/svelte/icons/disc-3'
  import ListMusic from '@lucide/svelte/icons/list-music'
  import MicVocal from '@lucide/svelte/icons/mic-vocal'
  import type { Collection } from '@better-youtube-music/contracts'

  /** `size`: the icon's size when there is no artwork; the box itself is sized by its container. */
  let {
    collection,
    size = 20,
  }: { collection: Pick<Collection, 'kind' | 'thumbnailUrl'>; size?: number } = $props()

  const ICONS = { playlist: ListMusic, artist: MicVocal, album: Disc3 } as const
  const Icon = $derived(ICONS[collection.kind])
</script>

<span class={['art', { artist: collection.kind === 'artist' }]}>
  {#if collection.thumbnailUrl !== null}
    <img src={collection.thumbnailUrl} alt="" loading="lazy" referrerpolicy="no-referrer" />
  {:else}
    <Icon {size} aria-hidden="true" />
  {/if}
</span>

<style>
  .art {
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
    overflow: hidden;
    border-radius: inherit;
    background: var(--surface-raised);
    color: var(--ink-muted);
  }

  /* Artists are people: round, as YouTube Music draws them. */
  .artist {
    border-radius: 50%;
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
</style>
