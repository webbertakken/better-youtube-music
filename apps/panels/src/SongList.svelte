<script lang="ts">
  import type { Command, Track } from '@better-youtube-music/contracts'
  import TrackRow from './TrackRow.svelte'

  type Props = {
    /** Names the list for assistive technology. */
    label: string
    songs: readonly Track[]
    /** The collection a pressed song plays within, so the rest of it follows. */
    browseId: string
    onCommand: (command: Command) => void
  }

  let { label, songs, browseId, onCommand }: Props = $props()

  /** Songs shown before "Show more" (panels.md: Artist page). */
  const SHOWN = 7

  let expanded = $state(false)
</script>

<ol aria-label={label}>
  {#each expanded ? songs : songs.slice(0, SHOWN) as track, position (`${position}:${track.videoId}`)}
    <TrackRow
      {track}
      position={position + 1}
      onPlay={() => onCommand({ type: 'play-track', browseId, videoId: track.videoId })}
    />
  {/each}
</ol>
{#if songs.length > SHOWN}
  <button class="more" aria-expanded={expanded} onclick={() => (expanded = !expanded)}>
    {`${expanded ? 'Show fewer' : 'Show more'}`}
  </button>
{/if}

<style>
  ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .more {
    margin: var(--space-2) var(--space-2) 0;
    font-weight: 600;
    color: var(--accent);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
</style>
