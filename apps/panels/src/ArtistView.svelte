<script lang="ts">
  import type { ArtistPage, Collection, Command } from '@better-youtube-music/contracts'
  import CollectionRow from './CollectionRow.svelte'
  import ContentsHeader from './ContentsHeader.svelte'
  import TrackRow from './TrackRow.svelte'
  import { type ApiResult, fetchArtist } from './lib/bridge-api.ts'
  import type { CollectionHeader } from './lib/collection-header.ts'

  type Props = {
    /** An artist from YouTube Music (`UC…`): a name, a search result or a related artist. */
    selected: Collection
    onCommand: (command: Command) => void
    /** Opens an album or a related artist in Contents. */
    onSelect: (collection: Collection) => void
    load?: (browseId: string) => Promise<ApiResult<ArtistPage>>
  }

  let { selected, onCommand, onSelect, load = fetchArtist }: Props = $props()

  /** Top songs shown before "Show more" (panels.md: Artist page). */
  const TOP_SONGS_SHOWN = 7

  let loaded = $state<{ browseId: string; result: ApiResult<ArtistPage> } | null>(null)
  let expanded = $state(false)

  /** Each pick reads its page; an answer for an earlier pick is dropped. */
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
  const page = $derived(result?.ok ? result.value : null)
  /** The pick as it was listed, until their page tells their picture and audience. */
  const header = $derived<CollectionHeader>({
    kind: 'artist',
    title: selected.title,
    subtitle: page?.about.audience ?? selected.subtitle,
    links: [],
    thumbnailUrl: page?.about.thumbnailUrl ?? selected.thumbnailUrl,
  })
</script>

<ContentsHeader
  {header}
  summary={null}
  onPlay={() => onCommand({ type: 'play-collection', browseId: selected.browseId })}
  pin={null}
/>

{#if result === null}
  <p class="note" role="status">{`Opening ${selected.title}…`}</p>
{:else if !result.ok}
  <p class="note failure" role="status">{`${result.error}`}</p>
{:else if result.value.songs.length + result.value.albums.length + result.value.related.length === 0}
  <p class="note" role="status">{`YouTube Music tells nothing about ${selected.title}.`}</p>
{:else}
  {@const { songs, albums, related } = result.value}
  <div class="sections">
    {#if songs.length > 0}
      <section aria-labelledby="artist-songs">
        <h3 id="artist-songs">Top songs</h3>
        <ol aria-label={`Top songs of ${selected.title}`}>
          {#each expanded ? songs : songs.slice(0, TOP_SONGS_SHOWN) as track, position (`${position}:${track.videoId}`)}
            <TrackRow
              {track}
              position={position + 1}
              onPlay={() =>
                onCommand({ type: 'play-track', browseId: selected.browseId, videoId: track.videoId })}
            />
          {/each}
        </ol>
        {#if songs.length > TOP_SONGS_SHOWN}
          <button class="more" aria-expanded={expanded} onclick={() => (expanded = !expanded)}>
            {`${expanded ? 'Show fewer' : 'Show more'}`}
          </button>
        {/if}
      </section>
    {/if}
    {#if albums.length > 0}
      <section aria-labelledby="artist-albums">
        <h3 id="artist-albums">Albums</h3>
        <ul aria-label={`Albums of ${selected.title}`}>
          {#each albums as album (album.browseId)}
            <CollectionRow collection={album} selected={false} {onSelect} />
          {/each}
        </ul>
      </section>
    {/if}
    {#if related.length > 0}
      <section aria-labelledby="artist-related">
        <h3 id="artist-related">Fans might also like</h3>
        <ul aria-label="Fans might also like">
          {#each related as artist (artist.browseId)}
            <CollectionRow collection={artist} selected={false} {onSelect} />
          {/each}
        </ul>
      </section>
    {/if}
  </div>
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

  .sections {
    flex: 1;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
    padding: 0 var(--space-3) var(--space-5);
  }

  h3 {
    margin: 0 var(--space-2) var(--space-2);
    font-size: 1.0625rem;
    font-weight: 650;
  }

  ol,
  ul {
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
