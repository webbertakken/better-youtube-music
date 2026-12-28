<script lang="ts">
  import type { Command, Track } from '@better-youtube-music/contracts'
  import TrackRow from './TrackRow.svelte'
  import { hiddenIdsHere } from './lib/hidden-context.ts'
  import { visibleTracks } from './lib/hidden-view.ts'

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
  const hiddenIds = hiddenIdsHere()
  const visible = $derived(visibleTracks(songs, hiddenIds()))
</script>

<ol aria-label={label}>
  {#each
    expanded
      ? visible.shown
      : visible.shown.slice(0, SHOWN) as track, position (`${position}:${track.videoId}`)
  }
    <TrackRow
      {track}
      position={position + 1}
      onPlay={() => onCommand({ type: 'play-track', browseId, videoId: track.videoId })}
      onHide={() =>
        onCommand({ type: 'hide-item', kind: 'video', id: track.videoId, title: track.title })
      }
    />
  {/each}
</ol>
{#if visible.hidden > 0}
  <p class="hidden-count numeric">{`${visible.hidden} hidden`}</p>
{/if}
{#if visible.shown.length > SHOWN}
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

  .hidden-count {
    margin: var(--space-2) var(--space-2) 0;
    font-size: 0.875rem;
    color: var(--ink-muted);
  }

  .more {
    margin: var(--space-2) var(--space-2) 0;
    font-weight: 600;
    color: var(--accent);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
</style>
