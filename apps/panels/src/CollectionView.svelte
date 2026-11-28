<script lang="ts">
  import type { Collection, CollectionContents, Command } from '@better-youtube-music/contracts'
  import ContentsHeader from './ContentsHeader.svelte'
  import TrackRow from './TrackRow.svelte'
  import { type ApiResult, fetchCollection } from './lib/bridge-api.ts'
  import { headerOf } from './lib/collection-header.ts'

  type Props = {
    /** The playlist, album or library artist picked; an artist's page is `ArtistView`'s. */
    selected: Collection
    pinned: boolean
    onCommand: (command: Command) => void
    load?: (browseId: string) => Promise<ApiResult<CollectionContents>>
  }

  let { selected, pinned, onCommand, load = fetchCollection }: Props = $props()

  let loaded = $state<{ browseId: string; result: ApiResult<CollectionContents> } | null>(null)

  /** Each pick reads its contents; an answer for an earlier pick is dropped. */
  $effect(() => {
    const { browseId } = selected
    let current = true
    void load(browseId).then((result) => {
      if (current) loaded = { browseId, result }
      return undefined
    })
    return () => {
      current = false
    }
  })

  const result = $derived(loaded?.browseId === selected.browseId ? loaded.result : null)
  const contents = $derived(result?.ok ? result.value : null)
  const header = $derived(headerOf(selected, contents))
  /** The summary is left out when the subtitle already says it. */
  const summary = $derived(
    contents === null || header.subtitle.includes(contents.summary) ? null : contents.summary,
  )
</script>

<ContentsHeader
  {header}
  {summary}
  onPlay={() => onCommand({ type: 'play-collection', browseId: selected.browseId })}
  pin={{
    pinned,
    onToggle: () =>
      onCommand({ type: pinned ? 'unpin-collection' : 'pin-collection', browseId: selected.browseId }),
  }}
/>

{#if result === null}
  <p class="note" role="status">{`Opening ${selected.title}…`}</p>
{:else if !result.ok}
  <p class="note failure" role="status">{`${result.error}`}</p>
{:else if result.value.tracks.length === 0}
  <p class="note" role="status">{`Nothing in ${selected.title} can be played.`}</p>
{:else}
  <ol aria-label={`Songs in ${selected.title}`}>
    {#each result.value.tracks as track, position (`${position}:${track.videoId}`)}
      <TrackRow
        {track}
        position={position + 1}
        onPlay={() => onCommand({ type: 'play-track', browseId: selected.browseId, videoId: track.videoId })}
      />
    {/each}
  </ol>
{/if}

<style>
  .note {
    margin: 0;
    padding: var(--space-3) var(--space-5);
    color: var(--ink-muted);
  }

  .failure {
    color: var(--danger);
  }

  ol {
    flex: 1;
    overflow-y: auto;
    margin: 0;
    padding: 0 var(--space-3) var(--space-5);
    list-style: none;
  }
</style>
