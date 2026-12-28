<script lang="ts">
  import type {
    ArtistPage,
    ArtistPlaylists,
    Collection,
    CollectionContents,
    Command,
    Library,
  } from '@better-youtube-music/contracts'
  import CollectionRow from './CollectionRow.svelte'
  import ContentsHeader from './ContentsHeader.svelte'
  import Segmented from './Segmented.svelte'
  import SongList from './SongList.svelte'
  import Story from './Story.svelte'
  import { artistPageIdOf, hasMine, mineOf } from './lib/artist-library.ts'
  import {
    type ApiResult,
    fetchArtist,
    fetchArtistPlaylists,
    fetchCollection,
  } from './lib/bridge-api.ts'
  import type { CollectionHeader } from './lib/collection-header.ts'

  type Props = {
    /** Any artist: their page (`UC…`) or the library's artist (`MPLAUC…`). */
    selected: Collection
    library: Library
    pins: readonly Collection[]
    onCommand: (command: Command) => void
    /** Opens a playlist, an album or a related artist in Contents. */
    onSelect: (collection: Collection) => void
    load?: (browseId: string) => Promise<ApiResult<ArtistPage>>
    loadCollection?: (browseId: string) => Promise<ApiResult<CollectionContents>>
    loadPlaylists?: (browseId: string) => Promise<ApiResult<ArtistPlaylists>>
  }

  let {
    selected,
    library,
    pins,
    onCommand,
    onSelect,
    load = fetchArtist,
    loadCollection = fetchCollection,
    loadPlaylists = fetchArtistPlaylists,
  }: Props = $props()

  type View = 'mine' | 'all' | 'about'
  const VIEWS: readonly View[] = ['mine', 'all', 'about']
  const LABELS: Readonly<Record<View, string>> = { mine: 'Mine', all: 'All', about: 'About' }

  const pageId = $derived(artistPageIdOf(selected.browseId))
  /** The playlists the bridge found holding their songs, and how far it has looked. */
  let holding = $state<ArtistPlaylists | null>(null)
  const mine = $derived(mineOf(library, pageId, selected.title, holding?.browseIds))
  const mineArtistId = $derived(mine.artist?.browseId ?? null)

  /** Mine while the library holds anything of theirs, else All, until a view is picked (panels.md: Artist page). */
  let picked = $state<View | null>(null)
  const view = $derived<View>(picked ?? (hasMine(mine) ? 'mine' : 'all'))

  let loaded = $state<{ browseId: string; result: ApiResult<ArtistPage> } | null>(null)
  let mineLoaded = $state<{ browseId: string; result: ApiResult<CollectionContents> } | null>(null)

  /** Each pick reads their page; an answer for an earlier pick is dropped. */
  $effect(() => {
    const browseId = pageId
    let current = true
    void load(browseId).then((result) => {
      if (current) loaded = { browseId, result }
      return undefined
    })
    return () => {
      current = false
    }
  })

  /** Which of the library's playlists hold their songs; a failure only leaves those out. */
  $effect(() => {
    let current = true
    void loadPlaylists(pageId).then((result) => {
      if (current && result.ok) holding = result.value
      return undefined
    })
    return () => {
      current = false
    }
  })

  /** The library's songs by them, when it holds the artist. */
  $effect(() => {
    if (mineArtistId === null) return
    const browseId = mineArtistId
    let current = true
    void loadCollection(browseId).then((result) => {
      if (current) mineLoaded = { browseId, result }
      return undefined
    })
    return () => {
      current = false
    }
  })

  const result = $derived(loaded?.browseId === pageId ? loaded.result : null)
  const page = $derived(result?.ok ? result.value : null)
  const mineSongs = $derived(
    mineLoaded !== null && mineLoaded.browseId === mineArtistId ? mineLoaded.result : null,
  )

  /** The pick as it was listed, until their page tells their picture and audience. */
  const header = $derived<CollectionHeader>({
    kind: 'artist',
    title: selected.title,
    subtitle: page?.about.audience ?? selected.subtitle,
    links: [],
    thumbnailUrl: page?.about.thumbnailUrl ?? selected.thumbnailUrl,
  })
  /** Mine plays the library's songs by them; elsewhere all their songs play. */
  const playId = $derived(view === 'mine' && mineArtistId !== null ? mineArtistId : pageId)
  /** The library's artist when it holds them (their songs there), else their page, as the header shows it. */
  const pin = $derived.by(() => {
    const collection = mine.artist ?? { ...header, browseId: pageId }
    const pinned = pins.some((each) => each.browseId === collection.browseId)
    return {
      pinned,
      onToggle: () =>
        onCommand(
          pinned
            ? { type: 'unpin-collection', browseId: collection.browseId }
            : { type: 'pin-collection', collection },
        ),
    }
  })
