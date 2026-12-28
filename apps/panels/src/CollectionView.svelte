<script lang="ts">
  import type { Collection, CollectionContents, Command } from '@better-youtube-music/contracts'
  import ContentsHeader from './ContentsHeader.svelte'
  import TrackRow from './TrackRow.svelte'
  import { type ApiResult, fetchCollection } from './lib/bridge-api.ts'
  import { headerOf } from './lib/collection-header.ts'
  import { hiddenIdsHere } from './lib/hidden-context.ts'
  import { visibleTracks } from './lib/hidden-view.ts'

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
  const hiddenIds = hiddenIdsHere()
  /** Only a playlist hides as a whole; YouTube mixes its own into YouTube Music's. */
  const hide = $derived.by(() => {
    if (selected.kind !== 'playlist') return null
    const hidden = hiddenIds().playlists.has(selected.browseId)
    const { browseId, title } = selected
    return {
      hidden,
      onToggle: () =>
        onCommand(
          hidden
            ? { type: 'show-item', kind: 'playlist', id: browseId }
            : { type: 'hide-item', kind: 'playlist', id: browseId, title },
        ),
    }
  })
  /** The summary is left out when the subtitle already says it. */
  const summary = $derived(
    contents === null || header.subtitle.includes(contents.summary) ? null : contents.summary,
  )
</script>

<ContentsHeader
  {header}
  {summary}
  onPlay={() => onCommand({ type: 'play-collection', browseId: selected.browseId })}
  onMix={
    contents?.hasMix === true
      ? () => onCommand({ type: 'play-mix', browseId: selected.browseId })
      : null
  }
  {hide}
  pin={{
    pinned,
    onToggle: () =>
      onCommand(
        pinned
          ? { type: 'unpin-collection', browseId: selected.browseId }
          : { type: 'pin-collection', collection: { ...header, browseId: selected.browseId } },
      ),
  }}
/>

{#if result === null}
  <p class="note" role="status">{`Opening ${selected.title}…`}</p>
{:else if !result.ok}
  <p class="note failure" role="status">{`${result.error}`}</p>
{:else if result.value.tracks.length === 0}
  <p class="note" role="status">{`Nothing in ${selected.title} can be played.`}</p>
{:else}
  {const visible = $derived(visibleTracks(result.value.tracks, hiddenIds()))}
  <ol aria-label={`Songs in ${selected.title}`}>
    {#each visible.shown as track, position (`${position}:${track.videoId}`)}
      <TrackRow
        {track}
        position={position + 1}
        onPlay={() =>
          onCommand({ type: 'play-track', browseId: selected.browseId, videoId: track.videoId })
        }
        onHide={() =>
          onCommand({ type: 'hide-item', kind: 'video', id: track.videoId, title: track.title })
        }
      />
    {/each}
    {#if visible.hidden > 0}
      <li class="hidden-count numeric">{`${visible.hidden} hidden`}</li>
    {/if}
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

  .hidden-count {
    padding: var(--space-2);
    font-size: 0.875rem;
    color: var(--ink-muted);
  }

  ol {
    flex: 1;
    overflow-y: auto;
    margin: 0;
    padding: 0 var(--space-3) var(--space-5);
    list-style: none;
  }
</style>