</script>

<ContentsHeader
  {header}
  summary={null}
  onPlay={() => onCommand({ type: 'play-collection', browseId: playId })}
  onMix={page?.hasMix === true ? () => onCommand({ type: 'play-mix', browseId: pageId }) : null}
  {pin}
/>

<div class="switch">
  <Segmented
    label={`About ${selected.title}`}
    options={VIEWS}
    labels={LABELS}
    value={view}
    onPick={(next) => (picked = next)}
  />
</div>

{#if view === 'mine'}
  {#if holding !== null && holding.read < holding.total}
    <p class="note" role="status">
      {`Still looking through your playlists (${holding.read} of ${holding.total}).`}
    </p>
  {/if}
  {#if !hasMine(mine)}
    <p class="note" role="status">{`Nothing of ${selected.title} is in your library.`}</p>
  {:else}
    <div class="sections">
      {#if mineArtistId !== null}
        {#if mineSongs === null}
          <p class="note" role="status">{`Opening your songs by ${selected.title}…`}</p>
        {:else if !mineSongs.ok}
          <p class="note failure" role="status">{`${mineSongs.error}`}</p>
        {:else if mineSongs.value.tracks.length > 0}
          <section aria-labelledby="your-songs">
            <h3 id="your-songs">Your songs</h3>
            <SongList
              label={`Your songs by ${selected.title}`}
              songs={mineSongs.value.tracks}
              browseId={mineArtistId}
              {onCommand}
            />
          </section>
        {/if}
      {/if}
      {#if mine.playlists.length > 0}
        <section aria-labelledby="your-playlists">
          <h3 id="your-playlists">Your playlists</h3>
          <ul aria-label={`Your playlists of ${selected.title}`}>
            {#each mine.playlists as playlist (playlist.browseId)}
              <CollectionRow collection={playlist} selected={false} {onSelect} />
            {/each}
          </ul>
        </section>
      {/if}
      {#if mine.albums.length > 0}
        <section aria-labelledby="your-albums">
          <h3 id="your-albums">Your albums</h3>
          <ul aria-label={`Your albums by ${selected.title}`}>
            {#each mine.albums as album (album.browseId)}
              <CollectionRow collection={album} selected={false} {onSelect} />
            {/each}
          </ul>
        </section>
      {/if}
    </div>
  {/if}
{:else if result === null}
  <p class="note" role="status">{`Opening ${selected.title}…`}</p>
{:else if !result.ok}
  <p class="note failure" role="status">{`${result.error}`}</p>
{:else if view === 'all'}
  {const { songs, albums } = $derived(result.value)}
  {#if songs.length + albums.length === 0}
    <p class="note" role="status">{`YouTube Music tells nothing about ${selected.title}.`}</p>
  {:else}
    <div class="sections">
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
      {#if songs.length > 0}
        <section aria-labelledby="artist-songs">
          <h3 id="artist-songs">Top songs</h3>
          <SongList
            label={`Top songs of ${selected.title}`}
            {songs}
            browseId={pageId}
            {onCommand}
          />
        </section>
      {/if}
    </div>
  {/if}
{:else}
  {const { about, related } = $derived(result.value)}
  {#if about.description === null && related.length === 0}
    <p class="note" role="status">{`YouTube Music tells nothing about ${selected.title}.`}</p>
  {:else}
    <div class="sections">
      {#if about.description !== null}
        <section class="description" aria-label={`About ${selected.title}`}>
          <Story text={about.description} />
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
{/if}

<style>
  .switch {
    padding: 0 var(--space-5) var(--space-3);
  }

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

  .sections > .note {
    padding: var(--space-3) var(--space-2);
  }

  .description {
    padding: 0 var(--space-2);
  }

  h3 {
    margin: 0 var(--space-2) var(--space-2);
    font-size: 1.0625rem;
    font-weight: 650;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
</style>
